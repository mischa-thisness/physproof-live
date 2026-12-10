#!/usr/bin/env python3
"""physproof-streamd — Local Zero-PII Antigravity Thought Trace & Lean Build Shipper.

Streams strictly sanitized model thinking traces (from an explicitly selected
Antigravity transcript_full.jsonl) and/or live `lake build` / `bv_decide` command
output to https://physproof.thisness.us/ (`POST /` with `X-PhysProof-Op: ingest` -> `LiveTraceRoom` DO).

Security / Privacy Invariants:
- Strict ALLOWLIST on transcript JSONL: ONLY `PLANNER_RESPONSE` records
  (`thinking`, sanitized `tool_calls` names, `model`) are shipped.
  `SYSTEM_MESSAGE` and `USER_INPUT` records are NEVER read or transmitted.
- Deterministic zero-PII / zero-secret scrubber strips OS user home paths,
  emails, private/Tailscale IPs, tokens/keys, and any optional local blocklist
  lines from ~/.config/physproof-live/redact.txt BEFORE leaving the machine.
"""
from __future__ import annotations

import argparse
import json
import os
import re
import subprocess
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path
from typing import Any

DEFAULT_ENDPOINT = "https://physproof.thisness.us/"

SCRUB_RULES: list[tuple[re.Pattern[str], str]] = [
    (re.compile(r"[A-Za-z]:\\Users\\[^\\\s\"'`]+", re.IGNORECASE), "<home>"),
    (re.compile(r"/Users/[A-Za-z0-9._-]+"), "<home>"),
    (re.compile(r"/home/[A-Za-z0-9._-]+"), "<home>"),
    (re.compile(r"\b(?:ghp_|gho_|github_pat_|cfut_|op_service_account_|crsr_|whsec_|sk-|ya29\.)[A-Za-z0-9_.-]{10,}"), "[REDACTED_TOKEN]"),
    (re.compile(r"Bearer\s+[A-Za-z0-9._~+/=-]{16,}", re.IGNORECASE), "Bearer [REDACTED]"),
    (re.compile(r"\b[A-Za-z0-9._%+-]+@(?!users\.noreply\.github\.com)[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b"), "[REDACTED_EMAIL]"),
    (re.compile(r"\b(?:100\.(?:6[4-9]|[7-9]\d|1[01]\d|12[0-7])\.\d{1,3}\.\d{1,3}|192\.168\.\d{1,3}\.\d{1,3}|172\.(?:1[6-9]|2\d|3[01])\.\d{1,3}\.\d{1,3}|10\.\d{1,3}\.\d{1,3}\.\d{1,3})\b"), "[REDACTED_IP]"),
    (re.compile(r"-----BEGIN [A-Z ]*PRIVATE KEY-----[\s\S]*?-----END [A-Z ]*PRIVATE KEY-----"), "[REDACTED_KEY]"),
]

LEAN_MODULE_RE = re.compile(r"\b(PhysProof(?:\.[A-Za-z0-9_]+)+)\b")
LEAN_PATH_RE = re.compile(r"PhysProof[/\\]([A-Za-z0-9_/\\]+)\.lean")
LEAN_OS_MODULE_RE = re.compile(r"\b((?:PhysProofISA|PhysProofOS|PhysProofSoC|PhysProofSystem|LeanOS)(?:\.[A-Za-z0-9_]+)+)\b")
LEAN_OS_PATH_RE = re.compile(r"(PhysProofISA|PhysProofOS|PhysProofSoC|PhysProofSystem|LeanOS)[/\\]([A-Za-z0-9_/\\]+)\.lean")
LEAN_OS_RUST_RE = re.compile(r"\b(firmware[/\\]src[/\\][A-Za-z0-9_./-]+\.rs)\b")


def load_extra_redactions(redact_file: Path | None) -> list[str]:
    terms: list[str] = []
    candidates = [redact_file] if redact_file else [Path.home() / ".config" / "physproof-live" / "redact.txt"]
    for p in candidates:
        if p and p.is_file():
            for line in p.read_text(encoding="utf-8", errors="ignore").splitlines():
                t = line.strip()
                if t and not t.startswith("#"):
                    terms.append(t)
    return terms


def scrub_text(text: str, extra_terms: list[str] | None = None) -> str:
    out = text
    for rx, repl in SCRUB_RULES:
        out = rx.sub(repl, out)
    if extra_terms:
        for term in extra_terms:
            out = re.sub(re.escape(term), "[REDACTED]", out, flags=re.IGNORECASE)
    return out


def scrub_obj(obj: Any, extra_terms: list[str] | None = None) -> Any:
    if isinstance(obj, str):
        return scrub_text(obj, extra_terms)
    if isinstance(obj, list):
        return [scrub_obj(x, extra_terms) for x in obj]
    if isinstance(obj, dict):
        return {k: scrub_obj(v, extra_terms) for k, v in obj.items()}
    return obj


def detect_module(text: str) -> str:
    m = LEAN_MODULE_RE.search(text)
    if m:
        return m.group(1)
    m2 = LEAN_PATH_RE.search(text)
    if m2:
        return "PhysProof." + m2.group(1).replace("\\", ".").replace("/", ".")
    m3 = LEAN_OS_MODULE_RE.search(text)
    if m3:
        return m3.group(1)
    m4 = LEAN_OS_PATH_RE.search(text)
    if m4:
        return m4.group(1) + "." + m4.group(2).replace("\\", ".").replace("/", ".")
    m5 = LEAN_OS_RUST_RE.search(text)
    if m5:
        return m5.group(1).replace("\\", "/")
    return ""


def build_room_endpoint(endpoint: str, room: str) -> str:
    safe_room = re.sub(r"[^a-zA-Z0-9_-]", "", (room or "main"))[:32] or "main"
    parsed = urllib.parse.urlsplit(endpoint)
    q = urllib.parse.parse_qsl(parsed.query, keep_blank_values=True)
    q = [(k, v) for k, v in q if k != "room"]
    if safe_room != "main":
        q.append(("room", safe_room))
    return urllib.parse.urlunsplit((parsed.scheme, parsed.netloc, parsed.path or "/", urllib.parse.urlencode(q), parsed.fragment))


def resolve_token(cli_token: str | None) -> str:
    if cli_token:
        return cli_token.strip()
    env_tok = os.environ.get("PHYSPROOF_LIVE_TOKEN") or os.environ.get("LIVE_INGEST_TOKEN")
    if env_tok:
        return env_tok.strip()
    tok_file = Path.home() / ".config" / "physproof-live" / "ingest_token"
    if tok_file.is_file():
        try:
            raw = tok_file.read_text(encoding="utf-8", errors="ignore").strip()
            if raw:
                return raw
        except OSError:
            pass
    # Optional shared TTL 1Password cache (~/.config/op/op_cache.py) to avoid quota burn
    cache_mod_path = Path.home() / ".config" / "op" / "op_cache.py"
    if cache_mod_path.is_file():
        try:
            import importlib.util

            spec = importlib.util.spec_from_file_location("_op_cache", str(cache_mod_path))
            if spec and spec.loader:
                mod = importlib.util.module_from_spec(spec)
                spec.loader.exec_module(mod)
                val = mod.get_field("tjhrnlioyoyucbjfqzt3b4pbne", "LIVE_INGEST_TOKEN", ttl=86400)
                if isinstance(val, str) and val.strip():
                    return val.strip()
        except Exception:
            pass
    # Optional headless 1Password Bot fallback (zero Desktop prompts)
    try:
        kwargs: dict[str, Any] = {}
        if os.name == "nt" and hasattr(subprocess, "CREATE_NO_WINDOW"):
            kwargs["creationflags"] = subprocess.CREATE_NO_WINDOW
        cmd = [
            "op",
            "item",
            "get",
            "tjhrnlioyoyucbjfqzt3b4pbne",
            "--vault",
            "Bot",
            "--fields",
            "LIVE_INGEST_TOKEN",
            "--reveal",
        ]
        proc = subprocess.run(
            cmd,
            stdin=subprocess.DEVNULL,
            capture_output=True,
            text=True,
            encoding="utf-8",
            errors="replace",
            timeout=10,
            **kwargs,
        )
        if proc.returncode == 0 and proc.stdout.strip():
            return proc.stdout.strip()
        if proc.stderr.strip():
            raise SystemExit(f"Missing ingest token (op failed {proc.returncode}: {scrub_text(proc.stderr.strip().splitlines()[0][:180])})")
    except SystemExit:
        raise
    except Exception:
        pass
    raise SystemExit("Missing ingest token: set PHYSPROOF_LIVE_TOKEN or pass --token")


def _post_single_batch(endpoint: str, token: str, payload: dict[str, Any]) -> dict[str, Any]:
    data = json.dumps(payload, ensure_ascii=False).encode("utf-8")
    req = urllib.request.Request(
        endpoint,
        data=data,
        method="POST",
        headers={
            "Authorization": f"Bearer {token}",
            "Content-Type": "application/json; charset=utf-8",
            "X-PhysProof-Op": "ingest",
            "User-Agent": "physproof-streamd/0.5",
        },
    )
    with urllib.request.urlopen(req, timeout=15) as resp:
        return json.loads(resp.read().decode("utf-8"))


MAX_BATCH_BYTES = 200 * 1024  # Safely under Worker MAX_INGEST_BYTES = 256 KiB
MAX_BATCH_ROWS = 90           # Safely under Worker MAX_INGEST_ROWS = 100


def _batch_row_count(p: dict[str, Any]) -> int:
    evs = p.get("events")
    bld = p.get("build") if isinstance(p.get("build"), dict) else {}
    smps = bld.get("samples") if isinstance(bld, dict) else None
    mods = bld.get("modules") if isinstance(bld, dict) else None
    return (
        (len(evs) if isinstance(evs, list) else 0)
        + (len(smps) if isinstance(smps, list) else 0)
        + (len(mods) if isinstance(mods, list) else 0)
    )


def split_ingest_batches(
    payload: dict[str, Any],
    max_bytes: int = MAX_BATCH_BYTES,
    max_rows: int = MAX_BATCH_ROWS,
) -> list[dict[str, Any]]:
    """Split an ingest payload into sequential batches obeying Worker <=256 KiB and <=100-row caps without truncation."""
    encoded = json.dumps(payload, ensure_ascii=False).encode("utf-8")
    if len(encoded) <= max_bytes and _batch_row_count(payload) <= max_rows:
        return [payload]

    base_meta = {k: v for k, v in payload.items() if k not in ("events", "build")}
    events = list(payload.get("events") or []) if isinstance(payload.get("events"), list) else []
    raw_build = payload.get("build") if isinstance(payload.get("build"), dict) else None

    batches: list[dict[str, Any]] = []
    first_chunk = True

    def make_sub() -> dict[str, Any]:
        nonlocal first_chunk
        sub = dict(base_meta)
        if not first_chunk:
            sub.pop("clear", None)
        first_chunk = False
        return sub

    # 1. Partition trace events respecting both byte and row ceilings
    ev_chunk: list[dict[str, Any]] = []
    ev_bytes = 0
    for ev in events:
        ev_sz = len(json.dumps(ev, ensure_ascii=False).encode("utf-8"))
        if ev_chunk and (len(ev_chunk) >= max_rows or ev_bytes + ev_sz > max_bytes):
            sub = make_sub()
            sub["events"] = ev_chunk
            batches.append(sub)
            ev_chunk = []
            ev_bytes = 0
        ev_chunk.append(ev)
        ev_bytes += ev_sz

    if not raw_build:
        if ev_chunk or not batches:
            sub = make_sub()
            if ev_chunk:
                sub["events"] = ev_chunk
            batches.append(sub)
        return batches

    if ev_chunk:
        sub = make_sub()
        sub["events"] = ev_chunk
        batches.append(sub)

    # 2. Partition build samples + modules while deferring terminal status ('completed'/'failed') to the final batch
    samples = list(raw_build.get("samples") or []) if isinstance(raw_build.get("samples"), list) else []
    modules = list(raw_build.get("modules") or []) if isinstance(raw_build.get("modules"), list) else []
    final_status = raw_build.get("status")
    build_base = {k: v for k, v in raw_build.items() if k not in ("samples", "modules", "status", "summary", "host")}
    total_build_items = len(samples) + len(modules)

    if total_build_items == 0:
        sub = make_sub()
        sub["build"] = dict(raw_build)
        batches.append(sub)
        return batches

    s_idx = 0
    m_idx = 0
    first_build = True
    while s_idx < len(samples) or m_idx < len(modules):
        b_part = dict(build_base)
        if first_build and "host" in raw_build:
            b_part["host"] = raw_build["host"]
        first_build = False

        take_s: list[Any] = []
        take_m: list[Any] = []
        part_bytes = len(json.dumps(b_part, ensure_ascii=False).encode("utf-8")) + 256
        while s_idx < len(samples) and len(take_s) < max_rows:
            item_sz = len(json.dumps(samples[s_idx], ensure_ascii=False).encode("utf-8"))
            if take_s and part_bytes + item_sz > max_bytes:
                break
            take_s.append(samples[s_idx])
            part_bytes += item_sz
            s_idx += 1
        while m_idx < len(modules) and (len(take_s) + len(take_m)) < max_rows:
            item_sz = len(json.dumps(modules[m_idx], ensure_ascii=False).encode("utf-8"))
            if (take_s or take_m) and part_bytes + item_sz > max_bytes:
                break
            take_m.append(modules[m_idx])
            part_bytes += item_sz
            m_idx += 1

        is_last = s_idx >= len(samples) and m_idx >= len(modules)
        if take_s:
            b_part["samples"] = take_s
        if take_m:
            b_part["modules"] = take_m
        if is_last:
            if final_status is not None:
                b_part["status"] = final_status
            if "summary" in raw_build:
                b_part["summary"] = raw_build["summary"]
        else:
            b_part["status"] = "running"

        sub = make_sub()
        sub["build"] = b_part
        batches.append(sub)

    return batches


def post_batch(endpoint: str, token: str, payload: dict[str, Any]) -> dict[str, Any]:
    """Send an ingest batch without truncation, splitting oversized payloads across sequential POSTs."""
    last_res: dict[str, Any] = {"ok": True}
    for sub in split_ingest_batches(payload):
        last_res = _post_single_batch(endpoint, token, sub)
    return last_res


def parse_transcript_line(raw_line: str, extra_terms: list[str]) -> list[dict[str, Any]]:
    """Strict allowlist parser: ONLY PLANNER_RESPONSE records pass."""
    try:
        obj = json.loads(raw_line)
    except json.JSONDecodeError:
        return []
    if obj.get("type") != "PLANNER_RESPONSE":
        return []

    model = scrub_text(str(obj.get("model") or "Antigravity"), extra_terms)[:48]
    events: list[dict[str, Any]] = []

    thinking = obj.get("thinking")
    if isinstance(thinking, str) and thinking.strip():
        clean = scrub_text(thinking.strip(), extra_terms)
        events.append(
            {
                "kind": "thinking",
                "model": model,
                "module": detect_module(clean),
                "text": clean,
                "ts": int(time.time() * 1000),
            }
        )

    tool_calls = obj.get("tool_calls")
    if isinstance(tool_calls, list) and tool_calls:
        names = [str(tc.get("name") or tc.get("tool") or "tool") for tc in tool_calls if isinstance(tc, dict)]
        if names:
            summary = f"invoked: {', '.join(names)}"
            events.append(
                {
                    "kind": "tool",
                    "model": model,
                    "text": scrub_text(summary, extra_terms),
                    "ts": int(time.time() * 1000),
                }
            )
    return events


def stream_command(cmd: str, endpoint: str, token: str, session_id: str, extra_terms: list[str]) -> int:
    proc = subprocess.Popen(
        cmd,
        shell=True,
        stdout=subprocess.PIPE,
        stderr=subprocess.STDOUT,
        text=True,
        encoding="utf-8",
        errors="replace",
        bufsize=1,
    )
    assert proc.stdout is not None
    buf: list[dict[str, Any]] = []
    last_flush = time.monotonic()

    post_batch(
        endpoint,
        token,
        {
            "session_id": session_id,
            "active": True,
            "events": [{"kind": "status", "text": f"$ {scrub_text(cmd, extra_terms)}"}],
        },
    )

    for line in proc.stdout:
        sys.stdout.write(line)
        clean = scrub_text(line.rstrip("\r\n"), extra_terms)
        if clean:
            buf.append(
                {
                    "kind": "lean",
                    "module": detect_module(clean),
                    "text": clean,
                    "ts": int(time.time() * 1000),
                }
            )
        now = time.monotonic()
        if buf and (len(buf) >= 12 or now - last_flush >= 0.08):
            mod = next((e["module"] for e in reversed(buf) if e.get("module")), "")
            post_batch(endpoint, token, {"session_id": session_id, "active": True, "active_module": mod, "events": buf})
            buf.clear()
            last_flush = now

    rc = proc.wait()
    buf.append({"kind": "status", "text": f"command exited with code {rc}"})
    post_batch(endpoint, token, {"session_id": session_id, "active": False, "events": buf})
    return rc


def tail_transcript(
    path: Path, endpoint: str, token: str, session_id: str, extra_terms: list[str], from_end: bool
) -> None:
    print(f"Tailing {path.name} -> {endpoint} (strict PLANNER_RESPONSE allowlist + zero-PII scrubber)")
    with path.open("r", encoding="utf-8", errors="replace") as f:
        if from_end:
            f.seek(0, os.SEEK_END)
        buf: list[dict[str, Any]] = []
        last_flush = time.monotonic()
        while True:
            line = f.readline()
            if line:
                buf.extend(parse_transcript_line(line, extra_terms))
            now = time.monotonic()
            if buf and (len(buf) >= 8 or now - last_flush >= 0.15):
                mod = next((e["module"] for e in reversed(buf) if e.get("module")), "")
                mdl = next((e["model"] for e in reversed(buf) if e.get("model")), "")
                post_batch(
                    endpoint,
                    token,
                    {
                        "session_id": session_id,
                        "active": True,
                        "active_module": mod,
                        "model": mdl,
                        "events": buf,
                    },
                )
                buf.clear()
                last_flush = now
            elif not line:
                time.sleep(0.05)


def main() -> int:
    parser = argparse.ArgumentParser(description="Zero-PII live Antigravity thought-trace & Lean build shipper")
    parser.add_argument("--endpoint", default=DEFAULT_ENDPOINT)
    parser.add_argument("--room", default="main", help="Target LiveTraceRoom ('main' for PhysProof Lean source, 'lean-os' for Lean OS)")
    parser.add_argument("--token", help="Ingest Bearer token (defaults to PHYSPROOF_LIVE_TOKEN or 1Password Bot)")
    parser.add_argument("--session", default="", help="Session ID (defaults to physproof-main or lean-os-live)")
    parser.add_argument("--redact-file", type=Path, help="Optional newline-delimited extra redaction terms")
    parser.add_argument("--transcript", type=Path, help="Path to Antigravity transcript_full.jsonl to tail")
    parser.add_argument("--from-start", action="store_true", help="Replay existing transcript entries from start")
    parser.add_argument("--cmd", help="Run a Lean/shell command and stream stdout/stderr live")
    parser.add_argument("--emit", help="Emit a single sanitized status/thinking event and exit")
    parser.add_argument("--kind", default="thinking", choices=["thinking", "tool", "lean", "status"])
    parser.add_argument("--module", default="")
    parser.add_argument("--model", default="Gemini")
    parser.add_argument("--active", action="store_true", help="Mark session active on --emit")
    parser.add_argument("--clear", action="store_true", help="Emit a non-destructive session marker (forever log is never cleared)")
    parser.add_argument("--build-json", type=Path, help="Send a scrubbed structured build telemetry payload JSON file")
    args = parser.parse_args()

    extra = load_extra_redactions(args.redact_file)
    token = resolve_token(args.token)
    endpoint = build_room_endpoint(args.endpoint, args.room)
    session_id = args.session or ("lean-os-live" if args.room == "lean-os" else "physproof-main")

    if args.build_json:
        raw = json.loads(args.build_json.read_text(encoding="utf-8"))
        clean_payload = scrub_obj(raw, extra)
        clean_payload.setdefault("session_id", session_id)
        res = post_batch(endpoint, token, clean_payload)
        print(json.dumps(res))
        return 0

    if args.emit is not None:
        clean = scrub_text(args.emit, extra)
        res = post_batch(
            endpoint,
            token,
            {
                "session_id": session_id,
                "active": args.active,
                "active_module": args.module or detect_module(clean),
                "model": args.model,
                "clear": args.clear,
                "events": [{"kind": args.kind, "module": args.module or detect_module(clean), "model": args.model, "text": clean}],
            },
        )
        print(json.dumps(res))
        return 0

    if args.cmd:
        return stream_command(args.cmd, endpoint, token, session_id, extra)

    if args.transcript:
        tail_transcript(args.transcript, endpoint, token, session_id, extra, from_end=not args.from_start)
        return 0

    parser.print_help()
    return 1


if __name__ == "__main__":
    raise SystemExit(main())
