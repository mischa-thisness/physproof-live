#!/usr/bin/env python3
"""compute_telem.py — Lightweight Zero-PII Telemetry Emitter for Colab CLI & Local Workstations.

Unifies live 500ms hardware + Lean 4 build telemetry streaming to https://physproof.thisness.us/
(`LiveTraceRoom` + `TelemetryHub` DOs) across both:
  1. `colab-exec`: Lightweight wrapper around any ad-hoc `colab exec` script or shell command
     (attaches an in-cell 500ms `/proc` sampler + `Built <Module>` parser; keeps `LIVE_INGEST_TOKEN`
     strictly local and strips `TELEM_JSON:` frames so user stdout stays untouched).
  2. `colab-watch`: Zero-touch watcher over `~/.config/colab-cli/sessions.json` and
     `~/.config/colab-cli/history/<session>.jsonl` so even already-running raw `colab exec`
     sessions stream their region/hardware/progress live and auto-stack on `#telemetry/compute`.
  3. `local`: Native zero-dependency Windows / macOS / Linux workstation telemetry emitter
     (`0 CU/hr`, sub-1ms Win32 ctypes CPU/RAM/Disk/Net/Load + optional `nvidia-smi` GPU telemetry,
     strict zero-PII redaction — never emits hostnames, usernames, local paths, home city, or IPs).

Examples:
  python scripts/compute_telem.py colab-exec -s physproof --file my_build.py
  python scripts/compute_telem.py colab-exec -s physproof --cmd "lake build PhysProof.All"
  python scripts/compute_telem.py colab-watch --all-physproof
  python scripts/compute_telem.py local --cwd ../PhysProof -- lake build PhysProof.All
  python scripts/compute_telem.py local --watch --target "Local Proofing"
"""
from __future__ import annotations

import argparse
import base64
import ctypes
import json
import os
import platform
import queue
import re
import secrets
import shutil
import signal
import subprocess
import sys
import tempfile
import threading
import time
import urllib.request
from pathlib import Path
from typing import Any

SCRIPT_DIR = Path(__file__).resolve().parent
if str(SCRIPT_DIR) not in sys.path:
    sys.path.insert(0, str(SCRIPT_DIR))
import physproof_streamd as streamd  # noqa: E402
import watch_line  # noqa: E402

DEFAULT_ENDPOINT = "https://physproof.thisness.us/"
TELEM_PREFIX = "__PP_TELEM_JSON__:"
WATCH_PREFIX = "[WATCH|"
WATCH_MAX_EVENTS_PER_POST = 20
WATCH_MIN_POST_INTERVAL_S = 15.0
WATCH_BUFFER_COMPACT_AT = 200
WATCH_FINAL_TRIES, WATCH_RETRY_S = 3, 2.0

# Standard Colab Compute Unit rates (CU/hr) by accelerator/tier
COLAB_CU_RATES: tuple[tuple[re.Pattern[str], float, str], ...] = (
    (re.compile(r"\bh100\b", re.I), 14.50, "GPU H100"),
    (re.compile(r"\ba100\b", re.I), 11.77, "GPU A100"),
    (re.compile(r"\b(?:g4|rtx\s*pro\s*6000|blackwell)\b", re.I), 10.05, "GPU G4"),
    (re.compile(r"\bv6e|v5e|tpu\b", re.I), 6.50, "Cloud TPU"),
    (re.compile(r"\bl4\b", re.I), 2.33, "GPU L4"),
    (re.compile(r"\bt4\b", re.I), 1.96, "GPU T4"),
)
DEFAULT_COLAB_CPU_CU = 0.26

# Colab endpoint prefix -> public GCP zone/region/country metadata
ENDPOINT_REGION_MAP: dict[str, tuple[str, str, str, str]] = {
    "usc1": ("us-central1", "Council Bluffs, Iowa", "US", "ORD"),
    "use1": ("us-east1", "Moncks Corner, South Carolina", "US", "ATL"),
    "use4": ("us-east4", "Ashburn, Virginia", "US", "IAD"),
    "use5": ("us-east5", "Columbus, Ohio", "US", "CMH"),
    "usw1": ("us-west1", "The Dalles, Oregon", "US", "PDX"),
    "usw2": ("us-west2", "Los Angeles, California", "US", "LAX"),
    "usw3": ("us-west3", "Salt Lake City, Utah", "US", "SLC"),
    "usw4": ("us-west4", "Las Vegas, Nevada", "US", "LAS"),
    "uss1": ("us-south1", "Dallas, Texas", "US", "DFW"),
    "euw1": ("europe-west1", "St. Ghislain, Belgium", "BE", "BRU"),
    "euw4": ("europe-west4", "Eemshaven, Netherlands", "NL", "AMS"),
    "asse1": ("asia-southeast1", "Singapore, Singapore", "SG", "SIN"),
    "ase1": ("asia-east1", "Changhua County, Taiwan", "TW", "TPE"),
    "asne1": ("asia-northeast1", "Tokyo, Japan", "JP", "NRT"),
}

BUILT_LINE_RE = re.compile(
    r"(?:\[\d+/\d+\]\s*)?Built\s+([A-Za-z][A-Za-z0-9_.-]*(?:\.[A-Za-z0-9_'-]+)*)(?:\s*\(([\d.]+)(ms|s)\))?"
)
# Lake marks a module that failed with a cross and "Building", never with "Built".
FAILED_LINE_RE = re.compile(
    r"✖\s*(?:\[\d+/\d+\]\s*)?(?:\(Optional\)\s+)?(?:Built|Building)\s+([A-Za-z][A-Za-z0-9_.'-]*)(?:\s*\(([\d.]+)(ms|s)\))?"
)
PROGRESS_LINE_RE = re.compile(r"\[(\d+)/(\d+)\]\s*(?:Built|Building|Running|Fetching|Fetched)\s+([A-Za-z0-9_.-]+)")


def make_run_id(prefix: str) -> str:
    safe_p = re.sub(r"[^a-z0-9_-]", "", prefix.lower())[:20] or "run"
    return f"{safe_p}-{int(time.time())}-{secrets.token_hex(2)}"


def resolve_colab_cu_rate(accelerator: str = "", variant: str = "", shape: str = "") -> tuple[float, str]:
    blob = f"{accelerator} {variant} {shape}".strip()
    for rx, rate, tier in COLAB_CU_RATES:
        if rx.search(blob):
            return rate, tier
    if "high" in shape.lower() or "hm" in shape.lower():
        return DEFAULT_COLAB_CPU_CU, "CPU High-RAM"
    return 0.11, "CPU Standard"


def decode_colab_endpoint_geo(endpoint: str) -> dict[str, str]:
    ep = str(endpoint or "").lower()
    for code, (zone, region, country, colo) in ENDPOINT_REGION_MAP.items():
        if f"-{code}" in ep or ep.startswith(code):
            return {
                "gcp_zone": zone,
                "gcp_region": region,
                "country": country,
                "edge_colo": colo,
            }
    return {}


def parse_built_module_line(line: str, ts_ms: int | None = None) -> dict[str, Any] | None:
    failed = FAILED_LINE_RE.search(line)
    m = failed or BUILT_LINE_RE.search(line)
    if not m:
        return None
    mod = m.group(1).strip()
    if "." not in mod and mod not in ("PhysProof", "LeanOS", "PhysProofSoC", "PhysProofISA"):
        return None
    elapsed_ms = 0.0
    if m.group(2) and m.group(3):
        val = float(m.group(2))
        elapsed_ms = val * 1000.0 if m.group(3) == "s" else val
    return {
        "ts": ts_ms or int(time.time() * 1000),
        "module": mod,
        "phase": "build",
        "elapsed_ms": round(elapsed_ms, 1),
        "elab_ms": 0.0,
        "kernel_ms": 0.0,
        "heartbeats": 0,
        "axioms": [],
        "status": "failed" if failed else "ok",
    }


def slugify_gpu_tag(gpu_name: str) -> str:
    s = str(gpu_name or "").lower()
    m = re.search(r"\b(rtx\s*\d{4}|a100|h100|l4|t4|rx\s*\d{4}|m[1-5]\s*(?:max|ultra|pro)?)\b", s)
    if m:
        return re.sub(r"\s+", "", m.group(1))
    return ""


def probe_cf_edge_only(timeout: float = 3.5) -> dict[str, str]:
    """Fetch strictly public Cloudflare PoP + country code (NEVER records IP, city, or ISP)."""
    out: dict[str, str] = {}
    try:
        req = urllib.request.Request(
            "https://cloudflare.com/cdn-cgi/trace",
            headers={"User-Agent": "physproof-compute-telem/1.0"},
        )
        with urllib.request.urlopen(req, timeout=timeout) as r:
            txt = r.read().decode("utf-8", errors="ignore")
        for ln in txt.splitlines():
            if ln.startswith("colo="):
                out["edge_colo"] = ln.split("=", 1)[1].strip()
            elif ln.startswith("loc="):
                out["country"] = ln.split("=", 1)[1].strip()
    except Exception:
        pass
    return out


def probe_nvidia_gpu() -> dict[str, Any]:
    if not shutil.which("nvidia-smi"):
        return {}
    try:
        kwargs: dict[str, Any] = {}
        if os.name == "nt" and hasattr(subprocess, "CREATE_NO_WINDOW"):
            kwargs["creationflags"] = subprocess.CREATE_NO_WINDOW
        p = subprocess.run(
            [
                "nvidia-smi",
                "--query-gpu=name,memory.total,utilization.gpu,memory.used,temperature.gpu,power.draw",
                "--format=csv,noheader,nounits",
            ],
            stdin=subprocess.DEVNULL,
            capture_output=True,
            text=True,
            timeout=3,
            **kwargs,
        )
        if p.returncode != 0 or not p.stdout.strip():
            return {}
        parts = [x.strip() for x in p.stdout.strip().splitlines()[0].split(",")]
        if len(parts) < 2:
            return {}
        name = parts[0]
        vram_mb = float(parts[1]) if parts[1].replace(".", "", 1).isdigit() else 0.0
        util = float(parts[2]) if len(parts) > 2 and parts[2].replace(".", "", 1).isdigit() else None
        used_mb = float(parts[3]) if len(parts) > 3 and parts[3].replace(".", "", 1).isdigit() else None
        temp_c = float(parts[4]) if len(parts) > 4 and parts[4].replace(".", "", 1).isdigit() else None
        power_w = float(parts[5]) if len(parts) > 5 and parts[5].replace(".", "", 1).isdigit() else None
        vram_gb = round(vram_mb / 1024.0, 1) if vram_mb > 0 else 0.0
        desc = f"{name} ({int(round(vram_gb))} GB VRAM)" if vram_gb > 0 else name
        return {
            "name": name,
            "desc": desc,
            "vram_gb": vram_gb,
            "util_pct": util,
            "vram_used_gb": round(used_mb / 1024.0, 2) if used_mb is not None else None,
            "temp_c": round(temp_c, 1) if temp_c is not None else None,
            "power_w": round(power_w, 1) if power_w is not None else None,
        }
    except Exception:
        return {}


def linux_family() -> str:
    """The product line of a Linux computer, if it is one of ours. Never its serial number or its name in the network."""
    for path in ("/sys/class/dmi/id/product_family", "/proc/device-tree/model"):
        try:
            text = Path(path).read_text(encoding="utf-8", errors="ignore").lower()
        except OSError:
            continue
        for word, family in (("legion", "Lenovo Legion"), ("macbook", "MacBook")):
            if word in text:
                return family
    return ""


class LocalSystemSampler:
    """Zero-dependency native 500ms sampler for Windows (Win32 ctypes/PDH), macOS, and Linux."""

    def __init__(self, target_dir: Path | None = None) -> None:
        self.sys_name = platform.system()
        self.cores = max(1, os.cpu_count() or 1)
        self.target_dir = target_dir or Path.cwd()
        self._prev_cpu: Any = None
        self._prev_disk: tuple[int, int, float] | None = None
        self._prev_net: tuple[int, int, float] | None = None
        self._ema_load = 0.0
        self._pdh_q: Any = None
        self._pdh_c: dict[str, Any] = {}
        self._win_init()

    def _win_init(self) -> None:
        if self.sys_name != "Windows":
            return
        try:
            import ctypes.wintypes as wt

            pdh = ctypes.windll.pdh
            hq = wt.HANDLE()
            if pdh.PdhOpenQueryW(None, 0, ctypes.byref(hq)) == 0:
                self._pdh_q = hq
                paths = {
                    "disk_r": r"\PhysicalDisk(_Total)\Disk Read Bytes/sec",
                    "disk_w": r"\PhysicalDisk(_Total)\Disk Write Bytes/sec",
                    "net_rx": r"\Network Interface(*)\Bytes Received/sec",
                    "net_tx": r"\Network Interface(*)\Bytes Sent/sec",
                    "proc_q": r"\System\Processor Queue Length",
                }
                for key, path in paths.items():
                    hc = wt.HANDLE()
                    if pdh.PdhAddEnglishCounterW(hq, path, 0, ctypes.byref(hc)) == 0:
                        self._pdh_c[key] = hc
                pdh.PdhCollectQueryData(hq)
        except Exception:
            self._pdh_q = None

    def close(self) -> None:
        if self._pdh_q is not None:
            try:
                ctypes.windll.pdh.PdhCloseQuery(self._pdh_q)
            except Exception:
                pass
            self._pdh_q = None

    def _win_sys_times(self) -> tuple[int, int, int]:
        import ctypes.wintypes as wt

        class FILETIME(ctypes.Structure):
            _fields_ = [("dwLowDateTime", wt.DWORD), ("dwHighDateTime", wt.DWORD)]

        i, k, u = FILETIME(), FILETIME(), FILETIME()
        ctypes.windll.kernel32.GetSystemTimes(ctypes.byref(i), ctypes.byref(k), ctypes.byref(u))
        return (
            (i.dwHighDateTime << 32) | i.dwLowDateTime,
            (k.dwHighDateTime << 32) | k.dwLowDateTime,
            (u.dwHighDateTime << 32) | u.dwLowDateTime,
        )

    def _win_mem(self) -> tuple[float, float, float, float]:
        import ctypes.wintypes as wt

        class MEMORYSTATUSEX(ctypes.Structure):
            _fields_ = [
                ("dwLength", wt.DWORD),
                ("dwMemoryLoad", wt.DWORD),
                ("ullTotalPhys", ctypes.c_uint64),
                ("ullAvailPhys", ctypes.c_uint64),
                ("ullTotalPageFile", ctypes.c_uint64),
                ("ullAvailPageFile", ctypes.c_uint64),
                ("ullTotalVirtual", ctypes.c_uint64),
                ("ullAvailVirtual", ctypes.c_uint64),
                ("ullAvailExtendedVirtual", ctypes.c_uint64),
            ]

        ms = MEMORYSTATUSEX()
        ms.dwLength = ctypes.sizeof(ms)
        ctypes.windll.kernel32.GlobalMemoryStatusEx(ctypes.byref(ms))
        gb = 1024.0**3
        tot = ms.ullTotalPhys / gb
        avail = ms.ullAvailPhys / gb
        used = max(0.0, tot - avail)
        swap = max(0.0, (ms.ullTotalPageFile - ms.ullTotalPhys) / gb)
        return used, tot, avail, swap

    def _win_pdh_sample(self) -> dict[str, float]:
        out = {"disk_r": 0.0, "disk_w": 0.0, "net_rx": 0.0, "net_tx": 0.0, "proc_q": 0.0}
        if self._pdh_q is None:
            return out
        try:
            import ctypes.wintypes as wt

            class PDH_FMT_COUNTERVALUE(ctypes.Structure):
                _fields_ = [("CStatus", wt.DWORD), ("doubleValue", ctypes.c_double)]

            class PDH_FMT_COUNTERVALUE_ITEM_W(ctypes.Structure):
                _fields_ = [("szName", wt.LPWSTR), ("FmtValue", PDH_FMT_COUNTERVALUE)]

            pdh = ctypes.windll.pdh
            if pdh.PdhCollectQueryData(self._pdh_q) != 0:
                return out

            for key in ("disk_r", "disk_w", "proc_q"):
                hc = self._pdh_c.get(key)
                if not hc:
                    continue
                val = PDH_FMT_COUNTERVALUE()
                if pdh.PdhGetFormattedCounterValue(hc, 0x00000200, None, ctypes.byref(val)) == 0:
                    out[key] = max(0.0, float(val.doubleValue))

            for key in ("net_rx", "net_tx"):
                hc = self._pdh_c.get(key)
                if not hc:
                    continue
                buf_sz = wt.DWORD(0)
                cnt = wt.DWORD(0)
                pdh.PdhGetFormattedCounterArrayW(hc, 0x00000200, ctypes.byref(buf_sz), ctypes.byref(cnt), None)
                if buf_sz.value > 0 and cnt.value > 0:
                    raw = (ctypes.c_byte * buf_sz.value)()
                    if pdh.PdhGetFormattedCounterArrayW(hc, 0x00000200, ctypes.byref(buf_sz), ctypes.byref(cnt), raw) == 0:
                        arr = ctypes.cast(raw, ctypes.POINTER(PDH_FMT_COUNTERVALUE_ITEM_W))
                        total_bps = 0.0
                        for idx in range(cnt.value):
                            if arr[idx].FmtValue.CStatus == 0:
                                total_bps += max(0.0, float(arr[idx].FmtValue.doubleValue))
                        out[key] = total_bps
        except Exception:
            pass
        return out

    def _linux_cpu_pct(self) -> float:
        try:
            fields = [int(x) for x in open("/proc/stat", "r", encoding="utf-8").readline().split()[1:9]]
            idle = fields[3] + fields[4]
            total = sum(fields)
        except Exception:
            return 0.0
        if self._prev_cpu is None:
            self._prev_cpu = (idle, total)
            return 0.0
        di = idle - self._prev_cpu[0]
        dt = total - self._prev_cpu[1]
        self._prev_cpu = (idle, total)
        return max(0.0, min(100.0, 100.0 * (dt - di) / dt)) if dt > 0 else 0.0

    def _linux_mem(self) -> tuple[float, float, float, float]:
        mem: dict[str, int] = {}
        try:
            for ln in open("/proc/meminfo", "r", encoding="utf-8"):
                parts = ln.split(":")
                if len(parts) == 2:
                    mem[parts[0].strip()] = int(parts[1].strip().split()[0])
        except Exception:
            pass
        tot = mem.get("MemTotal", 0) / (1024.0 * 1024.0)
        avail = mem.get("MemAvailable", 0) / (1024.0 * 1024.0)
        swap = mem.get("SwapTotal", 0) / (1024.0 * 1024.0)
        return max(0.0, tot - avail), tot, avail, swap

    def _linux_disk_net_mbs(self) -> tuple[float, float, float, float]:
        now = time.monotonic()
        dr_sec = dw_sec = 0
        try:
            for ln in open("/proc/diskstats", "r", encoding="utf-8"):
                p = ln.split()
                if len(p) >= 14 and re.match(r"^(sd[a-z]|nvme\d+n\d+|vd[a-z]|xvd[a-z])$", p[2]):
                    dr_sec += int(p[5])
                    dw_sec += int(p[9])
        except Exception:
            pass
        rx_b = tx_b = 0
        try:
            for ln in open("/proc/net/dev", "r", encoding="utf-8").readlines()[2:]:
                if ":" not in ln:
                    continue
                iface, rest = ln.split(":", 1)
                if iface.strip() == "lo":
                    continue
                p = rest.split()
                if len(p) >= 10:
                    rx_b += int(p[0])
                    tx_b += int(p[8])
        except Exception:
            pass
        disk_r = disk_w = net_rx = net_tx = 0.0
        if self._prev_disk is not None:
            dt = max(0.05, now - self._prev_disk[2])
            disk_r = max(0.0, (dr_sec - self._prev_disk[0]) * 512.0 / (1024.0 * 1024.0 * dt))
            disk_w = max(0.0, (dw_sec - self._prev_disk[1]) * 512.0 / (1024.0 * 1024.0 * dt))
        if self._prev_net is not None:
            dt = max(0.05, now - self._prev_net[2])
            net_rx = max(0.0, (rx_b - self._prev_net[0]) / (1024.0 * 1024.0 * dt))
            net_tx = max(0.0, (tx_b - self._prev_net[1]) / (1024.0 * 1024.0 * dt))
        self._prev_disk = (dr_sec, dw_sec, now)
        self._prev_net = (rx_b, tx_b, now)
        return disk_r, disk_w, net_rx, net_tx

    def _macos_sample(self) -> dict[str, float]:
        cpu_pct = 0.0
        load1 = 0.0
        try:
            load1 = float(os.getloadavg()[0])
            cpu_pct = min(100.0, max(0.0, (load1 / self.cores) * 100.0))
        except Exception:
            pass
        tot_gb = used_gb = 0.0
        try:
            p_tot = subprocess.run(["sysctl", "-n", "hw.memsize"], capture_output=True, text=True, timeout=2)
            if p_tot.returncode == 0:
                tot_gb = int(p_tot.stdout.strip()) / (1024.0**3)
            p_vm = subprocess.run(["vm_stat"], capture_output=True, text=True, timeout=2)
            if p_vm.returncode == 0:
                ps_m = re.search(r"page size of (\d+) bytes", p_vm.stdout)
                pg = int(ps_m.group(1)) if ps_m else 16384
                active = wired = comp = 0
                for ln in p_vm.stdout.splitlines():
                    if ln.startswith("Pages active:"):
                        active = int(re.sub(r"\D", "", ln) or 0)
                    elif ln.startswith("Pages wired down:"):
                        wired = int(re.sub(r"\D", "", ln) or 0)
                    elif ln.startswith("Pages occupied by compressor:"):
                        comp = int(re.sub(r"\D", "", ln) or 0)
                used_gb = ((active + wired + comp) * pg) / (1024.0**3)
        except Exception:
            pass
        return {
            "cpu_pct": round(cpu_pct, 1),
            "ram_used_gb": round(used_gb, 2),
            "ram_total_gb": round(tot_gb, 2),
            "disk_r_mbs": 0.0,
            "disk_w_mbs": 0.0,
            "net_rx_mbs": 0.0,
            "net_tx_mbs": 0.0,
            "load1": round(load1, 2),
        }

    def probe_host(self, *, include_edge: bool = True) -> dict[str, Any]:
        """Collect strictly zero-PII public hardware specifications for this local workstation."""
        os_label = {"Windows": "Windows", "Darwin": "macOS", "Linux": "Linux"}.get(self.sys_name, self.sys_name)
        host: dict[str, Any] = {
            "provider": "Local Workstation",
            "runtime_tier": f"Local Workstation ({os_label})",
            "cu_per_hr": 0.0,
            "cpu_arch": platform.machine() or "x86_64",
            "cpu_cores": self.cores,
            "cpu_threads": self.cores,
            "accelerator": "None (CPU)",
        }

        if self.sys_name == "Windows":
            try:
                import winreg

                with winreg.OpenKey(winreg.HKEY_LOCAL_MACHINE, r"HARDWARE\DESCRIPTION\System\CentralProcessor\0") as k:
                    host["cpu_model"] = str(winreg.QueryValueEx(k, "ProcessorNameString")[0]).strip()
                    host["cpu_mhz"] = round(float(winreg.QueryValueEx(k, "~MHz")[0]), 1)
            except Exception:
                host["cpu_model"] = platform.processor() or "x86_64 CPU"
            _, tot, avail, swap = self._win_mem()
            host["ram_total_gb"] = round(tot, 2)
            host["ram_avail_gb"] = round(avail, 2)
            host["swap_total_gb"] = round(swap, 1)
            ver = platform.version()
            rel = platform.release()
            host["distro"] = f"Windows {rel}"
            host["kernel"] = f"NT {ver}"
            try:
                import winreg

                with winreg.OpenKey(winreg.HKEY_LOCAL_MACHINE, r"HARDWARE\DESCRIPTION\System\BIOS") as bk:
                    fam = str(winreg.QueryValueEx(bk, "SystemFamily")[0]).lower()
                    if "legion" in fam:
                        host["runtime_tier"] = "Lenovo Legion (Windows)"
            except Exception:
                pass
        elif self.sys_name == "Darwin":
            try:
                p = subprocess.run(["sysctl", "-n", "machdep.cpu.brand_string"], capture_output=True, text=True, timeout=2)
                host["cpu_model"] = p.stdout.strip() if p.returncode == 0 and p.stdout.strip() else "Apple Silicon"
            except Exception:
                host["cpu_model"] = "Apple Silicon"
            try:
                pm = subprocess.run(["sysctl", "-n", "hw.model"], capture_output=True, text=True, timeout=2)
                if pm.returncode == 0 and pm.stdout.strip().lower().startswith("macbook"):
                    host["runtime_tier"] = "MacBook (macOS)"
            except Exception:
                pass
            ms = self._macos_sample()
            host["ram_total_gb"] = ms["ram_total_gb"]
            host["ram_avail_gb"] = round(max(0.0, ms["ram_total_gb"] - ms["ram_used_gb"]), 2)
            host["swap_total_gb"] = 0.0
            host["distro"] = f"macOS {platform.mac_ver()[0]}"
            host["kernel"] = f"Darwin {platform.release()}"
        else:
            try:
                ci = open("/proc/cpuinfo", "r", encoding="utf-8", errors="ignore").read()
                mm = re.search(r"model name\s*:\s*(.+)", ci)
                host["cpu_model"] = mm.group(1).strip() if mm else platform.processor() or "Linux CPU"
            except Exception:
                host["cpu_model"] = platform.processor() or "Linux CPU"
            _, tot, avail, swap = self._linux_mem()
            host["ram_total_gb"] = round(tot, 2)
            host["ram_avail_gb"] = round(avail, 2)
            host["swap_total_gb"] = round(swap, 1)
            host["distro"] = "Linux"
            host["kernel"] = "Linux " + ".".join(platform.release().split(".")[:2])
            if family := linux_family():
                host["runtime_tier"] = f"{family} (Linux)"

        # Disk free/total for the workspace drive (no paths exposed!)
        try:
            du = shutil.disk_usage(self.target_dir)
            host["disk_total_gb"] = round(du.total / (1024.0**3), 1)
            host["disk_free_gb"] = round(du.free / (1024.0**3), 1)
            host["disk_fs"] = "NVMe" if self.sys_name == "Windows" else "local"
        except Exception:
            pass

        gpu = probe_nvidia_gpu()
        if gpu.get("desc"):
            host["accelerator"] = gpu["desc"]

        # Synthetic zero-PII machine slug (no hostname!)
        ram_r = int(round(host.get("ram_total_gb") or 0))
        gpu_tag = slugify_gpu_tag(gpu.get("name", ""))
        os_slug = "legion" if "legion" in str(host.get("runtime_tier", "")).lower() else {"Windows": "win", "Darwin": "mac", "Linux": "linux"}.get(self.sys_name, "local")
        host["machine_type"] = f"local-{os_slug}-{self.cores}c-{ram_r}gb" + (f"-{gpu_tag}" if gpu_tag else "")

        # Optional Lean version
        if shutil.which("lean"):
            try:
                kwargs: dict[str, Any] = {}
                if os.name == "nt" and hasattr(subprocess, "CREATE_NO_WINDOW"):
                    kwargs["creationflags"] = subprocess.CREATE_NO_WINDOW
                p = subprocess.run(["lean", "--version"], stdin=subprocess.DEVNULL, capture_output=True, text=True, timeout=5, **kwargs)
                if p.returncode == 0 and p.stdout.strip():
                    host["lean_version"] = p.stdout.strip().splitlines()[0]
            except Exception:
                pass

        # Public Cloudflare PoP & country ONLY (never home city, ISP, or IP!)
        cf = probe_cf_edge_only() if include_edge else {}
        if cf.get("edge_colo"):
            host["edge_colo"] = cf["edge_colo"]
        if cf.get("country"):
            host["country"] = cf["country"]
        if include_edge:
            host["gcp_region"] = f"Local ({cf['edge_colo']})" if cf.get("edge_colo") else "Local Workstation"
        return host

    def sample(self) -> dict[str, Any]:
        ts = int(time.time() * 1000)
        if self.sys_name == "Windows":
            cur = self._win_sys_times()
            if self._prev_cpu is None:
                cpu_pct = 0.0
            else:
                di = cur[0] - self._prev_cpu[0]
                dk = cur[1] - self._prev_cpu[1]
                du = cur[2] - self._prev_cpu[2]
                tot = dk + du
                cpu_pct = max(0.0, min(100.0, 100.0 * (tot - di) / tot)) if tot > 0 else 0.0
            self._prev_cpu = cur
            used, tot_gb, _, _ = self._win_mem()
            pdh = self._win_pdh_sample()
            inst_load = (cpu_pct / 100.0) * self.cores + pdh["proc_q"]
            self._ema_load = inst_load if self._ema_load <= 0 else (0.85 * self._ema_load + 0.15 * inst_load)
            mb = 1024.0 * 1024.0
            return {
                "ts": ts,
                "cpu_pct": round(cpu_pct, 1),
                "ram_used_gb": round(used, 2),
                "ram_total_gb": round(tot_gb, 2),
                "disk_r_mbs": round(pdh["disk_r"] / mb, 2),
                "disk_w_mbs": round(pdh["disk_w"] / mb, 2),
                "net_rx_mbs": round(pdh["net_rx"] / mb, 2),
                "net_tx_mbs": round(pdh["net_tx"] / mb, 2),
                "load1": round(self._ema_load, 2),
            }
        if self.sys_name == "Darwin":
            s = self._macos_sample()
            s["ts"] = ts
            return s
        cpu_pct = self._linux_cpu_pct()
        used, tot_gb, _, _ = self._linux_mem()
        dr, dw, nr, nt = self._linux_disk_net_mbs()
        try:
            load1 = float(os.getloadavg()[0])
        except Exception:
            load1 = (cpu_pct / 100.0) * self.cores
        return {
            "ts": ts,
            "cpu_pct": round(cpu_pct, 1),
            "ram_used_gb": round(used, 2),
            "ram_total_gb": round(tot_gb, 2),
            "disk_r_mbs": round(dr, 2),
            "disk_w_mbs": round(dw, 2),
            "net_rx_mbs": round(nr, 2),
            "net_tx_mbs": round(nt, 2),
            "load1": round(load1, 2),
        }


# Lightweight in-cell wrapper injected by `colab-exec` — ZERO token on remote VM!
COLAB_WRAPPER_TEMPLATE = r'''
import base64, json, os, platform, re, shutil, subprocess, sys, threading, time, urllib.request

_PP_PFX = "__PP_TELEM_JSON__:"
_PP_MODE = __MODE_JSON__
_PP_PAYLOAD_B64 = __PAYLOAD_B64_JSON__
_PP_CWD = __CWD_JSON__

def _pp_emit(obj):
    sys.stdout.write(_PP_PFX + json.dumps(obj, ensure_ascii=False) + "\n")
    sys.stdout.flush()

def _pp_gce(path):
    try:
        req = urllib.request.Request(
            "http://169.254.169.254/computeMetadata/v1/" + path,
            headers={"Metadata-Flavor": "Google"},
        )
        with urllib.request.urlopen(req, timeout=1.2) as r:
            return r.read().decode("utf-8", errors="replace").strip()
    except Exception:
        return ""

def _pp_probe_host():
    os.environ["PATH"] = os.path.expanduser("~/.elan/bin") + ":" + os.environ.get("PATH", "")
    host = {"provider": "Google Colab", "runtime_tier": "CPU Standard", "cu_per_hr": 0.11, "accelerator": "None (CPU)"}
    try:
        ci = open("/proc/cpuinfo", "r", encoding="utf-8", errors="ignore").read()
        mm = re.search(r"model name\s*:\s*(.+)", ci)
        mh = re.search(r"cpu MHz\s*:\s*([\d.]+)", ci)
        mc = re.search(r"cache size\s*:\s*(.+)", ci)
        if mm: host["cpu_model"] = mm.group(1).strip()
        if mh: host["cpu_mhz"] = round(float(mh.group(1)), 1)
        if mc: host["cpu_cache"] = mc.group(1).strip()
    except Exception:
        pass
    host["cpu_arch"] = platform.machine()
    host["cpu_cores"] = os.cpu_count() or 1
    host["cpu_threads"] = host["cpu_cores"]
    mem = {}
    try:
        for ln in open("/proc/meminfo", "r"):
            p = ln.split(":")
            if len(p) == 2: mem[p[0].strip()] = int(p[1].strip().split()[0])
    except Exception:
        pass
    host["ram_total_gb"] = round(mem.get("MemTotal", 0) / (1024 * 1024), 2)
    host["ram_avail_gb"] = round(mem.get("MemAvailable", 0) / (1024 * 1024), 2)
    host["swap_total_gb"] = round(mem.get("SwapTotal", 0) / (1024 * 1024), 2)
    if host["ram_total_gb"] > 20:  # a standard CPU machine has about 13 GB, a High-RAM one about 51 GB
        host["runtime_tier"] = "CPU High-RAM"; host["cu_per_hr"] = 0.26; host["accelerator"] = "None (CPU High-RAM)"
    if shutil.which("nvidia-smi"):
        try:
            g = subprocess.check_output(["nvidia-smi", "--query-gpu=name,memory.total", "--format=csv,noheader"], text=True, timeout=4).strip()
            if g:
                host["accelerator"] = g.splitlines()[0]
                for rx, rt, tier in ((r"h100", 14.5, "GPU H100"), (r"a100", 11.77, "GPU A100"), (r"rtx.*6000|g4", 10.05, "GPU G4"), (r"l4", 2.33, "GPU L4"), (r"t4", 1.96, "GPU T4")):
                    if re.search(rx, g, re.I):
                        host["cu_per_hr"] = rt; host["runtime_tier"] = tier; break
        except Exception:
            pass
    elif os.path.exists("/dev/accel0"):
        host["accelerator"] = "Google Cloud TPU"; host["runtime_tier"] = "TPU v6e-1"; host["cu_per_hr"] = 6.50
    try:
        du = shutil.disk_usage("/content")
        host["disk_total_gb"] = round(du.total / (1024**3), 1)
        host["disk_free_gb"] = round(du.free / (1024**3), 1)
        host["disk_fs"] = "overlay"
    except Exception:
        pass
    host["kernel"] = f"{platform.system()} {platform.release()}"
    try:
        m_os = re.search(r'PRETTY_NAME="([^"]+)"', open("/etc/os-release").read())
        if m_os: host["distro"] = m_os.group(1)
    except Exception:
        pass
    mt = _pp_gce("instance/machine-type")
    host["machine_type"] = mt.rsplit("/", 1)[-1] if mt else f"gce-colab-{host['cpu_cores']}vcpu-{int(round(host['ram_total_gb']))}gb"
    zn = _pp_gce("instance/zone")
    if zn:
        z = zn.rsplit("/", 1)[-1]
        host["gcp_zone"] = z
        host["gcp_region"] = z.rsplit("-", 1)[0] if "-" in z else z
    try:
        txt = urllib.request.urlopen("https://cloudflare.com/cdn-cgi/trace", timeout=4).read().decode("utf-8", errors="ignore")
        for ln in txt.splitlines():
            if ln.startswith("colo="): host["edge_colo"] = ln.split("=", 1)[1].strip()
            elif ln.startswith("loc="): host["country"] = ln.split("=", 1)[1].strip()
    except Exception:
        pass
    try:
        info = json.loads(urllib.request.urlopen("https://ipinfo.io/json", timeout=4).read().decode("utf-8", errors="ignore"))
        org = str(info.get("org") or "")
        if org:
            ps = org.split(" ", 1)
            host["asn"] = ps[0]; host["as_org"] = ps[1] if len(ps) > 1 else org
        if not host.get("gcp_region") and info.get("region"):
            host["gcp_region"] = f"{info.get('city', '')}, {info.get('region', '')}".strip(", ")
        if not host.get("country") and info.get("country"):
            host["country"] = str(info["country"])
    except Exception:
        pass
    if shutil.which("lean"):
        try:
            lv = subprocess.check_output(["lean", "--version"], text=True, timeout=5).strip()
            if lv: host["lean_version"] = lv.splitlines()[0]
        except Exception:
            pass
    return host

_pp_host = _pp_probe_host()
_pp_emit({"type": "host", "host": _pp_host})
_pp_stop = threading.Event()
_pp_t0 = time.monotonic()

def _pp_loop():
    prev_c = None; prev_d = None; prev_n = None
    while not _pp_stop.is_set():
        t_now = time.monotonic()
        try:
            f = [int(x) for x in open("/proc/stat").readline().split()[1:9]]
            idle, tot = f[3] + f[4], sum(f)
            cpu = max(0.0, min(100.0, 100.0 * ((tot - prev_c[1]) - (idle - prev_c[0])) / max(1, tot - prev_c[1]))) if prev_c else 0.0
            prev_c = (idle, tot)
        except Exception:
            cpu = 0.0
        mem = {}
        try:
            for ln in open("/proc/meminfo"):
                p = ln.split(":")
                if len(p) == 2: mem[p[0].strip()] = int(p[1].strip().split()[0])
        except Exception:
            pass
        rt = mem.get("MemTotal", 0) / (1024 * 1024)
        ru = max(0.0, rt - mem.get("MemAvailable", 0) / (1024 * 1024))
        dr = dw = nr = nt = 0.0
        try:
            rs = ws = 0
            for ln in open("/proc/diskstats"):
                p = ln.split()
                if len(p) >= 14 and re.match(r"^(sd[a-z]|nvme\d+n\d+|vd[a-z]|xvd[a-z])$", p[2]):
                    rs += int(p[5]); ws += int(p[9])
            if prev_d:
                dt = max(0.1, t_now - prev_d[2])
                dr = max(0.0, (rs - prev_d[0]) * 512.0 / (1048576.0 * dt))
                dw = max(0.0, (ws - prev_d[1]) * 512.0 / (1048576.0 * dt))
            prev_d = (rs, ws, t_now)
        except Exception:
            pass
        try:
            rb = tb = 0
            for ln in open("/proc/net/dev").readlines()[2:]:
                if ":" not in ln: continue
                ifa, rest = ln.split(":", 1)
                if ifa.strip() == "lo": continue
                p = rest.split()
                if len(p) >= 10: rb += int(p[0]); tb += int(p[8])
            if prev_n:
                dt = max(0.1, t_now - prev_n[2])
                nr = max(0.0, (rb - prev_n[0]) / (1048576.0 * dt))
                nt = max(0.0, (tb - prev_n[1]) / (1048576.0 * dt))
            prev_n = (rb, tb, t_now)
        except Exception:
            pass
        try:
            l1 = float(open("/proc/loadavg").read().split()[0])
        except Exception:
            l1 = 0.0
        _pp_emit({"type": "sample", "sample": {
            "ts": int(time.time() * 1000), "cpu_pct": round(cpu, 1), "ram_used_gb": round(ru, 2), "ram_total_gb": round(rt, 2),
            "disk_r_mbs": round(dr, 2), "disk_w_mbs": round(dw, 2), "net_rx_mbs": round(nr, 2), "net_tx_mbs": round(nt, 2), "load1": round(l1, 2)
        }})
        _pp_stop.wait(0.5)

_pp_thr = threading.Thread(target=_pp_loop, daemon=True)
_pp_thr.start()
_pp_rc = 1
try:
    _pp_src = base64.b64decode(_PP_PAYLOAD_B64).decode("utf-8")
    if _PP_MODE == "cmd":
        _pp_cwd = _PP_CWD if (_PP_CWD and os.path.isdir(_PP_CWD)) else "/content"
        _pp_p = subprocess.Popen(["/bin/bash", "-lc", _pp_src], cwd=_pp_cwd, stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True, bufsize=1)
        assert _pp_p.stdout
        for _ln in _pp_p.stdout:
            sys.stdout.write(_ln); sys.stdout.flush()
        _pp_rc = _pp_p.wait()
    else:
        _pp_ns = {"__name__": "__main__", "__file__": "/tmp/pp_user_script.py"}
        exec(compile(_pp_src, "/tmp/pp_user_script.py", "exec"), _pp_ns)
        _pp_rc = 0
except SystemExit as _se:
    _pp_rc = int(_se.code) if isinstance(_se.code, int) else (0 if _se.code is None else 1)
except KeyboardInterrupt:
    _pp_rc = 130  # the cell was interrupted
except Exception:
    import traceback
    traceback.print_exc()
    _pp_rc = 1
finally:
    _pp_stop.set()
    _pp_thr.join(timeout=1.5)
    _pp_elap = round(max(0.01, time.monotonic() - _pp_t0), 2)
    _pp_cu_hr = float(_pp_host.get("cu_per_hr", 0.26))
    _pp_cu = round((_pp_elap / 3600.0) * _pp_cu_hr, 6)
    _pp_emit({"type": "done", "status": "completed" if _pp_rc == 0 else "failed", "summary": {
        "elapsed_s": _pp_elap, "exit_code": _pp_rc, "cu_per_hr": _pp_cu_hr,
        "cu_consumed": _pp_cu, "usd_consumed": round(_pp_cu * 0.10, 6)
    }})
if _pp_rc != 0:
    raise SystemExit(_pp_rc)
'''


class BatchShipper:
    """Thread-safe zero-PII fail-open batch poster to https://physproof.thisness.us/."""

    def __init__(
        self,
        *,
        endpoint: str,
        room: str,
        token: str,
        extra_redactions: list[str],
        dry_run: bool = False,
    ) -> None:
        self.base_endpoint = endpoint
        self.room = room
        self.endpoint = streamd.build_room_endpoint(endpoint, room) if hasattr(streamd, "build_room_endpoint") else endpoint
        self.token = token
        self.extra_redactions = extra_redactions
        self.dry_run = dry_run
        self._lock = threading.Lock()
        self._failures = 0
        self._retry_at = 0.0

    def _post_to(self, target_endpoint: str, batch: dict[str, Any]) -> bool:
        clean = streamd.scrub_obj(batch, self.extra_redactions)
        if self.dry_run:
            b = clean.get("build") or {}
            print(
                f"[dry-run] POST {target_endpoint} run={b.get('run_id') or clean.get('session_id')} status={b.get('status','-')} "
                f"samples={len(b.get('samples') or [])} mods={len(b.get('modules') or [])} "
                f"events={len(clean.get('events') or [])} host={bool(b.get('host'))}",
                flush=True,
            )
            return True
        if not self.token:
            return False
        with self._lock:
            # After 8 failures in a row only one post in 30 s is tried, and always the last one of a run.
            is_last = (clean.get("build") or {}).get("status") not in (None, "running")
            if self._failures >= 8 and not is_last and time.monotonic() < self._retry_at:
                return False
            try:
                streamd.post_batch(target_endpoint, self.token, clean)
                if self._failures >= 8:
                    print("[compute-telem] stream works again", file=sys.stderr, flush=True)
                self._failures = 0
                return True
            except Exception as exc:
                self._failures += 1
                self._retry_at = time.monotonic() + 30.0
                if self._failures <= 2:
                    print(f"[compute-telem] stream warning ({self._failures}/8): {exc}", file=sys.stderr, flush=True)
                elif self._failures == 8:
                    print(f"[compute-telem] stream paused after 8 failures, next try in 30 s: {exc}", file=sys.stderr, flush=True)
                return False

    def post(self, batch: dict[str, Any]) -> bool:
        return self._post_to(self.endpoint, batch)

    def post_to_room(self, room: str, batch: dict[str, Any]) -> bool:
        # Never reuse another room's key (e.g. `engine`) for a different room.
        if room and room != self.room:
            return False
        return self._post_to(self.endpoint, batch)


def parse_watch_line_event(line: str, *, run_id: str = "") -> dict[str, Any] | None:
    """Validate one `[WATCH|...]` line with `watch_line.parse` and return an unchanged status event, or None."""
    try:
        parsed = watch_line.parse(line)
    except Exception:
        return None
    if parsed is None:
        return None
    job, _kind, _data = parsed
    ev: dict[str, Any] = {
        "kind": "status",
        "module": f"watch:{job}",
        "text": line.strip(),
    }
    if run_id:
        ev["run_id"] = run_id
    return ev


def select_watch_batch(
    entries: list[tuple[int, str, str, str, dict[str, Any]]],
    *,
    cap: int = WATCH_MAX_EVENTS_PER_POST,
) -> tuple[list[tuple[int, str, str, str, dict[str, Any]]], int]:
    """Select at most `cap` watch entries: all `end` lines, newest `state` per run, and newest `tick`s.

    Returns `(selected_in_arrival_order, dropped_count)`.
    """
    limit = max(1, int(cap))
    if len(entries) <= limit:
        return list(entries), 0

    chosen: set[int] = set()

    # 1. Keep all `end` lines (newest first if more than `limit` ends arrived).
    for e in reversed(entries):
        if len(chosen) >= limit:
            break
        if e[2] == "end":
            chosen.add(e[0])

    # 2. Keep the newest `state` line per `(job, run)`.
    if len(chosen) < limit:
        newest_state: dict[tuple[str, str], tuple[int, str, str, str, dict[str, Any]]] = {}
        for e in entries:
            if e[2] == "state":
                newest_state[(e[1], e[3])] = e
        for e in sorted(newest_state.values(), key=lambda x: x[0], reverse=True):
            if len(chosen) >= limit:
                break
            chosen.add(e[0])

    # 3. Keep newest `tick` per `(job, run)` first, then newest remaining `tick`s.
    if len(chosen) < limit:
        newest_tick: dict[tuple[str, str], tuple[int, str, str, str, dict[str, Any]]] = {}
        for e in entries:
            if e[2] == "tick":
                newest_tick[(e[1], e[3])] = e
        for e in sorted(newest_tick.values(), key=lambda x: x[0], reverse=True):
            if len(chosen) >= limit:
                break
            chosen.add(e[0])

    if len(chosen) < limit:
        for e in reversed(entries):
            if len(chosen) >= limit:
                break
            if e[2] == "tick" and e[0] not in chosen:
                chosen.add(e[0])

    # 4. Fill any remaining slots with newest leftover entries (e.g., extra states).
    if len(chosen) < limit:
        for e in reversed(entries):
            if len(chosen) >= limit:
                break
            if e[0] not in chosen:
                chosen.add(e[0])

    selected = [e for e in entries if e[0] in chosen]
    return selected, len(entries) - len(selected)


def post_watch_events(
    shipper: BatchShipper,
    run_id: str,
    model: str,
    events: list[dict[str, Any]],
    *,
    max_per_post: int = WATCH_MAX_EVENTS_PER_POST,
) -> int:
    """Post at most one batch of `<= max_per_post` watch events to room `lab`.

    Refuses to post when the shipper's room is not `lab` (room/key isolation).
    Counts only events for which the shipper returned `True`.
    """
    if not events:
        return 0
    shipper_room = getattr(shipper, "room", watch_line.ROOM)
    if shipper_room != watch_line.ROOM:
        return 0
    cap = max(1, int(max_per_post))
    chunk = events[:cap]
    batch: dict[str, Any] = {
        "session_id": run_id,
        "model": model,
        "events": chunk,
    }
    try:
        if hasattr(shipper, "post_to_room"):
            ok = bool(shipper.post_to_room(watch_line.ROOM, batch))
        else:
            ok = bool(shipper.post(batch))
    except Exception:
        return 0
    return len(chunk) if ok else 0


class WatchRelay:
    """Rate-limited, room-isolated `[WATCH|...]` forwarder (<= 20 lines/post, <= 1 post/15s, +1 final flush)."""

    def __init__(
        self,
        shipper: BatchShipper,
        run_id: str,
        model: str,
        *,
        max_per_post: int = WATCH_MAX_EVENTS_PER_POST,
        min_interval_s: float = WATCH_MIN_POST_INTERVAL_S,
        clock: Any = None,
        sleep: Any = None,
    ) -> None:
        self.sleep = sleep or time.sleep
        self.shipper = shipper
        self.run_id = run_id
        self.model = model
        self.max_per_post = max(1, int(max_per_post))
        self.min_interval_s = max(0.0, float(min_interval_s))
        self.clock = clock or time.monotonic
        self._lock = threading.Lock()
        self._seq = 0
        self._pending: list[tuple[int, str, str, str, dict[str, Any]]] = []
        self._last_post_at: float | None = None
        self._final_flushed = False
        self._room_warned = False
        self.sent_count = 0
        self.post_count = 0
        self.dropped_count = 0
        self.bad_count = 0

    def add_line(self, line: str) -> bool:
        """Validate and buffer one `[WATCH|...]` line. Never raises."""
        try:
            parsed = watch_line.parse(line)
        except Exception:
            parsed = None
        if parsed is None:
            with self._lock:
                self.bad_count += 1
                bad_n = self.bad_count
            if bad_n <= 3:
                print(f"[compute-telem] watch: skipped invalid line ({bad_n})", file=sys.stderr, flush=True)
            return False
        job, kind, data = parsed
        ev: dict[str, Any] = {
            "kind": "status",
            "module": f"watch:{job}",
            "text": line.strip(),
        }
        if self.run_id:
            ev["run_id"] = self.run_id
        with self._lock:
            self._seq += 1
            self._pending.append((self._seq, job, kind, str(data.get("run") or ""), ev))
            if len(self._pending) >= WATCH_BUFFER_COMPACT_AT:
                self._pending, inc = select_watch_batch(self._pending, cap=self.max_per_post)
                self.dropped_count += inc
        return True

    def flush(self, *, final: bool = False) -> int:
        """Send at most one batch of `<= 20` watch lines if eligible under the 15s window (or once at final flush)."""
        with self._lock:
            if not self._pending:
                return 0
            shipper_room = getattr(self.shipper, "room", watch_line.ROOM)
            if shipper_room != watch_line.ROOM:
                self.dropped_count += len(self._pending)
                self._pending.clear()
                if not self._room_warned:
                    self._room_warned = True
                    print(
                        f"[compute-telem] watch: sender room is '{shipper_room}', not 'lab'; watch lines not sent (use --room lab)",
                        file=sys.stderr,
                        flush=True,
                    )
                return 0
            now = float(self.clock())
            if final:
                if self._final_flushed:
                    return 0
                self._final_flushed = True
            elif self._last_post_at is not None and (now - self._last_post_at) < self.min_interval_s:
                return 0
            selected, dropped_now = select_watch_batch(self._pending, cap=self.max_per_post)
            self._pending.clear()
            self.dropped_count += dropped_now
            self._last_post_at = now
        # The post runs without the lock: a slow network must never hold up the thread that reads the job's output.
        events = [e[4] for e in selected]
        sent = 0
        for attempt in range(WATCH_FINAL_TRIES if final else 1):
            if attempt:
                self.sleep(WATCH_RETRY_S)
            sent = post_watch_events(self.shipper, self.run_id, self.model, events, max_per_post=self.max_per_post)
            if sent > 0:
                break
        with self._lock:
            if sent > 0:
                self.post_count += 1
                self.sent_count += sent
            elif final:
                self.dropped_count += len(selected)
            else:
                # Nothing went out, so the lines wait for the next post. An `end` line must not get lost.
                self._pending = selected + self._pending
        return sent

    def report_summary(self) -> None:
        with self._lock:
            dropped = self.dropped_count
            bad = self.bad_count
        parts: list[str] = []
        if dropped > 0:
            parts.append(f"{dropped} left out")
        if bad > 0:
            parts.append(f"{bad} invalid skipped")
        if parts:
            print(f"[compute-telem] watch: {', '.join(parts)}", file=sys.stderr, flush=True)



def detect_local_build_proc() -> str:
    """Zero-PII check for an active local compiler/verification build process (returns generic tool name only)."""
    try:
        if platform.system() == "Windows":
            out = subprocess.check_output(
                ["tasklist", "/FO", "CSV", "/NH"],
                text=True,
                encoding="utf-8",
                errors="ignore",
                timeout=2,
            )
            for ln in out.splitlines():
                exe = ln.split(",", 1)[0].strip().strip('"').removesuffix(".exe").lower()
                if exe in ("lake", "lean", "cargo", "rustc", "yosys", "verilator", "wasm-opt"):
                    return exe
        else:
            out = subprocess.check_output(["ps", "-eo", "comm="], text=True, encoding="utf-8", errors="ignore", timeout=2)
            for ln in out.splitlines():
                nm = Path(ln.strip()).name.lower()
                if nm in ("lake", "lean", "cargo", "rustc", "yosys", "verilator", "wasm-opt"):
                    return nm
    except Exception:
        pass
    return ""


# Final status of a run whose exit code nobody saw. The site shows it neither as a success nor as a failure.
RESULT_UNKNOWN = "ended"


def cmd_local_auto_burst(args: argparse.Namespace, shipper: BatchShipper) -> int:
    """Watch passively (0 network writes while idle) and auto-stream local CPU/RAM/GPU during build bursts."""
    cwd = Path(args.cwd).resolve() if args.cwd else Path.cwd()
    sampler = LocalSystemSampler(target_dir=cwd)
    host = sampler.probe_host()
    if args.dry_run:
        print("[dry-run] auto-burst host:", json.dumps(streamd.scrub_obj(host, shipper.extra_redactions), ensure_ascii=False))
    duration = float(args.duration or 0)
    deadline = time.monotonic() + duration if duration > 0 else None
    print(f"[compute-telem] Auto-burst standby ({host.get('machine_type')} · 0 CU/hr). Watching for local lake/lean/cargo/eda builds...", flush=True)
    active_run: str | None = None
    active_tool = ""
    run_t0 = 0.0
    idle_since = 0.0
    sample_q: queue.Queue[dict[str, Any]] = queue.Queue()
    mod_q: queue.Queue[dict[str, Any]] = queue.Queue()
    ev_q: queue.Queue[dict[str, Any]] = queue.Queue()
    last_flush = 0.0
    sampler.sample()
    try:
        while True:
            if deadline is not None and time.monotonic() >= deadline:
                break
            tool = detect_local_build_proc()
            now_m = time.monotonic()
            if tool and not active_run:
                active_run = make_run_id("local")
                active_tool = tool
                run_t0 = now_m
                idle_since = 0.0
                target_lbl = args.target or f"Local {tool}"
                shipper.post({
                    "session_id": active_run,
                    "active": True,
                    "active_module": f"Local.{tool}",
                    "model": args.model,
                    "events": [{"kind": "status", "text": f"Local Build Detected ({tool}): {host.get('machine_type')} · {host.get('cpu_cores')}c · {host.get('ram_total_gb','?')}GB RAM · 0 CU/hr"}],
                    "build": {"run_id": active_run, "status": "running", "target": target_lbl, "host": host},
                })
                last_flush = now_m
            if active_run:
                sample_q.put(sampler.sample())
                if now_m - last_flush >= 1.2:
                    _flush_queues(shipper, active_run, args.target or f"Local {active_tool}", args.model, sample_q, mod_q, ev_q, active=True)
                    last_flush = now_m
                if not tool:
                    if idle_since == 0.0:
                        idle_since = now_m
                    elif now_m - idle_since >= 6.0:
                        elap = round(max(0.1, now_m - run_t0), 2)
                        _flush_queues(shipper, active_run, args.target or f"Local {active_tool}", args.model, sample_q, mod_q, ev_q, active=False, final_status=RESULT_UNKNOWN, summary={"elapsed_s": elap, "cu_per_hr": 0.0, "cu_consumed": 0.0, "usd_consumed": 0.0})
                        active_run = None
                        active_tool = ""
                        idle_since = 0.0
                else:
                    idle_since = 0.0
                time.sleep(max(0.25, float(args.interval)))
            else:
                time.sleep(1.5)
    except KeyboardInterrupt:
        pass
    finally:
        if active_run:
            elap = round(max(0.1, time.monotonic() - run_t0), 2)
            _flush_queues(shipper, active_run, args.target or f"Local {active_tool}", args.model, sample_q, mod_q, ev_q, active=False, final_status=RESULT_UNKNOWN, summary={"elapsed_s": elap, "cu_per_hr": 0.0, "cu_consumed": 0.0, "usd_consumed": 0.0})
        sampler.close()
    return 0


def cmd_local(args: argparse.Namespace, shipper: BatchShipper) -> int:
    if getattr(args, "auto_burst", False):
        return cmd_local_auto_burst(args, shipper)
    cwd = Path(args.cwd).resolve() if args.cwd else Path.cwd()
    run_id = args.run_id or make_run_id("local")
    sampler = LocalSystemSampler(target_dir=cwd)
    host = sampler.probe_host()
    cmd_list = list(args.command or [])
    if cmd_list and cmd_list[0] == "--":
        cmd_list = cmd_list[1:]
    target_label = args.target or (" ".join(cmd_list[-2:]) if cmd_list else "Local Proofing")
    if args.dry_run:
        print("[dry-run] local host:", json.dumps(streamd.scrub_obj(host, shipper.extra_redactions), ensure_ascii=False))

    t0 = time.monotonic()
    shipper.post(
        {
            "session_id": run_id,
            "active": True,
            "active_module": target_label.split()[0] if target_label else "Local",
            "model": args.model,
            "events": [
                {
                    "kind": "status",
                    "text": (
                        f"Local Rig Ready: {host.get('machine_type')} · {host.get('cpu_cores')}c "
                        f"{host.get('cpu_model','')} · {host.get('ram_total_gb','?')}GB RAM · "
                        f"{host.get('accelerator','CPU')} · 0 CU/hr ($0.00/hr)"
                    ),
                }
            ],
            "build": {
                "run_id": run_id,
                "status": "running",
                "target": target_label,
                "host": host,
            },
        }
    )

    sample_q: queue.Queue[dict[str, Any]] = queue.Queue()
    mod_q: queue.Queue[dict[str, Any]] = queue.Queue()
    ev_q: queue.Queue[dict[str, Any]] = queue.Queue()
    watch_relay = WatchRelay(shipper, run_id, args.model)
    stop_ev = threading.Event()

    def sample_loop() -> None:
        sampler.sample()  # prime delta counters
        while not stop_ev.is_set():
            stop_ev.wait(args.interval)
            if stop_ev.is_set():
                break
            sample_q.put(sampler.sample())

    def flush_loop() -> None:
        while not stop_ev.is_set():
            stop_ev.wait(1.2)
            watch_relay.flush(final=False)
            _flush_queues(shipper, run_id, target_label, args.model, sample_q, mod_q, ev_q, active=True)

    t_s = threading.Thread(target=sample_loop, daemon=True)
    t_f = threading.Thread(target=flush_loop, daemon=True)
    t_s.start()
    t_f.start()

    rc = 1 if cmd_list else 0  # a command that cannot start has failed
    try:
        if cmd_list:
            proc = subprocess.Popen(
                cmd_list,
                cwd=str(cwd),
                stdout=subprocess.PIPE,
                stderr=subprocess.STDOUT,
                text=True,
                encoding="utf-8",
                errors="replace",
                bufsize=1,
            )
            assert proc.stdout
            for raw in proc.stdout:
                sys.stdout.write(raw)
                sys.stdout.flush()
                ln = raw.rstrip("\r\n")
                if not ln:
                    continue
                if ln.startswith(WATCH_PREFIX):
                    watch_relay.add_line(ln)
                    continue
                mi = parse_built_module_line(ln)
                if mi:
                    mod_q.put(mi)
                if mi or re.search(r"\berror\b|warning:|sorry|Build completed|\[\d+/\d+\]", ln, re.I):
                    ev_q.put({"kind": "lean", "module": mi["module"] if mi else "", "text": streamd.scrub_text(ln)[:300]})
            rc = proc.wait()
        else:
            duration = float(args.duration or 0)
            print(
                f"[compute-telem] Monitoring local workstation ({host.get('machine_type')}) -> {run_id}. "
                f"{f'Running for {duration:.0f}s...' if duration > 0 else 'Press Ctrl+C to stop.'}",
                flush=True,
            )
            deadline = time.monotonic() + duration if duration > 0 else None
            while True:
                if deadline is not None and time.monotonic() >= deadline:
                    break
                time.sleep(0.5)
    except KeyboardInterrupt:
        rc = 130 if cmd_list else 0
    finally:
        stop_ev.set()
        t_s.join(timeout=1.5)
        t_f.join(timeout=1.5)
        sampler.close()
        watch_relay.flush(final=True)
        watch_relay.report_summary()
        elap = round(max(0.01, time.monotonic() - t0), 2)
        status = "completed" if rc == 0 else "failed"
        _flush_queues(
            shipper,
            run_id,
            target_label,
            args.model,
            sample_q,
            mod_q,
            ev_q,
            active=False,
            final_status=status,
            summary={"elapsed_s": elap, "exit_code": rc, "cu_per_hr": 0.0, "cu_consumed": 0.0, "usd_consumed": 0.0},
        )
    return rc


def _flush_queues(
    shipper: BatchShipper,
    run_id: str,
    target_label: str,
    model: str,
    sample_q: queue.Queue[dict[str, Any]],
    mod_q: queue.Queue[dict[str, Any]],
    ev_q: queue.Queue[dict[str, Any]],
    *,
    active: bool,
    final_status: str | None = None,
    summary: dict[str, Any] | None = None,
) -> None:
    def drain(q: queue.Queue[dict[str, Any]]) -> list[dict[str, Any]]:
        items: list[dict[str, Any]] = []
        while True:
            try:
                items.append(q.get_nowait())
            except queue.Empty:
                return items

    samples, mods, events = drain(sample_q), drain(mod_q), drain(ev_q)
    if not samples and not mods and not events and not final_status:
        return
    build_part: dict[str, Any] = {"run_id": run_id, "target": target_label}
    if final_status:
        build_part["status"] = final_status
    if summary:
        build_part["summary"] = summary
    if samples:
        build_part["samples"] = samples
    if mods:
        build_part["modules"] = mods
    if final_status:
        elap = (summary or {}).get("elapsed_s", 0)
        events.append(
            {
                "kind": "status",
                "text": f"Local workstation run {final_status} in {elap:.2f}s · 0 CU ($0.00) · exit={(summary or {}).get('exit_code', 'unknown')}",
            }
        )
    shipper.post(
        {
            "session_id": run_id,
            "active": active,
            "active_module": mods[-1]["module"] if mods else "",
            "model": model,
            "events": events,
            "build": build_part,
        }
    )


SLOT_KEY_ALIASES: dict[str, tuple[str, str]] = {
    "u1": ("primary", "U1"),
    "1": ("primary", "U1"),
    "primary": ("primary", "U1"),
    "u2": ("secondary", "U2"),
    "2": ("secondary", "U2"),
    "secondary": ("secondary", "U2"),
    "u3": ("tertiary", "U3"),
    "3": ("tertiary", "U3"),
    "tertiary": ("tertiary", "U3"),
}


def _bitflux_config_dir() -> Path:
    env_dir = os.environ.get("BITFLUX_DIR") or os.environ.get("COLAB_CLOUD_HUB_DIR")
    if env_dir:
        return Path(env_dir)
    bf = Path.home() / ".config" / "bitflux"
    if bf.is_dir():
        return bf
    legacy = Path.home() / ".config" / "colab-cloud-hub"
    return legacy if legacy.is_dir() else bf


def _resolve_pool_badge_for_email(email: str) -> str:
    """Map a local account email to an anonymized zero-PII pool badge ('U1'|'U2'|'U3'), or '' if it is not known."""
    em = (email or "").strip().lower()
    if not em:
        return ""
    for cfg_path in (
        Path.home() / ".config" / "homelab" / "ultra_accounts.json",
        _bitflux_config_dir() / "accounts.json",
    ):
        if cfg_path.is_file():
            try:
                data = json.loads(cfg_path.read_text(encoding="utf-8", errors="ignore"))
                slots = data.get("slots") if isinstance(data, dict) else None
                if isinstance(slots, dict):
                    for sk, meta in slots.items():
                        if isinstance(meta, dict) and str(meta.get("email") or "").strip().lower() == em:
                            return str(meta.get("badge") or SLOT_KEY_ALIASES.get(sk, ("", ""))[1])
            except Exception:
                pass
    return ""


def _detect_default_colab_pool() -> str:
    """Detect anonymized Ultra pool ('U1'|'U2'|'U3') currently signed into default colab-cli, or '' if it is not known."""
    env_slot = (os.environ.get("BITFLUX_ACTIVE_COLAB_SLOT") or "").strip().lower()
    if env_slot in SLOT_KEY_ALIASES:
        return SLOT_KEY_ALIASES[env_slot][1]
    for active_fp in (
        _bitflux_config_dir() / "active_slot.json",
        Path.home() / ".config" / "colab-cloud-hub" / "active_slot.json",
    ):
        if active_fp.is_file():
            try:
                raw = json.loads(active_fp.read_text(encoding="utf-8", errors="ignore"))
                cs = str(raw.get("colab_slot") or "").strip().lower()
                if cs in SLOT_KEY_ALIASES:
                    return SLOT_KEY_ALIASES[cs][1]
            except Exception:
                pass
    colab_bin = shutil.which("colab")
    if colab_bin:
        try:
            kw: dict[str, Any] = {}
            if os.name == "nt" and hasattr(subprocess, "CREATE_NO_WINDOW"):
                kw["creationflags"] = subprocess.CREATE_NO_WINDOW
            p = subprocess.run([colab_bin, "whoami"], stdin=subprocess.DEVNULL, capture_output=True, text=True, timeout=6, **kw)
            m = re.search(r"[\w.+-]+@[\w.-]+\.[A-Za-z]{2,}", p.stdout or "")
            if m:
                return _resolve_pool_badge_for_email(m.group(0))
        except Exception:
            pass
    return ""


def _resolve_colab_slot_exec(slot_raw: str) -> tuple[str, list[str], dict[str, str]]:
    """Resolve optional --slot (u1|u2|u3|auto) into (zero_pii_badge, extra_colab_flags, extra_env)."""
    raw = (slot_raw or os.environ.get("BITFLUX_ACTIVE_COLAB_SLOT") or "").strip().lower()
    if not raw or raw == "auto":
        return _detect_default_colab_pool(), [], {}
    if raw not in SLOT_KEY_ALIASES:
        return _detect_default_colab_pool(), [], {}
    slot_key, badge = SLOT_KEY_ALIASES[raw]
    bf_dir = _bitflux_config_dir()
    adc_candidates = [
        bf_dir / "colab_adc" / f"{slot_key}.json",
        bf_dir / "gcloud_adc" / slot_key / "application_default_credentials.json",
    ]
    adc_file = next((p for p in adc_candidates if p.is_file()), None)
    if adc_file is not None:
        sess_cfg = bf_dir / f"colab_sessions_{slot_key}.json"
        sess_cfg.parent.mkdir(parents=True, exist_ok=True)
        return (
            badge,
            ["--auth", "adc", "--config", str(sess_cfg)],
            {"GOOGLE_APPLICATION_CREDENTIALS": str(adc_file), "BITFLUX_ACTIVE_COLAB_SLOT": slot_key},
        )
    return badge, [], {"BITFLUX_ACTIVE_COLAB_SLOT": slot_key}


def cmd_colab_exec(args: argparse.Namespace, shipper: BatchShipper) -> int:
    if args.file:
        mode = "file"
        payload_src = Path(args.file).read_text(encoding="utf-8")
        default_target = Path(args.file).stem
    elif args.cmd:
        mode = "cmd"
        payload_src = args.cmd
        default_target = args.cmd.strip()[:72]
    else:
        raise SystemExit("colab-exec requires either --file <script.py> or --cmd '<shell command>'")

    compute_pool, extra_colab_flags, extra_env = _resolve_colab_slot_exec(getattr(args, "slot", ""))
    if not compute_pool:
        print("[compute-telem] cannot tell which pool this account is, so the run carries none (--slot names it)", file=sys.stderr, flush=True)
    target_label = args.target or default_target
    run_id = args.run_id or make_run_id(f"colab-{args.session}")
    b64 = base64.b64encode(payload_src.encode("utf-8")).decode("ascii")
    wrapper_src = (
        COLAB_WRAPPER_TEMPLATE.replace("__MODE_JSON__", json.dumps(mode))
        .replace("__PAYLOAD_B64_JSON__", json.dumps(b64))
        .replace("__CWD_JSON__", json.dumps(args.remote_cwd or "/content/PhysProof"))
    )

    if args.dry_run:
        print(f"[dry-run] colab-exec session={args.session} pool={compute_pool} run_id={run_id} mode={mode} target={target_label} wrapper_bytes={len(wrapper_src)}")
        return 0

    colab_bin = shutil.which("colab")
    if not colab_bin:
        raise SystemExit("`colab` CLI not found on PATH.")

    shipper.post(
        {
            "session_id": run_id,
            "active": True,
            "active_module": target_label.split()[0],
            "model": args.model,
            "events": [{"kind": "status", "text": f"Colab CLI exec started on session '{args.session}'{f' ({compute_pool})' if compute_pool else ''} · target: {target_label}"}],
            "build": {"run_id": run_id, "status": "running", "target": target_label, "host": {"provider": "Google Colab", "compute_pool": compute_pool}},
        }
    )

    tmp_path = Path(tempfile.gettempdir()) / f"pp_colab_wrap_{os.getpid()}_{secrets.token_hex(3)}.py"
    tmp_path.write_text(wrapper_src, encoding="utf-8")
    rc = 1
    pending_samples: list[dict[str, Any]] = []
    pending_mods: list[dict[str, Any]] = []
    pending_events: list[dict[str, Any]] = []
    watch_relay = WatchRelay(shipper, run_id, args.model)
    host_update: dict[str, Any] | None = None
    last_flush = time.monotonic()
    saw_done = False

    def flush(final_status: str | None = None, summary: dict[str, Any] | None = None) -> None:
        nonlocal host_update, last_flush
        watch_relay.flush(final=bool(final_status))
        if not pending_samples and not pending_mods and not pending_events and not host_update and not final_status:
            return
        bp: dict[str, Any] = {"run_id": run_id, "target": target_label}
        if final_status:
            bp["status"] = final_status
        if host_update:
            host_update.setdefault("compute_pool", compute_pool)
            bp["host"] = host_update
            host_update = None
        if summary:
            bp["summary"] = summary
        if pending_samples:
            bp["samples"] = list(pending_samples)
            pending_samples.clear()
        if pending_mods:
            bp["modules"] = list(pending_mods)
            pending_mods.clear()
        evs = list(pending_events)
        pending_events.clear()
        shipper.post(
            {
                "session_id": run_id,
                "active": final_status is None,
                "active_module": (bp.get("modules") or [{}])[-1].get("module", ""),
                "model": args.model,
                "events": evs,
                "build": bp,
            }
        )
        last_flush = time.monotonic()

    try:
        cmd = [colab_bin, *extra_colab_flags, "exec", "--session", args.session, "--file", str(tmp_path), "--timeout", str(args.timeout)]
        proc_env = os.environ.copy()
        proc_env.update(extra_env)
        proc = subprocess.Popen(cmd, stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True, encoding="utf-8", errors="replace", bufsize=1, env=proc_env)
        assert proc.stdout
        for raw in proc.stdout:
            ln = raw.rstrip("\r\n")
            if TELEM_PREFIX in ln:
                idx = ln.index(TELEM_PREFIX)
                prefix_txt = ln[:idx]
                if prefix_txt:
                    sys.stdout.write(prefix_txt + "\n")
                    sys.stdout.flush()
                    if prefix_txt.startswith(WATCH_PREFIX):
                        watch_relay.add_line(prefix_txt)
                try:
                    obj = json.loads(ln[idx + len(TELEM_PREFIX) :])
                except json.JSONDecodeError:
                    continue
                typ = obj.get("type")
                if typ == "host" and isinstance(obj.get("host"), dict):
                    host_update = obj["host"]
                    flush()
                elif typ == "sample" and isinstance(obj.get("sample"), dict):
                    pending_samples.append(obj["sample"])
                elif typ == "done":
                    saw_done = True
                    flush(final_status=str(obj.get("status") or "completed"), summary=obj.get("summary"))
            else:
                sys.stdout.write(raw)
                sys.stdout.flush()
                if ln.startswith(WATCH_PREFIX):
                    watch_relay.add_line(ln)
                else:
                    mi = parse_built_module_line(ln)
                    if mi:
                        pending_mods.append(mi)
                    if mi or re.search(r"\berror\b|Built |\[\d+/\d+\]", ln):
                        pending_events.append({"kind": "lean", "module": mi["module"] if mi else "", "text": streamd.scrub_text(ln)[:280]})
            if time.monotonic() - last_flush >= 1.2:
                flush()
        rc = proc.wait()
    finally:
        try:
            tmp_path.unlink(missing_ok=True)
        except OSError:
            pass
        watch_relay.flush(final=True)
        watch_relay.report_summary()
        if not saw_done and rc == 0:
            pending_events.append({"kind": "status", "text": "The end of the job was not seen, so its result is not known."})
            print("[compute-telem] colab ended without the job's last message: its result is not known", file=sys.stderr, flush=True)
            flush(final_status=RESULT_UNKNOWN)
        elif not saw_done:
            flush(final_status="failed", summary={"exit_code": rc})
    return rc


def _is_lease_expired(expires_at: Any) -> bool:
    if not expires_at or not isinstance(expires_at, str):
        return False
    try:
        from datetime import datetime, timezone

        s = expires_at.strip().replace("Z", "+00:00")
        dt = datetime.fromisoformat(s)
        if dt.tzinfo is None:
            dt = dt.replace(tzinfo=timezone.utc)
        return dt.timestamp() < time.time()
    except Exception:
        return False


def discover_colab_sessions(sessions_filter: list[str] | None = None, only_physproof: bool = False) -> list[dict[str, Any]]:
    """Read public non-secret metadata across ALL Tri-Ultra (U1/U2/U3) Colab session stores."""
    default_pool = _detect_default_colab_pool()
    bf_dir = _bitflux_config_dir()
    legacy_dir = Path.home() / ".config" / "colab-cloud-hub"
    sources: list[tuple[Path, str]] = [
        (Path.home() / ".config" / "colab-cli" / "sessions.json", default_pool),
        (bf_dir / "colab_sessions_primary.json", "U1"),
        (bf_dir / "colab_sessions_secondary.json", "U2"),
        (bf_dir / "colab_sessions_tertiary.json", "U3"),
    ]
    if legacy_dir != bf_dir and legacy_dir.is_dir():
        sources.extend([
            (legacy_dir / "colab_sessions_primary.json", "U1"),
            (legacy_dir / "colab_sessions_secondary.json", "U2"),
            (legacy_dir / "colab_sessions_tertiary.json", "U3"),
        ])

    want = {s.strip().lower() for s in (sessions_filter or []) if s.strip()}
    out: list[dict[str, Any]] = []
    seen: dict[str, dict[str, Any]] = {}
    phys_markers = ("physproof", "lean", "exp-", "rung2-", "pi-lab-")

    for cfg_path, pool_badge in sources:
        if not cfg_path.is_file():
            continue
        try:
            raw = json.loads(cfg_path.read_text(encoding="utf-8", errors="ignore"))
        except Exception:
            continue
        if not isinstance(raw, dict):
            continue
        for name, meta in raw.items():
            if not isinstance(meta, dict):
                continue
            lname = str(name).lower()
            if want and lname not in want:
                continue
            if only_physproof and not any(m in lname for m in phys_markers):
                continue
            if meta.get("running") is False or _is_lease_expired(meta.get("token_expires_at")):
                continue
            ep = str(meta.get("endpoint") or "")
            dedupe_k = ep or f"{pool_badge}:{lname}"
            if dedupe_k in seen:
                seen[dedupe_k]["compute_pool"] = seen[dedupe_k]["compute_pool"] or pool_badge
                continue
            shape = str(meta.get("machine_shape") or "")
            acc = str(meta.get("accelerator") or "")
            var = str(meta.get("variant") or "")
            cu_hr, tier = resolve_colab_cu_rate(acc, var, shape)
            geo = decode_colab_endpoint_geo(ep)
            seen[dedupe_k] = {
                "key": dedupe_k,
                "name": str(name),
                "compute_pool": pool_badge,
                "endpoint_prefix": ep.split("-")[2] if len(ep.split("-")) >= 3 else "",
                "session_id_short": str(meta.get("session_id") or "")[:8],
                "accelerator": acc or ({"CPU High-RAM": "None (CPU High-RAM)", "CPU Standard": "None (CPU)"}.get(tier, tier)),
                "runtime_tier": tier,
                "cu_per_hr": cu_hr,
                "machine_type": f"colab-{name}" if not acc else f"colab-{acc.lower()}",
                "last_execution": meta.get("last_execution"),
                **geo,
            }
            out.append(seen[dedupe_k])
    return out


def tail_colab_history_lines(session_name: str, offsets: dict[str, int]) -> list[tuple[int, str]]:
    """Read newly appended stdout lines from ~/.config/colab-cli/history/<session>.jsonl."""
    hpath = Path.home() / ".config" / "colab-cli" / "history" / f"{session_name}.jsonl"
    if not hpath.is_file():
        return []
    sz = hpath.stat().st_size
    out: list[tuple[int, str]] = []
    with hpath.open("rb") as f:
        if session_name not in offsets:
            # Start near the tail (last 64 KB) on initial attach so recent progress shows immediately,
            # at the start of the record that is there
            off = max(0, sz - 65536)
            while off > 0:
                block = max(0, off - 65536)
                f.seek(block)
                cut = f.read(off - block).rfind(b"\n")
                off = block + cut + 1
                if cut >= 0:
                    break
            offsets[session_name] = off
        off = offsets[session_name]
        if sz < off:
            off = 0
        if sz == off:
            return []
        f.seek(off)
        chunk = f.read(262144)
        while b"\n" not in chunk:
            more = f.read(262144)
            if not more:
                break
            chunk += more
    # A record is taken only when it is whole; the next read starts at the rest.
    end = chunk.rfind(b"\n") + 1
    try:
        json.loads(chunk[end:])
        end = len(chunk)  # the last record has no line break yet, but it is complete
    except ValueError:
        pass
    offsets[session_name] = off + end
    chunk = chunk[:end]
    for raw_ln in chunk.decode("utf-8", errors="replace").split("\n"):
        if not raw_ln.strip():
            continue
        try:
            obj = json.loads(raw_ln)
        except json.JSONDecodeError:
            continue
        if obj.get("event_type") != "execution":
            continue
        outs = obj.get("outputs")
        chunks: list[str] = []
        if isinstance(outs, list):
            for item in outs:
                if not isinstance(item, dict):
                    continue
                if isinstance(item.get("text"), str):
                    chunks.append(item["text"])
                elif isinstance(item.get("text"), list):
                    chunks.append("".join(str(x) for x in item["text"]))
                elif item.get("output_type") == "error" and item.get("evalue"):
                    chunks.append(f"error: {item.get('ename', 'Error')}: {item.get('evalue')}")
        if not chunks:
            continue
        ts_ms = int(time.time() * 1000)
        for blk in chunks:
            for sub in blk.splitlines():
                s = sub.strip()
                if s:
                    out.append((ts_ms, s))
    return out


def cmd_colab_watch(args: argparse.Namespace, shipper: BatchShipper) -> int:
    sessions_filter = [s.strip() for s in (args.sessions or "").split(",") if s.strip()]
    offsets: dict[str, int] = {}
    # By endpoint, because sessions in two pools can have the same name
    runs: dict[str, dict[str, Any]] = {}
    warned_pool = False
    duration = float(args.duration or 0)
    deadline = time.monotonic() + duration if duration > 0 else None

    print(
        f"[compute-telem] Watching Colab CLI sessions ({sessions_filter or ('physproof/*' if args.all_physproof else 'all')}) -> {shipper.endpoint}",
        flush=True,
    )
    try:
        while True:
            sessions = discover_colab_sessions(sessions_filter or None, only_physproof=args.all_physproof)
            for s in sessions:
                name = s["name"]
                if s["key"] not in runs:
                    rid = f"colab-watch-{re.sub(r'[^a-z0-9_-]', '', name.lower())[:14]}-{s.get('session_id_short') or secrets.token_hex(2)}"
                    if any(r["rid"] == rid for r in runs.values()):
                        rid += f"-{secrets.token_hex(2)}"
                    runs[s["key"]] = {"rid": rid, "t0": time.monotonic(), "posted": False}
                run = runs[s["key"]]
                rid = run["rid"]
                run["missed"] = 0
                if not s["compute_pool"] and not warned_pool:
                    warned_pool = True
                    print("[compute-telem] cannot tell which pool the signed-in account is, so its sessions carry none", file=sys.stderr, flush=True)
                # The history file is named after the session only: of two sessions with one name, the first gets its lines.
                lines = tail_colab_history_lines(name, offsets)
                mods: list[dict[str, Any]] = []
                events: list[dict[str, Any]] = []
                latest_stage = ""
                for ts_ms, ln in lines:
                    mi = parse_built_module_line(ln, ts_ms)
                    if mi:
                        mods.append(mi)
                    mp = PROGRESS_LINE_RE.search(ln)
                    if mp:
                        latest_stage = f"Lake [{mp.group(1)}/{mp.group(2)}] {mp.group(3)}"
                    if mi or mp or re.search(r"\berror\b|Build completed", ln, re.I):
                        events.append({"kind": "lean", "module": mi["module"] if mi else "", "text": f"[{name}] {ln[:240]}"})
                elap = round(max(1.0, time.monotonic() - run["t0"]), 1)
                cu_hr = float(s["cu_per_hr"])
                cu_used = round((elap / 3600.0) * cu_hr, 6)
                host = {
                    "provider": "Google Colab",
                    "runtime_tier": s["runtime_tier"],
                    "compute_pool": s["compute_pool"],
                    # The session list names neither the processor nor the memory, so they stay out.
                    "machine_type": s["machine_type"],
                    "accelerator": s["accelerator"],
                    "cu_per_hr": cu_hr,
                    "gcp_zone": s.get("gcp_zone", ""),
                    "gcp_region": s.get("gcp_region", ""),
                    "country": s.get("country", ""),
                    "edge_colo": s.get("edge_colo", ""),
                }
                run["summary"] = {"elapsed_s": elap, "cu_per_hr": cu_hr, "cu_consumed": cu_used, "usd_consumed": round(cu_used * 0.10, 6)}
                if mods or events or args.heartbeat:
                    run["posted"] = True
                    bp: dict[str, Any] = {
                        "run_id": rid,
                        "status": "running",
                        "target": latest_stage or f"Colab:{name}",
                        "host": host,
                        "summary": run["summary"],
                    }
                    if mods:
                        bp["modules"] = mods[-25:]
                    shipper.post(
                        {
                            "session_id": rid,
                            "active": True,
                            "active_module": mods[-1]["module"] if mods else "",
                            "model": args.model,
                            "events": events[-15:],
                            "build": bp,
                        }
                    )
            listed = {s["key"] for s in sessions}
            for key in [k for k in runs if k not in listed]:
                run = runs[key]
                run["missed"] += 1
                if run["missed"] < 3:  # the session list can be unreadable for a moment while colab writes it
                    continue
                del runs[key]
                if run["posted"]:
                    shipper.post(
                        {
                            "session_id": run["rid"],
                            "active": False,
                            "active_module": "",
                            "model": args.model,
                            "events": [{"kind": "status", "text": "The Colab session is no longer listed. The result of its last job is not known."}],
                            "build": {"run_id": run["rid"], "status": RESULT_UNKNOWN, "summary": run["summary"]},
                        }
                    )
            if args.once or (deadline is not None and time.monotonic() >= deadline):
                break
            time.sleep(max(1.0, float(args.poll_interval)))
    except KeyboardInterrupt:
        pass
    return 0


def build_parser() -> argparse.ArgumentParser:
    p = argparse.ArgumentParser(description="Lightweight Zero-PII Telemetry Emitter for Colab CLI & Local Workstations.")
    p.add_argument("--endpoint", default=os.environ.get("PHYSPROOF_LIVE_ENDPOINT", DEFAULT_ENDPOINT))
    p.add_argument("--room", default=os.environ.get("PHYSPROOF_LIVE_ROOM", "main"))
    p.add_argument("--token", default=None, help="Optional LIVE_INGEST_TOKEN override (otherwise resolved via env/op_cache).")
    p.add_argument("--model", default="Antigravity")
    p.add_argument("--dry-run", action="store_true", help="Print scrubbed telemetry payloads locally without POSTing.")
    p.add_argument("--no-stream", action="store_true", help="Disable telemetry streaming cleanly.")

    sub = p.add_subparsers(dest="subcmd", required=True)

    p_loc = sub.add_parser("local", help="Stream zero-PII local workstation (Legion/Mac/Linux) metrics & optional Lean build.")
    p_loc.add_argument("--cwd", default="", help="Working directory for the command / disk probe.")
    p_loc.add_argument("--target", default="", help="Build target label shown on #telemetry/compute.")
    p_loc.add_argument("--run-id", default="", help="Optional custom run_id.")
    p_loc.add_argument("--interval", type=float, default=0.5, help="Sample interval in seconds (default 0.5).")
    p_loc.add_argument("--watch", action="store_true", help="Monitor local hardware continuously without wrapping a command.")
    p_loc.add_argument("--auto-burst", action="store_true", help="Stay zero-write idle until a local lake/lean/cargo/eda build runs, then stream 500ms CPU/RAM/GPU telemetry automatically.")
    p_loc.add_argument("--duration", type=float, default=0.0, help="Optional max monitor duration in seconds for --watch / --auto-burst.")
    p_loc.add_argument("command", nargs=argparse.REMAINDER, help="Command to execute and stream (e.g. -- lake build PhysProof).")

    p_ce = sub.add_parser("colab-exec", help="Wrap any `colab exec` script or command with 500ms telemetry streaming.")
    p_ce.add_argument("-s", "--session", required=True, help="Colab CLI session name (e.g. physproof, physproof-dict).")
    p_ce.add_argument("--slot", default="", help="Optional Tri-Ultra slot (u1|u2|u3|auto) using Bitflux isolated Colab ADC.")
    p_ce.add_argument("-f", "--file", default="", help="Local Python script to execute in Colab with telemetry attached.")
    p_ce.add_argument("--cmd", default="", help="Remote shell command to execute in Colab with telemetry attached.")
    p_ce.add_argument("--remote-cwd", default="/content/PhysProof", help="Remote working dir for --cmd.")
    p_ce.add_argument("--target", default="", help="Display target label.")
    p_ce.add_argument("--run-id", default="", help="Optional custom run_id.")
    p_ce.add_argument("--timeout", type=float, default=0.0, help="colab exec timeout (0 = unlimited).")

    p_cw = sub.add_parser("colab-watch", help="Watch active Colab CLI sessions & history logs and stream live progress.")
    p_cw.add_argument("--sessions", default="", help="Comma-separated Colab session names to watch.")
    p_cw.add_argument("--all-physproof", action="store_true", help="Auto-watch all running physproof*/lean* Colab sessions.")
    p_cw.add_argument("--poll-interval", type=float, default=3.0, help="Polling interval in seconds (default 3.0).")
    p_cw.add_argument("--heartbeat", action="store_true", help="Emit periodic status heartbeats even when no new lines arrived.")
    p_cw.add_argument("--once", action="store_true", help="Run a single discovery/tail pass and exit.")
    p_cw.add_argument("--duration", type=float, default=0.0, help="Optional max watch duration in seconds.")
    return p


def main(argv: list[str] | None = None) -> int:
    parser = build_parser()
    args = parser.parse_args(argv)
    token = "" if (args.dry_run or args.no_stream) else streamd.resolve_token(args.token)
    extra = streamd.load_extra_redactions(None)
    shipper = BatchShipper(
        endpoint=args.endpoint,
        room=args.room,
        token=token,
        extra_redactions=extra,
        dry_run=args.dry_run,
    )
    if args.subcmd == "local":
        return cmd_local(args, shipper)
    if args.subcmd == "colab-exec":
        return cmd_colab_exec(args, shipper)
    if args.subcmd == "colab-watch":
        return cmd_colab_watch(args, shipper)
    return 1


if __name__ == "__main__":
    raise SystemExit(main())
