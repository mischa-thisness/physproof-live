#!/usr/bin/env python3
"""Emit a structured Session Significance `[DISPATCH|milestone]` card to the PhysProof Live Feed (#live).

Connects significant session completions directly from `#live` to `#journal/<milestone-id>`,
a Reading Sanctuary article (`?src=...`), `#verify/<proof_key>`, `#lab/<suite>`, `#soc`, `#os`,
`#engine`, or a `verified-metal` source file (`?src=...&repo=metal`).
Strictly zero third-party dependencies and zero secret/PII leakage.
"""
from __future__ import annotations

import argparse
import json
import os
import subprocess
import sys
import time
import urllib.parse
import urllib.request
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import physproof_streamd as streamd  # noqa: E402

ALLOWED_ROOMS = ("main", "lean-os", "soc", "lab", "control", "engine")
FEED_TAGS = ("BREAKTHROUGH", "AHA", "MEASURED", "PHYSICS", "DISPATCH", "ACTION")
ALLOWED_TRIGGERS = ("milestone", "session_summary", "breakthrough", "build_wave", "checkpoint")


def _clean_pipe(val: str) -> str:
    return " ".join(str(val or "").replace("|", "·").split()).strip()


def _resolve_ingest_token() -> str:
    for env_k in ("PHYSPROOF_LIVE_INGEST_TOKEN", "LIVE_INGEST_TOKEN"):
        v = (os.environ.get(env_k) or "").strip()
        if v:
            return v
    p = subprocess.run(
        ["op", "item", "get", "PhysProof Live Secrets (physproof.thisness.us)", "--vault", "Bot", "--format", "json"],
        stdin=subprocess.DEVNULL,
        capture_output=True,
        text=True,
        check=False,
    )
    if p.returncode == 0 and p.stdout:
        doc = json.loads(p.stdout)
        for f in doc.get("fields") or []:
            if f.get("label") == "LIVE_INGEST_TOKEN" or f.get("id") == "live_ingest_token":
                val = str(f.get("value") or "").strip()
                if val:
                    return val
    raise RuntimeError("Missing LIVE_INGEST_TOKEN (set PHYSPROOF_LIVE_INGEST_TOKEN or configure op Bot vault).")


def build_dispatch_text(args: argparse.Namespace) -> str:
    fields: list[str] = []
    if args.module:
        fields.append(f"mod={_clean_pipe(args.module)}")
    if args.title:
        fields.append(f"title={_clean_pipe(args.title)}")
    if args.delta:
        fields.append(f"delta={_clean_pipe(args.delta)}")
    if args.journal:
        fields.append(f"journal={_clean_pipe(args.journal)}")
    if args.doc:
        fields.append(f"doc={_clean_pipe(args.doc)}")
    if args.verify:
        fields.append(f"verify={_clean_pipe(args.verify)}")
    if args.lab:
        fields.append(f"lab={_clean_pipe(args.lab)}")
    if args.soc:
        fields.append(f"soc={_clean_pipe(args.soc)}")
    if args.os_view:
        fields.append(f"os={_clean_pipe(args.os_view)}")
    if args.engine:
        fields.append(f"engine={_clean_pipe(args.engine)}")
    if args.metal:
        fields.append(f"metal={_clean_pipe(args.metal)}")
    if args.obstacle:
        fields.append(f"obstacle={_clean_pipe(args.obstacle)}")
    if args.breakthrough:
        fields.append(f"breakthrough={_clean_pipe(args.breakthrough)}")
    if args.physics:
        fields.append(f"physics={_clean_pipe(args.physics)}")
    if args.plain:
        fields.append(f"tag={args.tag}")
        fields.append(f"plain={_clean_pipe(args.plain)}")
    if args.say:
        fields.append(f"say={_clean_pipe(args.say)}")
    fields.append(f"summary={_clean_pipe(args.summary)}")
    return f"[DISPATCH|{args.trigger}] " + " | ".join(fields)


def main() -> None:
    ap = argparse.ArgumentParser(description="Emit a Session Significance DISPATCH card to PhysProof Live (#live).")
    ap.add_argument("--url", default=os.environ.get("PHYSPROOF_SYNC_URL", "https://physproof.thisness.us"), help="Observatory origin URL")
    ap.add_argument("--room", choices=ALLOWED_ROOMS, default="main", help="Canonical live feed room")
    ap.add_argument("--trigger", choices=ALLOWED_TRIGGERS, default="milestone", help="Dispatch badge trigger")
    ap.add_argument("--title", required=True, help="Concise session headline")
    ap.add_argument("--summary", required=True, help="1-2 sentence significance summary")
    ap.add_argument("--plain", default="", help="Title of the entry in plain words: a whole sentence that somebody without physics or Lean understands")
    ap.add_argument("--say", default="", help="One or two plain sentences below the title: what it means, and what it is not")
    ap.add_argument("--tag", choices=FEED_TAGS, default="DISPATCH", help="Kind of entry. It decides under which button of the feed it appears")
    ap.add_argument("--module", default="PhysProof.Validation.RootGates", help="Primary Lean/system module")
    ap.add_argument("--delta", default="", help="Compact metric/tag badge (e.g., 'PP-0210..0211 · +1 Wasm Proof (86)')")
    ap.add_argument("--journal", default="", help="Milestone id in #journal (e.g., 'dr-97b8-cell-probe-thermo' or 'latest')")
    ap.add_argument("--doc", default="", help="Sanctuary Markdown doc (<repo>:<path>, e.g. 'physproof:docs/research/...')")
    ap.add_argument("--verify", default="", help="Wasm closure key in #verify (e.g., 'cell_probe_cic0')")
    ap.add_argument("--lab", default="", help="Lab suite key in #lab/<suite> (e.g., 'pi', 'silicon', 'zeta', 'quest')")
    ap.add_argument("--soc", default="", help="Silicon RTL block id (or 'soc') for #soc")
    ap.add_argument("--os", dest="os_view", default="", help="Pass 'os' (or ROM id) to link #os RV64GC cockpit")
    ap.add_argument("--engine", default="", help="Pass 'engine' (or section anchor) to link #engine observatory")
    ap.add_argument("--metal", default="", help="Repo-relative path in verified-metal to link ?src=...&repo=metal")
    ap.add_argument("--obstacle", default="", help="Optional key obstacle/audit catch overcome")
    ap.add_argument("--breakthrough", default="", help="Optional key mathematical/engineering breakthrough")
    ap.add_argument("--physics", default="", help="Optional physical grounding note")
    ap.add_argument("--model", default="Epistemic Chronicle", help="Attribution label (never include PII)")
    ap.add_argument("--session-id", default="", help="Optional session_id override")
    ap.add_argument("--dry-run", action="store_true", help="Print formatted dispatch payload without network POST")
    args = ap.parse_args()

    if not any((args.journal, args.doc, args.verify, args.lab, args.soc, args.os_view, args.engine, args.metal)):
        ap.error(
            "At least one destination link (--journal, --doc, --verify, --lab, --soc, --os, --engine, or --metal) is required."
        )

    if not (args.plain and args.say):
        print("Without --plain and --say the entry shows --title and --summary as they are.", file=sys.stderr)

    text = build_dispatch_text(args)
    now_ms = int(time.time() * 1000)
    sid = args.session_id or f"milestone-{args.journal or now_ms}"
    payload = {
        "session_id": sid,
        "active": False,
        "active_module": args.module,
        "model": args.model,
        "events": [
            {
                "kind": "status",
                "module": args.module,
                "model": args.model,
                "ts": now_ms,
                "text": text,
            }
        ],
    }

    # Titles and sentences are typed or generated, so they are cleaned like all other text.
    payload = streamd.scrub_obj(payload, streamd.load_extra_redactions(None))

    if args.dry_run:
        print(json.dumps(payload, indent=2, ensure_ascii=False))
        return

    token = _resolve_ingest_token()
    base = args.url.rstrip("/")
    endpoint = f"{base}/?log=ingest&room={urllib.parse.quote(args.room)}"
    body = json.dumps(payload, ensure_ascii=False).encode("utf-8")
    req = urllib.request.Request(
        endpoint,
        data=body,
        method="POST",
        headers={
            "Authorization": f"Bearer {token}",
            "Content-Type": "application/json; charset=utf-8",
            "User-Agent": "physproof-session-dispatch/1.0",
            "X-PhysProof-Op": f"ingest&room={args.room}",
        },
    )
    with urllib.request.urlopen(req, timeout=30) as resp:
        out = json.loads(resp.read().decode("utf-8", errors="replace"))
        print(json.dumps({"ok": resp.status == 200, "room": args.room, "response": out}, ensure_ascii=False))


if __name__ == "__main__":
    main()
