#!/usr/bin/env python3
"""Say in the live feed what an agent is working on: one topic, one or two plain sentences.

    python3 scripts/live_note.py --topic "Interrupts for the processor" --text "17 of 19 files compile."

The page shows the notes on one topic as one entry with the latest on top. For agents whose thoughts no hook sends, such as
Claude in the cloud, which runs this on a computer that reaches the site. A result that is on main gets a journal entry or
`emit_session_dispatch.py`. A note is for work before that, so it says that it is a draft and can't claim a proof.
"""
from __future__ import annotations

import argparse
import functools
import json
import os
import re
import time
import urllib.parse
import urllib.request

import physproof_streamd as streamd
from emit_session_dispatch import ALLOWED_ROOMS, _resolve_ingest_token

DRAFT = "This is a draft that nobody has reviewed yet."
# Until work is on main, no word may sound like a result. Letters only on the left, so `x_proved` counts and `improved` does not.
CLAIM_RE = re.compile(
    r"(?<![a-z])(prov(e|ing)|proof|disprov|refut|theorem|sorry|sorries|qed|q\.e\.d|verified|established|demonstrated|solved|solution|settled|breakthrough"
    r"|(?:done|holds?|closed|confirmed|shown|true)(?![a-z])|no (?:more )?axioms?(?![a-z]))",
    re.I,
)


@functools.cache
def own_words() -> list[str]:
    return streamd.load_extra_redactions(None)


def clean(text: str) -> str:
    return streamd.scrub_text(text, own_words())


def note_event(topic: str, text: str, *, model: str = "Claude", is_draft: bool = True, ts_ms: int | None = None) -> dict:
    """The line as the feed stores it. Raises ValueError if the text can't be posted."""
    topic = " ".join(topic.split()).rstrip(":.")
    text = " ".join(text.split())
    if clean(topic) != topic:
        raise ValueError("The topic has something private in it.")
    slug = re.sub(r"[^a-z0-9]+", "-", topic.lower()).strip("-")
    if not slug or not text:
        raise ValueError("A note needs a topic and a text.")
    if len(topic) > 60 or len(text) > 400:
        raise ValueError("The topic can have 60 characters and the text 400.")
    if is_draft and (claim := CLAIM_RE.search(f"{topic} {text}")):
        raise ValueError(f"“{claim.group()}” claims a result. Say what compiles, and announce the result once it is on main.")
    if text[-1] not in ".!?":
        text += "."
    return {
        "kind": "thinking",
        "module": f"note:{slug}",
        "model": model,
        "ts": ts_ms or int(time.time() * 1000),
        "text": clean(f"{topic}: {text}") + (f" {DRAFT}" if is_draft else ""),
    }


@functools.cache
def ingest_token() -> str:
    return _resolve_ingest_token()  # asks 1Password, so only once for a program that posts all day


def post(events: list[dict], *, url: str, room: str = "main") -> dict:
    # No session name, module or state of its own: a build that runs in the same room keeps its card.
    payload = streamd.scrub_obj({"events": events}, own_words())
    req = urllib.request.Request(
        f"{url.rstrip('/')}/?log=ingest&room={urllib.parse.quote(room)}",
        data=json.dumps(payload, ensure_ascii=False).encode(),
        method="POST",
        headers={
            "Authorization": f"Bearer {ingest_token()}",
            "Content-Type": "application/json; charset=utf-8",
            "User-Agent": "physproof-live-note/1.0",
            "X-PhysProof-Op": f"ingest&room={room}",
        },
    )
    with urllib.request.urlopen(req, timeout=30) as resp:
        return json.load(resp)


def main() -> None:
    ap = argparse.ArgumentParser(description="Say in the live feed what an agent is working on.")
    ap.add_argument("--topic", required=True, help="What the work is about, the same words every time: they keep the notes together")
    ap.add_argument("--text", required=True, help="Where it stands, in one or two plain sentences")
    ap.add_argument("--reviewed", action="store_true", help="The work was reviewed, so leave out that it is a draft")
    ap.add_argument("--model", default="Claude", help="Whose logo the entry gets")
    ap.add_argument("--room", choices=ALLOWED_ROOMS, default="main")
    ap.add_argument("--url", default=os.environ.get("PHYSPROOF_SYNC_URL", "https://physproof.thisness.us"))
    ap.add_argument("--dry-run", action="store_true", help="Print the line and send nothing")
    args = ap.parse_args()
    try:
        event = note_event(args.topic, args.text, model=args.model, is_draft=not args.reviewed)
    except ValueError as err:
        ap.error(str(err))
    if args.dry_run:
        print(json.dumps(event, indent=2, ensure_ascii=False))
        return
    answer = post([event], url=args.url, room=args.room)
    print(json.dumps({"ok": answer.get("ok"), "latest_seq": answer.get("latest_seq")}))


if __name__ == "__main__":
    main()
