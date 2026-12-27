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
import http.client
import json
import os
import queue
import re
import subprocess
import sys
import threading
import time
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path
from typing import Any

DEFAULT_ENDPOINT = "https://physproof.thisness.us/"

# src/scrub.ts holds the same rules for the server. tests/scrub.test.mjs checks that both clean the same text.
_KEY_GAP = r"(?:\s|\\+[nrt])+"
_KEY_BODY = rf"(?:{_KEY_GAP}(?:Proc-Type|DEK-Info|Comment|Version): ?[^\\\r\n]*|{_KEY_GAP}[A-Za-z0-9+/=]{{16,}})*(?:{_KEY_GAP}[A-Za-z0-9+/]*=)?"
KEY_BEGIN = r"-----BEGIN [A-Z0-9 ]*PRIVATE KEY(?: BLOCK)?-----"
KEY_END = r"-----END [A-Z0-9 ]*PRIVATE KEY(?: BLOCK)?-----"

SCRUB_RULES: list[tuple[re.Pattern[str], str]] = [
    # A whole key, then one whose end is missing, then one whose start is missing.
    (re.compile(rf"{KEY_BEGIN}(?:(?!-----BEGIN )[\s\S])*?{KEY_END}"), "[REDACTED_KEY]"),
    (re.compile(rf"{KEY_BEGIN}{_KEY_BODY}"), "[REDACTED_KEY]"),
    (re.compile(rf"(?<![A-Za-z0-9+/=\\])(?:[A-Za-z0-9+/=]{{16,}}{_KEY_GAP}){{0,200}}(?:[A-Za-z0-9+/=]+{_KEY_GAP})?{KEY_END}"), "[REDACTED_KEY]"),
    (re.compile(r"\bAGE-SECRET-KEY-1[A-Z0-9]{20,}"), "[REDACTED_KEY]"),
    (re.compile(r"[A-Za-z]:(?:\\+|/)Users(?:\\+|/)(?:[^\\/\s\"'`<>|]+(?: [^\\/\s\"'`<>|]+){1,2}(?=[\\/])|[^\\/\s\"'`<>|]+)", re.IGNORECASE), "<home>"),
    (re.compile(r"/Users/[A-Za-z0-9._-]+"), "<home>"),
    (re.compile(r"/home/[A-Za-z0-9._-]+"), "<home>"),
    (re.compile(r"\b([a-z][a-z0-9+.-]{1,20}://)[^\s/:@\"'<>]*:[^\s/@\"'<>]+@", re.IGNORECASE), r"\1[REDACTED]@"),
    # The older sender of Gemini's thoughts looks for email addresses first and takes the end of such a password for one.
    (re.compile(r"\b([a-z][a-z0-9+.-]{1,20}://)[^\s/:@\"'<>]*:[^\s/@\"'<>]*\[REDACTED_EMAIL\]", re.IGNORECASE), r"\1[REDACTED]"),
    (re.compile(r"\b(?:gh[pousr]_|github_pat_|glpat-|cf(?:ut|at|k|oat)_|op_service_account_|ops_eyJ|crsr_|whsec_|sk-|[sr]k_(?:live|test)_|xai-|hf_|npm_|pypi-|dop_v1_|tskey-|xox[a-z]-|xapp-|ya29\.|GOCSPX-)[A-Za-z0-9_.-]{10,}"), "[REDACTED_TOKEN]"),
    (re.compile(r"\b(?:AKIA|ASIA|ABIA|ACCA)[A-Z0-9]{16}\b"), "[REDACTED_TOKEN]"),
    (re.compile(r"\bAIza[A-Za-z0-9_-]{30,}"), "[REDACTED_TOKEN]"),
    (re.compile(r"\b1//0[A-Za-z0-9_-]{20,}"), "[REDACTED_TOKEN]"),
    (re.compile(r"\bSG\.[A-Za-z0-9_-]{16,}\.[A-Za-z0-9_-]{16,}"), "[REDACTED_TOKEN]"),
    (re.compile(r"\beyJ[A-Za-z0-9_-]{10,}\.eyJ[A-Za-z0-9_-]{10,}(?:\.[A-Za-z0-9_-]*)?"), "[REDACTED_TOKEN]"),
    (re.compile(r"\bhooks\.slack\.com/(?:services|workflows)/[A-Za-z0-9/_-]+"), "[REDACTED_TOKEN]"),
    (re.compile(r"Bearer\s+[A-Za-z0-9._~+/=-]{16,}", re.IGNORECASE), "Bearer [REDACTED]"),
    (re.compile(r"\b(authorization\\*[\"']?\s*[:=]\s*\\*[\"']?(?:basic|token))\s+[A-Za-z0-9+/=._-]{8,}", re.IGNORECASE), r"\1 [REDACTED]"),
    # A name such as DB_PASSWORD or api-key with its value, also in a web address and in JSON.
    (re.compile(r"((?:password|passwd|secret|(?:api|access|private|secret|signing)[_-]?key|(?:auth|access|ingest|refresh|api|session|bot)[_-]?token|_token|[?&](?:token|key|sig|signature)|[?&]x-(?:amz|goog)-signature)\\*[\"']?\s*[=:]\s*\\*[\"']?)(?!\[REDACTED)[A-Za-z0-9+/_.=~%-]{12,}", re.IGNORECASE), r"\1[REDACTED]"),
    (re.compile(r"\b[A-Za-z0-9._%+-]{1,64}@(?!users\.noreply\.github\.com)[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b"), "[REDACTED_EMAIL]"),
    (re.compile(r"\b(?:100\.(?:6[4-9]|[7-9]\d|1[01]\d|12[0-7])\.\d{1,3}\.\d{1,3}|192\.168\.\d{1,3}\.\d{1,3}|172\.(?:1[6-9]|2\d|3[01])\.\d{1,3}\.\d{1,3}|10\.\d{1,3}\.\d{1,3}\.\d{1,3})\b"), "[REDACTED_IP]"),
]

LEAN_MODULE_RE = re.compile(r"\b(PhysProof(?:\.[A-Za-z0-9_]+)+)\b")
LEAN_PATH_RE = re.compile(r"PhysProof[/\\]([A-Za-z0-9_/\\]+)\.lean")
LEAN_OS_MODULE_RE = re.compile(r"\b((?:PhysProofISA|PhysProofOS|PhysProofSoC|PhysProofSystem|LeanOS)(?:\.[A-Za-z0-9_]+)+)\b")
LEAN_OS_PATH_RE = re.compile(r"(PhysProofISA|PhysProofOS|PhysProofSoC|PhysProofSystem|LeanOS)[/\\]([A-Za-z0-9_/\\]+)\.lean")
LEAN_OS_RUST_RE = re.compile(r"\b(firmware[/\\]src[/\\][A-Za-z0-9_./-]+\.rs)\b")
BUILT_MOD_RE = re.compile(r"(?:^[✔✓⚠]\s*)?(?:\[\d+/\d+\]\s*)?Built\s+([A-Za-z0-9_.]+)(?:\s*\(([^)]+)\))?")
TACTIC_TOKENS_RE = re.compile(
    r"\b(bv_decide|simp_all|simp|nlinarith|linarith|positivity|omega|field_simp|norm_num|ring|aesop|grind|decide|exact|apply|rw|refine)\b"
)
CODE_SPAN_RE = re.compile(r"`([^`\n]+)`")
FAULT_KIND_RULES: tuple[tuple[str, re.Pattern[str]], ...] = (
    ("SORRY", re.compile(r"declaration uses ['`\"]sorry['`\"]", re.I)),
    ("GOAL", re.compile(r"unsolved goals", re.I)),
    ("TYPE", re.compile(r"type mismatch|failed to synthesize|has type", re.I)),
    ("IDENT", re.compile(r"unknown identifier|unknown constant|unknown tactic", re.I)),
    ("TACT", re.compile(r"tactic .* failed|simp made no progress|linarith failed|omega failed|ring failed", re.I)),
    ("TIME", re.compile(r"deterministic timeout|maxheartbeats|maximum recursion depth", re.I)),
)


def _clean_dispatch_field(val: str, max_len: int = 240) -> str:
    return re.sub(r"\s+", " ", (val or "").replace("|", "/")).strip()[:max_len]


def format_dispatch_event(
    *,
    module: str = "",
    trigger: str = "checkpoint",
    summary: str = "",
    delta: str = "",
    physics: str = "",
    obstacle: str = "",
    breakthrough: str = "",
    extra_terms: list[str] | None = None,
) -> str:
    """Format a zero-PII structured [DISPATCH|<trigger>] status event compatible with log.wasm & RAW logs."""
    trig = re.sub(r"[^a-z0-9_-]", "", (trigger or "checkpoint").lower())[:24] or "checkpoint"
    mod = _clean_dispatch_field(scrub_text(module or "PhysProof", extra_terms), 96)
    parts = [f"[DISPATCH|{trig}] {mod}"]
    for key, val, limit in (
        ("delta", delta, 120),
        ("obstacle", obstacle, 180),
        ("breakthrough", breakthrough, 180),
        ("summary", summary, 260),
        ("physics", physics, 200),
    ):
        clean_v = _clean_dispatch_field(scrub_text(val, extra_terms), limit)
        if clean_v:
            parts.append(f"{key}={clean_v}")
    return " | ".join(parts)


def generate_dispatch_summary(
    context: dict[str, Any],
    *,
    llm_cmd: str | None = None,
    extra_terms: list[str] | None = None,
) -> dict[str, str]:
    """Synthesize a Field Dispatch via an optional local/subscription --llm-cmd or deterministic fallback."""
    mod = str(context.get("module") or "PhysProof")
    faults = int(context.get("fault_count") or 0)
    fault_kinds = [str(x) for x in (context.get("fault_kinds") or [])][:4]
    tactics = [str(x) for x in (context.get("tactics") or [])][:4]
    built_count = int(context.get("built_count") or 0)
    # Only here Lean built the module itself after its faults. In the other cases nobody knows if they are gone.
    overcome = context.get("trigger") == "breakthrough" and built_count > 0
    dur_s = int(context.get("elapsed_s") or 0)
    dur_str = f"{dur_s // 60}m{dur_s % 60:02d}s" if dur_s >= 60 else f"{max(1, dur_s)}s"

    delta_bits: list[str] = []
    if built_count > 0:
        delta_bits.append(f"+{built_count} built")
    if faults > 0:
        delta_bits.append(f"{faults} faults {'overcome' if overcome else 'seen'}")
    if dur_s > 0:
        delta_bits.append(dur_str)
    default_delta = ", ".join(delta_bits) or "checkpoint"
    default_obstacle = (
        f"Hit {faults} Lean diagnostics ({', '.join(fault_kinds) or 'compiler checks'})"
        if faults > 0
        else ""
    )
    default_breakthrough = f"Built in {dur_str}" + (f" after {faults} faults" if faults > 0 else "") if overcome else ""
    default_summary = (
        f"{mod.split('.')[-1]}{' reached checkpoint' if built_count > 0 else ': the work moved on to another module'} ({default_delta})"
        + (f"; tactics mentioned: {', '.join(tactics)}" if tactics else "")
        + "."
    )

    if llm_cmd and llm_cmd.strip():
        prompt_payload = scrub_obj(
            {
                "task": "Return compact JSON with keys summary, obstacle, breakthrough, physics (each <= 160 chars, zero PII, grounded strictly in facts).",
                "facts": {
                    "module": mod,
                    "trigger": context.get("trigger", "checkpoint"),
                    "delta": default_delta,
                    "modules_built": built_count,
                    "fault_count": faults,
                    "fault_kinds": fault_kinds,
                    "tactics_mentioned": tactics,
                    "recent_thinking": [str(t)[:220] for t in (context.get("recent_thinking") or [])[-3:]],
                },
            },
            extra_terms,
        )
        try:
            proc = subprocess.run(
                llm_cmd,
                shell=True,
                input=json.dumps(prompt_payload, ensure_ascii=False),
                capture_output=True,
                text=True,
                encoding="utf-8",
                errors="replace",
                timeout=15,
            )
            if proc.returncode == 0 and proc.stdout.strip():
                raw_out = proc.stdout.strip()
                m_json = re.search(r"\{[\s\S]*\}", raw_out)
                if m_json:
                    parsed = json.loads(m_json.group(0))
                    if isinstance(parsed, dict):
                        return {
                            "delta": default_delta,
                            "obstacle": _clean_dispatch_field(scrub_text(str(parsed.get("obstacle") or default_obstacle), extra_terms), 180),
                            "breakthrough": _clean_dispatch_field(scrub_text(str(parsed.get("breakthrough") or default_breakthrough), extra_terms), 180) if overcome else "",
                            "summary": _clean_dispatch_field(scrub_text(str(parsed.get("summary") or default_summary), extra_terms), 260),
                            "physics": _clean_dispatch_field(scrub_text(str(parsed.get("physics") or ""), extra_terms), 200),
                        }
        except Exception:
            pass

    return {
        "delta": default_delta,
        "obstacle": default_obstacle,
        "breakthrough": default_breakthrough,
        "summary": default_summary,
        "physics": "",
    }


class CheckpointTracker:
    """Event-driven epistemic checkpoint detector (breakthroughs, build waves, focus check-ins)."""

    def __init__(
        self,
        *,
        checkpoint_minutes: float = 20.0,
        llm_cmd: str | None = None,
        extra_terms: list[str] | None = None,
    ) -> None:
        self.checkpoint_s = max(60.0, float(checkpoint_minutes) * 60.0)
        self.llm_cmd = llm_cmd
        self.extra_terms = extra_terms or []
        self.active_module = ""
        self.focus_started = time.monotonic()
        self.last_dispatch = 0.0
        self.faults_by_mod: dict[str, int] = {}
        self.fault_kinds_by_mod: dict[str, list[str]] = {}
        self.tactics_by_mod: dict[str, dict[str, int]] = {}
        self.thinking_by_mod: dict[str, list[str]] = {}
        self.built_in_wave = 0
        self.wave_started = time.monotonic()

    def observe(self, ev: dict[str, Any], now: float | None = None) -> dict[str, Any] | None:
        t = time.monotonic() if now is None else now
        kind = str(ev.get("kind") or "")
        text = str(ev.get("text") or "")
        mod = str(ev.get("module") or detect_module(text) or self.active_module)

        if mod:
            if mod != self.active_module:
                prev_mod = self.active_module
                prev_dur = t - self.focus_started
                prev_thinks = len(self.thinking_by_mod.get(prev_mod, []))
                self.active_module = mod
                self.focus_started = t
                if prev_mod and prev_dur >= self.checkpoint_s and prev_thinks >= 4 and (t - self.last_dispatch) >= 60.0:
                    return self._emit(prev_mod, "focus_checkpoint", int(prev_dur), t)

        if mod:
            # Outside of code, words such as "apply" and "exact" are plain English.
            for m_tac in TACTIC_TOKENS_RE.finditer("\n".join(CODE_SPAN_RE.findall(text))):
                tk = m_tac.group(1)
                bag = self.tactics_by_mod.setdefault(mod, {})
                bag[tk] = bag.get(tk, 0) + 1

        if kind == "thinking" and mod:
            hist = self.thinking_by_mod.setdefault(mod, [])
            hist.append(text[:260])
            if len(hist) > 6:
                del hist[:-6]
            return None

        if kind == "lean":
            is_err = text.lower().startswith("error:") or "declaration uses 'sorry'" in text.lower() or "declaration uses `sorry`" in text.lower()
            if is_err and mod:
                self.faults_by_mod[mod] = self.faults_by_mod.get(mod, 0) + 1
                kinds = self.fault_kinds_by_mod.setdefault(mod, [])
                for fk, rx in FAULT_KIND_RULES:
                    if rx.search(text) and fk not in kinds:
                        kinds.append(fk)
                        break
                return None

            m_built = BUILT_MOD_RE.search(text)
            if m_built:
                bmod = m_built.group(1)
                self.built_in_wave += 1
                f_cnt = self.faults_by_mod.get(bmod, 0)
                if f_cnt >= 3 and not text.lstrip().startswith("⚠"):
                    return self._emit(bmod, "breakthrough", int(max(1.0, t - self.focus_started)), t, built_count=1)
            if "Build completed successfully" in text and self.built_in_wave >= 1 and (t - self.last_dispatch) >= 30.0:
                target_mod = mod or self.active_module or "PhysProof"
                ev_out = self._emit(
                    target_mod,
                    "build_wave",
                    int(max(1.0, t - self.wave_started)),
                    t,
                    built_count=self.built_in_wave,
                )
                self.built_in_wave = 0
                self.wave_started = t
                return ev_out
        return None

    def _emit(self, mod: str, trigger: str, elapsed_s: int, now: float, built_count: int = 0) -> dict[str, Any]:
        self.last_dispatch = now
        tactic_bag = self.tactics_by_mod.get(mod, {})
        top_tactics = [k for k, _ in sorted(tactic_bag.items(), key=lambda kv: -kv[1])[:4]]
        info = generate_dispatch_summary(
            {
                "module": mod,
                "trigger": trigger,
                "fault_count": self.faults_by_mod.pop(mod, 0),
                "fault_kinds": self.fault_kinds_by_mod.pop(mod, []),
                "tactics": top_tactics,
                "built_count": built_count,
                "elapsed_s": elapsed_s,
                "recent_thinking": self.thinking_by_mod.get(mod, []),
            },
            llm_cmd=self.llm_cmd,
            extra_terms=self.extra_terms,
        )
        msg = format_dispatch_event(
            module=mod,
            trigger=trigger,
            summary=info["summary"],
            delta=info["delta"],
            physics=info["physics"],
            obstacle=info["obstacle"],
            breakthrough=info["breakthrough"],
            extra_terms=self.extra_terms,
        )
        return {
            "kind": "status",
            "module": mod,
            "model": "Dispatch",
            "text": msg,
            "ts": int(time.time() * 1000),
        }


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


LAKE_JOB_RE = re.compile(r"^[✔✓⚠ℹ✖]\s*(?:\[\d+/\d+\]\s*)?(?:\(Optional\)\s+)?(?:Built|Building|Ran|Replayed|Compiling)\s+([A-Za-z0-9_.'-]+)")
LINE_PATH_RE = re.compile(r"^(?:(?:error|warning|info|trace):\s+)?((?:\.?[\w.+-]+[/\\])*[\w'-]+)\.lean:")
PACKAGE_DIR_RE = re.compile(r"^(?:\./)*(?:(?:vendor|\.lake/packages)/[^/]+/)?")


def module_of_line(text: str) -> str:
    """The module a line of Lean or Lake is about, read from the line itself. Empty if it names none."""
    m = LAKE_JOB_RE.match(text)
    if m:
        return m.group(1)
    m = LINE_PATH_RE.match(text)
    if m:
        return PACKAGE_DIR_RE.sub("", m.group(1).replace("\\", "/")).replace("/", ".")
    return detect_module(text.split("\n", 1)[0])


# A message of Lean starts with one of these. Everything up to the next start belongs to it: the goal, the notes and the
# rest of a list of axioms.
MESSAGE_START_RE = re.compile(
    r"^(?:[✔✓⚠ℹ✖]\s|(?:error|warning|info|trace):\s|\S+\.lean:\d+:\d+:\s|'[^']+' (?:depends on axioms|does not depend)|\$\s"
    r"|Build completed|Some required targets|Downloaded|Decompress|Attempting to download|Cloning into|remote:|Receiving objects|Updating files)"
)
MESSAGE_WITH_MORE_RE = re.compile(
    r"^(?:(?:error|warning|info|trace):\s|\S+\.lean:\d+:\d+:\s|Some required targets|'[^']+' depends on axioms: \[[^\]]*$)"
)
MAX_MESSAGE_CHARS = 60_000


KEY_START_RE = re.compile(KEY_BEGIN)
KEY_STOP_RE = re.compile(KEY_END)
KEY_LINE_RE = re.compile(r"\s*(?:[A-Za-z0-9+/=]*|(?:Proc-Type|DEK-Info|Comment|Version): .*)\s*")


class KeyLines:
    """Removes a private key that comes as several lines. One line alone doesn't show that it is part of a key."""

    def __init__(self) -> None:
        self._inside = False

    def clean(self, line: str) -> str | None:
        """Returns the line without the key, or None if the whole line is part of one."""
        if self._inside:
            stop = KEY_STOP_RE.search(line)
            if stop:
                self._inside = False
                return self.clean(line[stop.end():]) if line[stop.end():].strip() else None
            if KEY_LINE_RE.fullmatch(line):
                return None
        starts = list(KEY_START_RE.finditer(line))
        self._inside = bool(starts) and not KEY_STOP_RE.search(line, starts[-1].end())
        return scrub_text(line) if self._inside else line


class LeanMessageJoiner:
    """Puts the lines of one Lean message together, so that it is sent as one event. Only private keys are removed."""

    def __init__(self) -> None:
        self._open: list[str] = []
        self._size = 0
        self._keys = KeyLines()

    def add(self, line: str) -> list[str]:
        """Takes the next line and returns the messages that are complete now."""
        without_key = self._keys.clean(line)
        if without_key is None:
            return []
        line = without_key
        if self._open and not MESSAGE_START_RE.match(line) and self._size + len(line) < MAX_MESSAGE_CHARS:
            self._open.append(line)
            self._size += len(line) + 1
            if self._open[0].startswith("'") and "]" in line:
                return self.flush()
            return []
        out = self.flush()
        if MESSAGE_WITH_MORE_RE.match(line):
            self._open = [line]
            self._size = len(line)
        elif line.strip():
            out.append(line)
        return out

    def flush(self) -> list[str]:
        """Returns the open message, if there is one. Call it when no more lines are coming."""
        text = "\n".join(self._open).rstrip()
        self._open = []
        self._size = 0
        return [text] if text else []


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


RETRY_PAUSE_S = 5.0
UPLOAD_ERRORS = (OSError, ValueError, http.client.HTTPException)


class EventSender:
    """Sends the events of a running stream. A failed upload is reported, and its events wait for the next try."""

    def __init__(self, endpoint: str, token: str) -> None:
        self.endpoint = endpoint
        self.token = token
        self.retry_at = 0.0

    def ready(self) -> bool:
        return time.monotonic() >= self.retry_at

    def send(self, payload: dict[str, Any], events: list[dict[str, Any]]) -> bool:
        """Sends `events` and takes those that arrived out of the list. Returns False if some are left."""
        for sub in split_ingest_batches({**payload, "events": list(events)}):
            try:
                post_batch(self.endpoint, self.token, sub)
            except UPLOAD_ERRORS as exc:
                self.retry_at = time.monotonic() + RETRY_PAUSE_S
                # The server would refuse the same events again, so they must not hold up the ones after them.
                refused = isinstance(exc, urllib.error.HTTPError) and 400 <= exc.code < 500 and exc.code not in (408, 429)
                print(f"[streamd] upload failed, {'events dropped' if refused else 'will try again'}: {scrub_text(str(exc))[:200]}", file=sys.stderr, flush=True)
                if not refused:
                    return False
            del events[: len(sub.get("events") or [])]
        return True

    def send_last(self, payload: dict[str, Any], events: list[dict[str, Any]], tries: int = 3) -> bool:
        """Nothing comes after these events, so this waits for the next try itself."""
        for left in range(tries - 1, -1, -1):
            if self.send(payload, events):
                return True
            if left:
                time.sleep(max(0.0, self.retry_at - time.monotonic()))
        print(f"[streamd] {len(events)} events were not sent", file=sys.stderr, flush=True)
        return False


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


def stream_command(
    cmd: str,
    endpoint: str,
    token: str,
    session_id: str,
    extra_terms: list[str],
    tracker: CheckpointTracker | None = None,
) -> int:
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
    buf: list[dict[str, Any]] = [{"kind": "status", "text": f"$ {scrub_text(cmd, extra_terms)}"}]
    last_flush = time.monotonic()

    # A failed upload must not end this loop: the command would lose its output pipe, and its exit code.
    sender = EventSender(endpoint, token)
    sender.send({"session_id": session_id, "active": True}, buf)

    # Another thread reads, so that a message is sent soon even if no further line follows it.
    incoming: queue.Queue[str | None] = queue.Queue()

    def read_lines() -> None:
        for raw in proc.stdout:
            incoming.put(raw)
        incoming.put(None)

    threading.Thread(target=read_lines, daemon=True).start()
    joiner = LeanMessageJoiner()
    done = False
    while not done:
        try:
            line = incoming.get(timeout=0.5)
        except queue.Empty:
            messages = joiner.flush()
        else:
            if line is None:
                done = True
                messages = joiner.flush()
            else:
                sys.stdout.write(line)
                messages = joiner.add(line.rstrip("\r\n"))
        for message in messages:
            clean = scrub_text(message, extra_terms)
            ev = {
                "kind": "lean",
                "module": module_of_line(clean),
                "text": clean,
                "ts": int(time.time() * 1000),
            }
            buf.append(ev)
            if tracker is not None:
                disp = tracker.observe(ev)
                if disp:
                    buf.append(disp)
        now = time.monotonic()
        if buf and sender.ready() and (done or len(buf) >= 12 or now - last_flush >= 0.08):
            mod = next((e["module"] for e in reversed(buf) if e.get("module")), "")
            sender.send({"session_id": session_id, "active": True, "active_module": mod}, buf)
            last_flush = now

    rc = proc.wait()
    buf.append({"kind": "status", "text": f"command exited with code {rc}"})
    sender.send_last({"session_id": session_id, "active": False}, buf)
    return rc


def _is_json(raw: bytes) -> bool:
    try:
        json.loads(raw)
    except ValueError:
        return False
    return True


def tail_transcript(
    path: Path,
    endpoint: str,
    token: str,
    session_id: str,
    extra_terms: list[str],
    from_end: bool,
    tracker: CheckpointTracker | None = None,
) -> None:
    print(f"Tailing {path.name} -> {endpoint} (strict PLANNER_RESPONSE allowlist + zero-PII scrubber)")
    sender = EventSender(endpoint, token)
    with path.open("rb") as f:
        if from_end:
            f.seek(0, os.SEEK_END)
        buf: list[dict[str, Any]] = []
        last_flush = time.monotonic()
        unfinished = b""
        while True:
            line = f.readline()
            if line:
                # The writer may be in the middle of this line. The rest comes with a later read.
                unfinished += line
                if not line.endswith(b"\n") and not _is_json(unfinished):
                    continue
                parsed_evs = parse_transcript_line(unfinished.decode("utf-8", errors="replace"), extra_terms)
                unfinished = b""
                for ev in parsed_evs:
                    buf.append(ev)
                    if tracker is not None:
                        disp = tracker.observe(ev)
                        if disp:
                            buf.append(disp)
            now = time.monotonic()
            if buf and sender.ready() and (len(buf) >= 8 or now - last_flush >= 0.15):
                mod = next((e["module"] for e in reversed(buf) if e.get("module")), "")
                mdl = next((e["model"] for e in reversed(buf) if e.get("model")), "")
                sender.send({"session_id": session_id, "active": True, "active_module": mod, "model": mdl}, buf)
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
    parser.add_argument("--emit-dispatch", action="store_true", help="Emit a single structured [DISPATCH] Field Dispatch checkpoint card")
    parser.add_argument("--trigger", default="checkpoint", help="Dispatch trigger label (checkpoint, build_wave, breakthrough, focus_checkpoint)")
    parser.add_argument("--delta", default="", help="Verified mechanical delta string for --emit-dispatch")
    parser.add_argument("--obstacle", default="", help="Mathematical obstacle description for --emit-dispatch")
    parser.add_argument("--breakthrough", default="", help="Winning tactic / breakthrough description for --emit-dispatch")
    parser.add_argument("--physics", default="", help="Plain-English physical meaning marginalia for --emit-dispatch")
    parser.add_argument("--summary", default="", help="Concise 1-2 sentence dispatch summary for --emit-dispatch")
    parser.add_argument("--auto-dispatch", action="store_true", help="Emit event-driven [DISPATCH] checkpoint cards during --cmd / --transcript")
    parser.add_argument("--llm-cmd", default="", help="Optional local/subscription CLI command for --auto-dispatch JSON synthesis")
    parser.add_argument("--checkpoint-minutes", type=float, default=20.0, help="Active focus threshold in minutes for --auto-dispatch")
    parser.add_argument("--kind", default="thinking", choices=["thinking", "tool", "lean", "status"])
    parser.add_argument("--module", default="")
    parser.add_argument("--model", default="", help="Defaults to Dispatch for --emit-dispatch and to Gemini for --emit")
    parser.add_argument("--active", action="store_true", help="Mark session active on --emit")
    parser.add_argument("--clear", action="store_true", help="Emit a non-destructive session marker (forever log is never cleared)")
    parser.add_argument("--build-json", type=Path, help="Send a scrubbed structured build telemetry payload JSON file")
    args = parser.parse_args()

    extra = load_extra_redactions(args.redact_file)
    token = resolve_token(args.token)
    endpoint = build_room_endpoint(args.endpoint, args.room)
    session_id = args.session or ("lean-os-live" if args.room == "lean-os" else "physproof-main")
    tracker = (
        CheckpointTracker(checkpoint_minutes=args.checkpoint_minutes, llm_cmd=args.llm_cmd or None, extra_terms=extra)
        if args.auto_dispatch
        else None
    )

    if args.build_json:
        raw = json.loads(args.build_json.read_text(encoding="utf-8"))
        clean_payload = scrub_obj(raw, extra)
        clean_payload.setdefault("session_id", session_id)
        res = post_batch(endpoint, token, clean_payload)
        print(json.dumps(res))
        return 0

    if args.emit_dispatch:
        mod = args.module or detect_module(args.summary or args.breakthrough or "")
        msg = format_dispatch_event(
            module=mod,
            trigger=args.trigger,
            summary=args.summary,
            delta=args.delta,
            physics=args.physics,
            obstacle=args.obstacle,
            breakthrough=args.breakthrough,
            extra_terms=extra,
        )
        res = post_batch(
            endpoint,
            token,
            {
                "session_id": session_id,
                "active": args.active,
                "active_module": mod,
                "model": args.model or "Dispatch",
                "events": [{"kind": "status", "module": mod, "model": args.model or "Dispatch", "text": msg}],
            },
        )
        print(json.dumps(res))
        return 0

    if args.emit is not None:
        clean = scrub_text(args.emit, extra)
        model = args.model or "Gemini"
        res = post_batch(
            endpoint,
            token,
            {
                "session_id": session_id,
                "active": args.active,
                "active_module": args.module or detect_module(clean),
                "model": model,
                "clear": args.clear,
                "events": [{"kind": args.kind, "module": args.module or detect_module(clean), "model": model, "text": clean}],
            },
        )
        print(json.dumps(res))
        return 0

    if args.cmd:
        return stream_command(args.cmd, endpoint, token, session_id, extra, tracker=tracker)

    if args.transcript:
        tail_transcript(args.transcript, endpoint, token, session_id, extra, from_end=not args.from_start, tracker=tracker)
        return 0

    parser.print_help()
    return 1


if __name__ == "__main__":
    raise SystemExit(main())
