#!/usr/bin/env python3
"""Run a targeted profiled Lean 4 build on Google Colab High-RAM CPU and stream
exhaustive zero-PII Colab hardware + 500ms utilization + Lean profiler + #print axioms
telemetry live into https://physproof.thisness.us/ (`LiveTraceRoom` + `TelemetryHub` DOs).
"""
from __future__ import annotations

import argparse
import base64
import json
import os
import re
import subprocess
import sys
import time
from pathlib import Path
from typing import Any

SCRIPT_DIR = Path(__file__).resolve().parent
sys.path.insert(0, str(SCRIPT_DIR))
import physproof_streamd as streamd  # noqa: E402

REMOTE_RUNNER_TEMPLATE = r'''
import json, mmap, os, platform, re, shutil, subprocess, sys, threading, time, urllib.request

ROOT = "/content/PhysProof"
TARGETS = __TARGETS_JSON__
AXIOM_PROBES = __AXIOM_PROBES_JSON__
RUN_ID = __RUN_ID_JSON__
CU_PER_HR = 0.26
USD_PER_CU = 0.10

os.environ["PATH"] = os.path.expanduser("~/.elan/bin") + ":" + os.environ.get("PATH", "")

def emit(obj):
    print("TELEM_JSON:" + json.dumps(obj, ensure_ascii=False), flush=True)

def run_cmd(cmd, cwd=ROOT, timeout=300):
    p = subprocess.run(cmd, cwd=cwd, stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True, timeout=timeout)
    return p.returncode, p.stdout

def probe_gce_meta(path):
    try:
        req = urllib.request.Request(
            f"http://169.254.169.254/computeMetadata/v1/{path}",
            headers={"Metadata-Flavor": "Google"},
        )
        with urllib.request.urlopen(req, timeout=1.5) as r:
            return r.read().decode("utf-8", errors="replace").strip()
    except Exception:
        return ""

def probe_host():
    host = {
        "provider": "Google Colab",
        "runtime_tier": "CPU High-RAM",
        "cu_per_hr": CU_PER_HR,
        "accelerator": "None (CPU High-RAM)",
    }
    # CPU details
    cpuinfo = ""
    try:
        cpuinfo = open("/proc/cpuinfo", "r", encoding="utf-8", errors="ignore").read()
    except Exception:
        pass
    m_model = re.search(r"model name\s*:\s*(.+)", cpuinfo)
    m_mhz = re.search(r"cpu MHz\s*:\s*([\d.]+)", cpuinfo)
    m_cache = re.search(r"cache size\s*:\s*(.+)", cpuinfo)
    m_flags = re.search(r"flags\s*:\s*(.+)", cpuinfo)
    host["cpu_model"] = m_model.group(1).strip() if m_model else platform.processor() or "x86_64 CPU"
    host["cpu_arch"] = platform.machine()
    host["cpu_cores"] = os.cpu_count() or 1
    host["cpu_threads"] = os.cpu_count() or 1
    if m_mhz:
        host["cpu_mhz"] = round(float(m_mhz.group(1)), 1)
    if m_cache:
        host["cpu_cache"] = m_cache.group(1).strip()
    if m_flags:
        interesting = [f for f in m_flags.group(1).split() if f in ("sse4_2", "avx", "avx2", "fma", "avx512f", "avx512bw", "bmi2", "aes", "sha_ni")]
        host["cpu_flags"] = " ".join(interesting)

    try:
        rc, lscpu_out = run_cmd(["lscpu"], cwd="/tmp", timeout=10)
        if rc == 0:
            caches = []
            for lbl in ("L1d cache", "L2 cache", "L3 cache"):
                mm = re.search(rf"{lbl}:\s*(.+)", lscpu_out)
                if mm:
                    caches.append(f"{lbl.split()[0]} {mm.group(1).strip()}")
            if caches:
                host["cpu_cache"] = " / ".join(caches)
    except Exception:
        pass

    # Memory & Swap
    mem = {}
    try:
        for ln in open("/proc/meminfo", "r"):
            parts = ln.split(":")
            if len(parts) == 2:
                val = int(parts[1].strip().split()[0])
                mem[parts[0].strip()] = val
    except Exception:
        pass
    host["ram_total_gb"] = round(mem.get("MemTotal", 0) / (1024 * 1024), 2)
    host["ram_avail_gb"] = round(mem.get("MemAvailable", 0) / (1024 * 1024), 2)
    host["swap_total_gb"] = round(mem.get("SwapTotal", 0) / (1024 * 1024), 2)

    # GPU/TPU check
    if shutil.which("nvidia-smi"):
        rc, g_out = run_cmd(["nvidia-smi", "--query-gpu=name,memory.total", "--format=csv,noheader"], cwd="/tmp", timeout=5)
        if rc == 0 and g_out.strip():
            host["accelerator"] = g_out.strip().splitlines()[0]
    elif os.path.exists("/dev/accel0"):
        host["accelerator"] = "Google Cloud TPU"

    # Disk filesystem & quick 32 MiB seq R/W benchmark
    try:
        rc, df_out = run_cmd(["df", "-PT", "-B1", "/content"], cwd="/tmp", timeout=5)
        if rc == 0:
            lines = df_out.strip().splitlines()
            if len(lines) >= 2:
                cols = lines[1].split()
                host["disk_fs"] = cols[1]
                host["disk_total_gb"] = round(int(cols[2]) / (1024**3), 1)
                host["disk_free_gb"] = round(int(cols[4]) / (1024**3), 1)
    except Exception:
        pass

    bench_path = "/tmp/_pp_io_bench.bin"
    try:
        blob = os.urandom(1024 * 1024)
        t0 = time.perf_counter()
        with open(bench_path, "wb") as f:
            for _ in range(32):
                f.write(blob)
            f.flush()
            os.fsync(f.fileno())
        dt_w = max(1e-4, time.perf_counter() - t0)
        host["disk_write_mbs"] = round(32.0 / dt_w, 1)
        # O_DIRECT reads from the disk. A normal read would get the file that was just written back from memory.
        fd = os.open(bench_path, os.O_RDONLY | os.O_DIRECT)
        try:
            buf = mmap.mmap(-1, 1024 * 1024)
            t1 = time.perf_counter()
            while os.readv(fd, [buf]):
                pass
        finally:
            os.close(fd)
        dt_r = max(1e-4, time.perf_counter() - t1)
        host["disk_read_mbs"] = round(32.0 / dt_r, 1)
    except Exception:
        pass
    finally:
        try:
            os.remove(bench_path)
        except OSError:
            pass

    # OS & kernel
    host["kernel"] = f"{platform.system()} {platform.release()}"
    try:
        osr = open("/etc/os-release", "r").read()
        mm = re.search(r'PRETTY_NAME="([^"]+)"', osr)
        if mm:
            host["distro"] = mm.group(1)
    except Exception:
        host["distro"] = "Ubuntu Linux"

    # GCE public metadata (ONLY public suffix: machine-type and zone; NEVER project ID / instance ID / IP)
    mt = probe_gce_meta("instance/machine-type")
    if mt:
        host["machine_type"] = mt.rsplit("/", 1)[-1]
    else:
        host["machine_type"] = f"gce-colab-{host['cpu_cores']}vcpu-{int(round(host['ram_total_gb']))}gb"

    zn = probe_gce_meta("instance/zone")
    if zn:
        z_name = zn.rsplit("/", 1)[-1]
        host["gcp_zone"] = z_name
        host["gcp_region"] = z_name.rsplit("-", 1)[0] if "-" in z_name else z_name

    # Public ASN / Region / CF edge colo + egress RTT/Mbps (strictly NEVER recording IP address)
    try:
        t0 = time.perf_counter()
        with urllib.request.urlopen("https://physproof.thisness.us/physproof.bin", timeout=6) as r:
            body = r.read()
        dt = max(1e-4, time.perf_counter() - t0)
        host["egress_rtt_ms"] = round(dt * 1000.0, 1)
        host["egress_mbps"] = round((len(body) * 8.0) / (dt * 1_000_000.0), 1)
    except Exception:
        pass

    try:
        with urllib.request.urlopen("https://cloudflare.com/cdn-cgi/trace", timeout=5) as r:
            txt = r.read().decode("utf-8", errors="ignore")
        for ln in txt.splitlines():
            if ln.startswith("colo="):
                host["edge_colo"] = ln.split("=", 1)[1].strip()
            elif ln.startswith("loc="):
                host["country"] = ln.split("=", 1)[1].strip()
    except Exception:
        pass

    try:
        with urllib.request.urlopen("https://ipinfo.io/json", timeout=5) as r:
            info = json.loads(r.read().decode("utf-8", errors="ignore"))
        org = str(info.get("org") or "")
        if org:
            parts = org.split(" ", 1)
            host["asn"] = parts[0]
            host["as_org"] = parts[1] if len(parts) > 1 else org
        if not host.get("gcp_region") and info.get("region"):
            host["gcp_region"] = f"{info.get('city', '')}, {info.get('region', '')}".strip(", ")
        if not host.get("country") and info.get("country"):
            host["country"] = str(info["country"])
    except Exception:
        pass

    # Lean & Lake versions
    rc, lv = run_cmd(["lean", "--version"])
    if rc == 0:
        host["lean_version"] = lv.strip().splitlines()[0][:80]
    rc, lkv = run_cmd(["lake", "--version"])
    if rc == 0:
        host["lake_version"] = lkv.strip().splitlines()[0][:80]

    return host

# 500ms background system utilization sampler
stop_sampler = threading.Event()

def read_cpu_times():
    ln = open("/proc/stat", "r").readline().split()[1:]
    vals = [int(x) for x in ln]
    idle = vals[3] + (vals[4] if len(vals) > 4 else 0)
    return sum(vals), idle

def read_disk_sectors():
    r_sec = w_sec = 0
    try:
        for ln in open("/proc/diskstats", "r"):
            p = ln.split()
            if len(p) >= 14 and not re.match(r"^(loop|ram|dm-)", p[2]) and re.match(r"^(sd|vd|nvme|xvd)[a-z0-9]+$", p[2]):
                # only whole disks (sda, nvme0n1) to avoid double counting partitions
                if re.match(r"^(sd|vd|xvd)[a-z]$|^nvme\d+n\d+$", p[2]):
                    r_sec += int(p[5])
                    w_sec += int(p[9])
    except Exception:
        pass
    return r_sec, w_sec

def read_net_bytes():
    rx = tx = 0
    try:
        for ln in open("/proc/net/dev", "r").readlines()[2:]:
            if ":" not in ln:
                continue
            iface, rest = ln.split(":", 1)
            if iface.strip() == "lo":
                continue
            p = rest.split()
            rx += int(p[0])
            tx += int(p[8])
    except Exception:
        pass
    return rx, tx

def sampler_loop():
    prev_tot, prev_idle = read_cpu_times()
    prev_r, prev_w = read_disk_sectors()
    prev_rx, prev_tx = read_net_bytes()
    prev_t = time.perf_counter()
    while not stop_sampler.wait(0.5):
        now_t = time.perf_counter()
        dt = max(0.1, now_t - prev_t)
        tot, idle = read_cpu_times()
        r_s, w_s = read_disk_sectors()
        rx, tx = read_net_bytes()
        d_tot = max(1, tot - prev_tot)
        cpu_pct = round(100.0 * (1.0 - (idle - prev_idle) / d_tot), 1)
        disk_r = round(max(0, r_s - prev_r) * 512.0 / (dt * 1048576.0), 2)
        disk_w = round(max(0, w_s - prev_w) * 512.0 / (dt * 1048576.0), 2)
        net_rx = round(max(0, rx - prev_rx) / (dt * 1048576.0), 2)
        net_tx = round(max(0, tx - prev_tx) / (dt * 1048576.0), 2)
        mem = {}
        for ln in open("/proc/meminfo", "r"):
            parts = ln.split(":")
            if len(parts) == 2:
                mem[parts[0].strip()] = int(parts[1].strip().split()[0])
        ram_tot = round(mem.get("MemTotal", 0) / (1024 * 1024), 2)
        ram_used = round((mem.get("MemTotal", 0) - mem.get("MemAvailable", 0)) / (1024 * 1024), 2)
        load1 = round(float(open("/proc/loadavg", "r").read().split()[0]), 2)
        emit({
            "type": "sample",
            "sample": {
                "ts": int(time.time() * 1000),
                "cpu_pct": cpu_pct,
                "ram_used_gb": ram_used,
                "ram_total_gb": ram_tot,
                "disk_r_mbs": disk_r,
                "disk_w_mbs": disk_w,
                "net_rx_mbs": net_rx,
                "net_tx_mbs": net_tx,
                "load1": load1,
            },
        })
        prev_tot, prev_idle = tot, idle
        prev_r, prev_w = r_s, w_s
        prev_rx, prev_tx = rx, tx
        prev_t = now_t

def parse_profiler_ms(text):
    elab_ms = 0.0
    kernel_ms = 0.0
    hotspots = []
    in_cum = False
    for ln in text.splitlines():
        if "cumulative profiling times:" in ln:
            in_cum = True
            continue
        if in_cum:
            m = re.match(r"^\s+([A-Za-z][A-Za-z0-9 _./:()-]{1,48}?)\s+([\d.]+)(ms|s)\s*$", ln)
            if m:
                label = m.group(1).strip()
                val = float(m.group(2)) * (1000.0 if m.group(3) == "s" else 1.0)
                low = label.lower()
                if low == "elaboration":
                    elab_ms += val
                elif low in ("type checking", "typechecking", "kernel"):
                    kernel_ms += val
                hotspots.append({"item": label, "ms": round(val, 2)})
            elif ln.strip() and not ln[0].isspace():
                in_cum = False
    # Heartbeats if reported
    hb = 0
    for m in re.finditer(r"(\d+)\s+heartbeats?", text, re.I):
        hb += int(m.group(1))
    agg = {}
    for h in hotspots:
        agg[h["item"]] = agg.get(h["item"], 0.0) + h["ms"]
    top = sorted([{"item": k, "ms": round(v, 1)} for k, v in agg.items()], key=lambda x: x["ms"], reverse=True)[:12]
    return round(elab_ms, 1), round(kernel_ms, 1), hb, top

t_run0 = time.perf_counter()
head_sha = ""
rc_git, out_git = run_cmd(["git", "rev-parse", "HEAD"])
if rc_git == 0:
    head_sha = out_git.strip()

host = probe_host()
emit({"type": "host", "run_id": RUN_ID, "head_sha": head_sha, "host": host})

sampler_t = threading.Thread(target=sampler_loop, daemon=True)
sampler_t.start()

overall_rc = 0
all_hotspots = {}
summary = {
    "head_sha": head_sha,
    "cu_per_hr": CU_PER_HR,
    "modules_built": 0,
}

try:
    # Step 1: lake exe cache get
    emit({"type": "log", "module": "", "text": "$ lake exe cache get"})
    t_c0 = time.perf_counter()
    rc_c, out_c = run_cmd(["lake", "exe", "cache", "get"], timeout=180)
    dt_c = round(time.perf_counter() - t_c0, 2)
    for ln in out_c.splitlines():
        if ln.strip():
            emit({"type": "log", "module": "", "text": ln.strip()})
    summary["cache_status"] = "warm (all Mathlib .oleans cached)" if rc_c == 0 else f"exit {rc_c}"
    summary["cache_elapsed_s"] = dt_c
    m_files = re.search(r"(\d+)\s+files?", out_c)
    summary["cache_files"] = int(m_files.group(1)) if m_files else 0
    emit({"type": "summary", "summary": summary})

    # Step 2: Targeted profiled compile OR streaming multi-module `lake build` for umbrella targets (e.g. `PhysProof`)
    def is_umbrella_target(mod_name, rel_path):
        full = os.path.join(ROOT, rel_path)
        if not os.path.isfile(full):
            return True
        try:
            lines = [ln.strip() for ln in open(full, "r", encoding="utf-8", errors="ignore").read().splitlines() if ln.strip() and not ln.strip().startswith("--")]
            import_lines = sum(1 for ln in lines if ln.startswith("import "))
            return len(lines) >= 8 and import_lines >= int(len(lines) * 0.85)
        except Exception:
            return False

    built_re = re.compile(r"(?:\[\d+/\d+\]\s+)?Built\s+([A-Za-z0-9_.'-]+)(?:\s+\(([\d.]+)(ms|s)\))?")
    building_re = re.compile(r"(?:\[\d+/\d+\]\s+)?Building\s+([A-Za-z0-9_.'-]+)")

    for mod in TARGETS:
        rel_file = mod.replace(".", "/") + ".lean"
        if is_umbrella_target(mod, rel_file):
            emit({"type": "log", "module": mod, "text": f"$ lake build {mod}"})
            t_m0 = time.perf_counter()
            mod_starts = {}
            proc = subprocess.Popen(
                ["lake", "build", mod],
                cwd=ROOT,
                stdout=subprocess.PIPE,
                stderr=subprocess.STDOUT,
                text=True,
                bufsize=1,
            )
            assert proc.stdout is not None
            for raw_ln in proc.stdout:
                ln = raw_ln.rstrip()
                if not ln.strip():
                    continue
                emit({"type": "log", "module": mod, "text": ln})
                mb = building_re.search(ln)
                if mb:
                    mod_starts[mb.group(1)] = time.perf_counter()
                md = built_re.search(ln)
                if md:
                    m_name = md.group(1)
                    if md.group(2):
                        dur_ms = round(float(md.group(2)) * (1000.0 if md.group(3) == "s" else 1.0), 1)
                    elif m_name in mod_starts:
                        dur_ms = round((time.perf_counter() - mod_starts[m_name]) * 1000.0, 1)
                    else:
                        dur_ms = 0.0
                    summary["modules_built"] += 1
                    emit({
                        "type": "module",
                        "module_info": {
                            "ts": int(time.time() * 1000),
                            "module": m_name,
                            "phase": "lake-build",
                            "elapsed_ms": dur_ms,
                            "elab_ms": 0.0,
                            "kernel_ms": 0.0,
                            "heartbeats": 0,
                            "axioms": None,
                            "status": "ok",
                        },
                    })
            rc_m = proc.wait()
            if rc_m != 0:
                overall_rc = rc_m
            # If lake build was fully warm (0 newly built modules), still record a summary module row
            if summary["modules_built"] == 0:
                summary["modules_built"] += 1
                emit({
                    "type": "module",
                    "module_info": {
                        "ts": int(time.time() * 1000),
                        "module": mod,
                        "phase": "lake-build-warm",
                        "elapsed_ms": round((time.perf_counter() - t_m0) * 1000.0, 1),
                        "elab_ms": 0.0,
                        "kernel_ms": 0.0,
                        "heartbeats": 0,
                        "axioms": None,
                        "status": "ok" if rc_m == 0 else "failed",
                    },
                })
            continue

        emit({"type": "log", "module": mod, "text": f"$ lake env lean -Dprofiler=true -Dprofiler.threshold=10 {rel_file}"})
        t_m0 = time.perf_counter()
        rc_m, out_m = run_cmd(
            ["lake", "env", "lean", "-Dprofiler=true", "-Dprofiler.threshold=10", rel_file],
            timeout=300,
        )
        elapsed_ms = round((time.perf_counter() - t_m0) * 1000.0, 1)
        elab_ms, kernel_ms, hb, top = parse_profiler_ms(out_m)
        for item in top:
            all_hotspots[item["item"]] = round(all_hotspots.get(item["item"], 0.0) + item["ms"], 1)

        # Stream complete profiler output to forever live feed (zero truncation)
        prof_lines = [ln.rstrip() for ln in out_m.splitlines() if ln.strip()]
        for ln in prof_lines:
            emit({"type": "log", "module": mod, "text": ln})

        # Run #print axioms via temp snippet importing the module. None: the axioms were not checked.
        probe_decls = AXIOM_PROBES.get(mod, [])
        axioms_found = None
        if rc_m == 0 and probe_decls:
            probe_lines = [f"import {mod}"] + [f"#print axioms {d}" for d in probe_decls]
            probe_path = "/tmp/_pp_axiom_probe.lean"
            with open(probe_path, "w", encoding="utf-8") as f:
                f.write("\n".join(probe_lines) + "\n")
            rc_p, out_p = run_cmd(["lake", "env", "lean", probe_path], timeout=120)
            try:
                os.remove(probe_path)
            except OSError:
                pass
            ax_set = set()
            for m_ax in re.finditer(r"'([^']+)'\s+depends on axioms:\s*\[([^\]]+)\]", out_p, re.S):
                decl_n = m_ax.group(1).strip()
                ax_items = [a.strip() for a in m_ax.group(2).replace("\n", " ").split(",") if a.strip()]
                emit({"type": "log", "module": mod, "text": f"'{decl_n}' depends on axioms: [{', '.join(ax_items)}]"})
                ax_set.update(ax_items)
            for m_none in re.finditer(r"'([^']+)'\s+does not depend on any axioms", out_p):
                emit({"type": "log", "module": mod, "text": f"'{m_none.group(1)}' does not depend on any axioms (0 axioms!)"})
            if rc_p == 0:
                axioms_found = sorted(ax_set)
            else:
                emit({"type": "log", "module": mod, "text": f"Axiom check failed (exit {rc_p}): {out_p.strip()}"})

        if rc_m != 0:
            overall_rc = rc_m
        summary["modules_built"] += 1
        emit({
            "type": "module",
            "module_info": {
                "ts": int(time.time() * 1000),
                "module": mod,
                # The site takes an empty list of a "lean-profile" module as "no axioms".
                "phase": "lean-profile" if axioms_found is not None else "lean-profile-only",
                "elapsed_ms": elapsed_ms,
                "elab_ms": elab_ms,
                "kernel_ms": kernel_ms,
                "heartbeats": hb,
                "axioms": axioms_found,
                "status": "ok" if rc_m == 0 else "failed",
            },
        })
finally:
    stop_sampler.set()
    sampler_t.join(timeout=2.0)

elapsed_s = round(time.perf_counter() - t_run0, 2)
cu_used = round(CU_PER_HR * elapsed_s / 3600.0, 5)
usd_used = round(cu_used * USD_PER_CU, 5)
summary["elapsed_s"] = elapsed_s
summary["cu_consumed"] = cu_used
summary["usd_consumed"] = usd_used
summary["exit_code"] = overall_rc
summary["profiler_top"] = sorted(
    [{"item": k, "ms": v} for k, v in all_hotspots.items()],
    key=lambda x: x["ms"],
    reverse=True,
)[:10]

emit({"type": "done", "status": "completed" if overall_rc == 0 else "failed", "summary": summary})
sys.exit(overall_rc)
'''


# This script writes its messages itself, so they must not carry the name of an AI model.
SENDER = "Colab"


def module_text(mi: dict[str, Any]) -> str:
    """One sentence about a compiled module. It gives only what was measured or checked."""
    parts = [f"{label}={mi[key]:.0f}ms" for key, label in (("elab_ms", "elab"), ("kernel_ms", "kernel")) if mi.get(key)]
    if mi.get("heartbeats"):
        parts.append(f"heartbeats={mi['heartbeats']:,}")
    axioms = mi.get("axioms")
    parts.append("axioms not checked" if axioms is None else f"axioms of the checked theorems: {', '.join(axioms) or 'none'}")
    done = "Compiled" if mi.get("status", "ok") == "ok" else "Failed to compile"
    return f"{done} {mi.get('module', '')} in {mi.get('elapsed_ms', 0) / 1000:.2f}s ({', '.join(parts)})."


def main() -> int:
    parser = argparse.ArgumentParser(description="Run profiled Colab Lean 4 build & stream telemetry to physproof-live")
    parser.add_argument("--session", default="physproof")
    parser.add_argument("--slot", default="", help="Optional Tri-Ultra slot (u1|u2|u3|auto) via Bitflux isolated ADC")
    parser.add_argument("--endpoint", default=streamd.DEFAULT_ENDPOINT)
    parser.add_argument("--run-id", default=f"colab-{int(time.time())}")
    parser.add_argument(
        "--targets",
        nargs="+",
        default=[
            "PhysProof.Validation.TestablePrediction",
            "PhysProof.Validation.HeadlineScopeLedger",
        ],
    )
    parser.add_argument("--clear", action="store_true")
    parser.add_argument("--drain-existing", action="store_true", help="Drain already-running/completed remote /tmp/pp-profiled-build.log")
    parser.add_argument("--out-build-profile", help="Optional Engine 2B output path for merged build-profile.json (elab_ms, kernel_ms, heartbeats)")
    parser.add_argument("--no-stream", action="store_true", help="Skip pushing live batches to physproof.thisness.us (useful for offline Engine 2B capture)")
    args = parser.parse_args()

    # Load physproof-colab transport dynamically without hardcoding home paths
    colab_helper = Path.home() / ".local" / "bin" / "physproof-colab.py"
    if not colab_helper.is_file():
        raise SystemExit(f"Missing helper: {colab_helper}")
    import importlib.util

    spec = importlib.util.spec_from_file_location("physproof_colab", colab_helper)
    assert spec and spec.loader
    pcolab = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(pcolab)

    token = "" if args.no_stream else streamd.resolve_token(None)
    extra_redactions = streamd.load_extra_redactions(None)
    transport = pcolab.ColabTransport(mode="auto", slot=args.slot or None)
    collected_profiles: dict[str, dict[str, Any]] = {}

    axiom_probes = {
        "PhysProof.Validation.TestablePrediction": [
            "PhysProof.TestablePrediction.falsify",
        ],
        "PhysProof.Validation.HeadlineScopeLedger": [
            "PhysProof.yang_mills_existence_and_mass_gap",
            "PhysProof.stones_theorem_unconditional",
            "PhysProof.cpt_theorem_unconditional",
        ],
    }

    remote_code = (
        REMOTE_RUNNER_TEMPLATE.replace("__TARGETS_JSON__", json.dumps(args.targets))
        .replace("__AXIOM_PROBES_JSON__", json.dumps(axiom_probes))
        .replace("__RUN_ID_JSON__", json.dumps(args.run_id))
    )

    # Launch detached on Colab and poll incrementally every 1.2s, shipping scrubbed telemetry live!
    code_b64 = base64.b64encode(remote_code.encode("utf-8")).decode("ascii")
    log_path = "/tmp/pp-profiled-build.log"
    rc_path = "/tmp/pp-profiled-build.rc"
    pid_path = "/tmp/pp-profiled-build.pid"

    launch_py = f"""
import base64, os, subprocess
for p in ({log_path!r}, {rc_path!r}, {pid_path!r}):
    try: os.remove(p)
    except FileNotFoundError: pass
with open("/tmp/pp-profiled-build.py", "w", encoding="utf-8") as f:
    f.write(base64.b64decode({code_b64!r}).decode("utf-8"))
wrapper = "python3 -u /tmp/pp-profiled-build.py > {log_path} 2>&1; echo $? > {rc_path}"
proc = subprocess.Popen(["/bin/bash", "-c", wrapper], stdin=subprocess.DEVNULL, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, start_new_session=True)
with open({pid_path!r}, "w") as f: f.write(str(proc.pid))
print("LAUNCHED", proc.pid)
"""
    if not args.drain_existing:
        lp = transport.exec_py(args.session, launch_py, timeout=45)
        if lp.returncode != 0:
            print(lp.stdout, lp.stderr, file=sys.stderr)
            return lp.returncode or 1

    target_label = " + ".join(args.targets)
    if not args.no_stream:
        streamd.post_batch(
            args.endpoint,
            token,
            streamd.scrub_obj(
                {
                    "session_id": args.run_id,
                    "active": True,
                    "active_module": args.targets[0],
                    "model": SENDER,
                    "clear": args.clear,
                    "events": [
                        {
                            "kind": "status",
                            "model": SENDER,
                            "module": args.targets[0],
                            "text": f"Initiating profiled Google Colab High-RAM Lean 4 compile on {target_label} with 500ms system utilization sampling, -Dprofiler=true elaboration/kernel telemetry, and #print axioms for the theorems listed for a target.",
                        }
                    ],
                    "build": {
                        "run_id": args.run_id,
                        "status": "running",
                        "target": target_label,
                    },
                },
                extra_redactions,
            ),
        )

    offset = 0
    leftover = ""
    joiner = streamd.LeanMessageJoiner()
    raw_keys = streamd.KeyLines()
    final_rc = 1
    consecutive_err = 0
    t_deadline = time.monotonic() + 20 * 60

    while time.monotonic() < t_deadline:
        poll_py = f"""
import json, os
off = {offset}
chunk = ""
new_off = off
size = 0
# Look for the return code before reading: nothing is written to the log after it.
done = os.path.exists({rc_path!r})
if os.path.exists({log_path!r}):
    with open({log_path!r}, "rb") as f:
        f.seek(off)
        data = f.read(131072)
        new_off = f.tell()
        size = os.fstat(f.fileno()).st_size
    chunk = data.decode("utf-8", errors="replace")
rc = int(open({rc_path!r}).read().strip()) if done else None
print("POLL_JSON:" + json.dumps({{"off": new_off, "chunk": chunk, "more": new_off < size, "done": done, "rc": rc}}))
"""
        try:
            pp = transport.exec_py(args.session, poll_py, timeout=30)
        except subprocess.TimeoutExpired:
            consecutive_err += 1
            print(f"[poll] colab exec timed out ({consecutive_err}/6); retrying...", file=sys.stderr, flush=True)
            if consecutive_err >= 6:
                return 124
            time.sleep(2.0)
            continue
        if pp.returncode != 0:
            consecutive_err += 1
            if consecutive_err >= 6:
                return pp.returncode or 1
            time.sleep(1.5)
            continue
        consecutive_err = 0

        payload = None
        for ln in pp.stdout.splitlines():
            if ln.startswith("POLL_JSON:"):
                payload = json.loads(ln[len("POLL_JSON:") :])
                break
        if payload is None:
            time.sleep(1.2)
            continue

        if payload["chunk"]:
            offset = payload["off"]
            text_block = leftover + payload["chunk"]
            lines = text_block.splitlines(keepends=True)
            if lines and not lines[-1].endswith(("\n", "\r")):
                leftover = lines.pop()
            else:
                leftover = ""

            events: list[dict[str, Any]] = []
            samples: list[dict[str, Any]] = []
            modules: list[dict[str, Any]] = []
            host_update: dict[str, Any] | None = None
            summary_update: dict[str, Any] | None = None
            build_status: str | None = None
            active_mod = ""

            lean_lines = 0

            def add_lean(messages: list[str], target: str = "") -> None:
                for text in messages:
                    events.append({"kind": "lean", "module": streamd.module_of_line(text) or target, "text": text})
                    print(f"[lean] {text}", flush=True)

            for raw_ln in lines:
                ln = raw_ln.rstrip("\r\n")
                if ln.startswith("TELEM_JSON:"):
                    try:
                        obj = json.loads(ln[len("TELEM_JSON:") :])
                    except json.JSONDecodeError:
                        continue
                    typ = obj.get("type")
                    if typ in ("summary", "module", "done"):
                        add_lean(joiner.flush(), active_mod)
                    if typ == "host":
                        host_update = obj.get("host")
                        if isinstance(host_update, dict) and getattr(transport, "compute_pool", ""):
                            host_update.setdefault("compute_pool", transport.compute_pool)
                        h = host_update or {}
                        events.append(
                            {
                                "kind": "status",
                                "text": (
                                    f"Colab Rig Ready: {h.get('machine_type','?')} · "
                                    f"{h.get('cpu_cores','?')}vCPU {h.get('cpu_model','')} · "
                                    f"{h.get('ram_total_gb','?')}GB RAM · "
                                    f"{h.get('gcp_zone') or h.get('gcp_region') or 'GCP'} · "
                                    f"{h.get('asn','')} {h.get('as_org','')} · "
                                    f"Disk R/W {h.get('disk_read_mbs','?')}/{h.get('disk_write_mbs','?')} MB/s"
                                ),
                            }
                        )
                        print(f"[host] {events[-1]['text']}", flush=True)
                    elif typ == "sample":
                        if obj.get("sample"):
                            samples.append(obj["sample"])
                    elif typ == "log":
                        txt = str(obj.get("text") or "")
                        mod = str(obj.get("module") or "")
                        if mod:
                            active_mod = mod
                        if txt:
                            lean_lines += 1
                            add_lean(joiner.add(txt), mod)
                    elif typ == "summary":
                        summary_update = obj.get("summary")
                    elif typ == "module":
                        mi = obj.get("module_info")
                        if mi:
                            modules.append(mi)
                            mod_key = str(mi.get("module") or "")
                            if mod_key:
                                collected_profiles[mod_key] = {
                                    "elab_ms": int(round(float(mi.get("elab_ms") or 0))),
                                    "kernel_ms": int(round(float(mi.get("kernel_ms") or 0))),
                                    "elapsed_ms": int(round(float(mi.get("elapsed_ms") or 0))),
                                    "heartbeats": int(mi.get("heartbeats") or 0),
                                }
                            active_mod = mi.get("module", active_mod)
                            events.append(
                                {
                                    "kind": "status",
                                    "model": SENDER,
                                    "module": active_mod,
                                    "text": module_text(mi),
                                }
                            )
                            print(f"[module] {events[-1]['text']}", flush=True)
                    elif typ == "done":
                        build_status = obj.get("status", "completed")
                        summary_update = obj.get("summary")
                        sm = summary_update or {}
                        events.append(
                            {
                                "kind": "status",
                                "text": (
                                    f"Colab build {build_status} in {sm.get('elapsed_s',0):.2f}s · "
                                    f"{sm.get('cu_consumed',0):.5f} CU (${sm.get('usd_consumed',0):.5f}) · "
                                    f"exit={sm.get('exit_code',0)}"
                                ),
                            }
                        )
                        print(f"[done] {events[-1]['text']}", flush=True)
                elif ln.strip():
                    print(f"[raw] {ln}", flush=True)
                    without_key = raw_keys.clean(ln)
                    if without_key:
                        events.append({"kind": "lean", "text": without_key})

            # A message can be cut in two by the end of a chunk. Without a new line in the next one, it was complete.
            if not lean_lines:
                add_lean(joiner.flush(), active_mod)

            if events or samples or modules or host_update or summary_update or build_status:
                build_part: dict[str, Any] = {"run_id": args.run_id, "target": target_label}
                if build_status:
                    build_part["status"] = build_status
                if host_update:
                    build_part["host"] = host_update
                if summary_update:
                    build_part["summary"] = summary_update
                if samples:
                    build_part["samples"] = samples
                if modules:
                    build_part["modules"] = modules
                batch = {
                    "session_id": args.run_id,
                    "active": build_status is None,
                    "active_module": active_mod,
                    "model": SENDER,
                    "events": events,
                    "build": build_part,
                }
                if not args.no_stream:
                    streamd.post_batch(args.endpoint, token, streamd.scrub_obj(batch, extra_redactions))

        if payload["more"]:
            continue
        if payload["done"]:
            final_rc = int(payload["rc"] or 0)
            break
        time.sleep(1.2)

    if args.out_build_profile:
        bp_path = Path(args.out_build_profile).resolve()
        merged_mods: dict[str, Any] = {}
        if bp_path.is_file():
            try:
                prev_bp = json.loads(bp_path.read_text(encoding="utf-8"))
                if isinstance(prev_bp.get("modules"), dict):
                    merged_mods.update(prev_bp["modules"])
            except Exception:
                pass
        merged_mods.update(collected_profiles)
        bp_doc = {
            "schema": "ppl-build-profile-v1",
            "run_id": args.run_id,
            "generated_at_utc": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
            "module_count": len(merged_mods),
            "modules": {k: merged_mods[k] for k in sorted(merged_mods.keys())},
        }
        bp_path.parent.mkdir(parents=True, exist_ok=True)
        bp_path.write_text(json.dumps(bp_doc, separators=(",", ":"), ensure_ascii=False) + "\n", encoding="utf-8", newline="\n")
        print(f"[build-profile] Wrote {bp_path} ({len(merged_mods)} modules)", flush=True)

    return final_rc


if __name__ == "__main__":
    raise SystemExit(main())
