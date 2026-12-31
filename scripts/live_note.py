#!/usr/bin/env python3
"""Say in the live feed what is worth telling about work that isn't on main yet: a card, or a short note on where it stands.

    python3 scripts/live_note.py --tag "DEAD END" --title "Three layers were not enough." --text "The sum still grows, so the idea needs a new cut-off."
    python3 scripts/live_note.py --topic "Interrupts for the processor" --text "17 of 19 files compile."

A card is a finding, a surprise, an idea that failed, or the summary of a stretch of work. It stands under TOP, where the feed
opens. A note is routine: the page shows those on one topic as one entry under ALL. A result that is on main gets a journal
entry or `emit_session_dispatch.py`. Both kinds here are for work before that, so they are marked as drafts and can't claim a proof.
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
# Words that claim a result. A draft must do without them. The second reading in live_cards.py looks for claims in other words.
CLAIM_RE = re.compile(
    r"(?<![a-z])(prov(?:e|ing)|proof|disprov|refut|theorem|lemma|sorry|sorries|qed|q\.e\.d|verif(?!ier)|establish|demonstrat|solv(?!er)|solution|settle|resolv"
    r"|breakthrough|deriv(?!ative)|certif(?!icate)|guarantee|rigorous|discover|confirm|conclusive|follow(?:s|ed)? (?:directly )?from|emerge|impl(?:y|ies|ied)"
    r"|mass gap|riemann hypothesis|millennium"
    r"|(?:done|holds?|held|closed|completed?|completely|finished|show(?:s|ed|n|ing)?|true|correct|accept(?:s|ed)?|succeed(?:s|ed)?|always)(?![a-z])"
    r"|(?:no|zero) (?:more )?axioms?(?![a-z])"
    r"|(?:out|is|was|are|were|be|been|looks?|looked|seems?|seemed|exactly|just|all) right(?![a-z-])|agree(?:s|d) with(?![a-z])|as (?:\w+ ){0,2}(?:expected|predicted|hoped)(?![a-z]))",
    re.I,
)
# Words about the work of people outside the project. What we think of it goes to them first, and never to the feed.
OTHERS_RE = re.compile(
    r"(?<![a-z])(?:(?:papers?|preprints?|authors?|publish\w*|publications?|journals?|arxiv|doi|literature|textbooks?|manuscripts?|articles?|et al|cited?|citations?"
    r"|referees?|researchers?|scientists?|physicists?|mathematicians?|professors?|colleagues)(?![a-z])|peer.review)|[(\[](?:19|20)\d\d[a-z]?[)\]]",
    re.I,
)
NAME_RE = re.compile(r"(?<=[a-z,;] )[A-Z][a-z]+\w*|\b[A-Z][a-z]+(?=['’]s\b)")
OUR_NAMES = {
    "Lean", "Claude", "Antigravity", "Gemini", "Colab", "GitHub", "Python", "Rust", "Linux", "Earth", "Moon", "Sun", "Universe", "English",
    "Einstein", "Newton", "Planck", "Hilbert", "Euclid", "It", "That", "What", "There", "Here", "Nature", "Nobody",
}


def about_others(text: str) -> str:
    """The word in a text that speaks of somebody else's work, or a name that isn't ours."""
    if found := OTHERS_RE.search(text):
        return found.group()
    return next((name for name in NAME_RE.findall(text) if name not in OUR_NAMES), "")


CARD_TAGS = ("FINDING", "SURPRISE", "DEAD END", "RECAP")
# Words that may be passed on: plain letters, numbers and signs. No addresses, folders, names of code, or long strings.
PLAIN_RE = re.compile(r"[A-Za-z0-9 ,.;:'\"“”‘’()+\-–—/#%&×…²³⁺α-ωΑ-Ω−≤≥→é]+")
UNSAFE_RE = re.compile(
    r"://|(^|\s)\.{0,2}/|/[^\s/]+/|\d+\.\d+\.\d+\.\d+|[0-9a-f]*:[0-9a-f]*:|\S{25,}|\b\w+\.(com|net|org|io|dev|local|us)\b"
    r"|\b[a-z]+-[a-z]+-om\b|\bzima\b|passw|secret|token|credential|private|\b(pass|pin|key|keys|login|iban|user)\b"
    r"|(\d ?){6}|%[0-9a-f]{2}|\b(?=[a-z]*\d)(?=\d*[a-z])[a-z0-9]{10,}\b",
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


def card_event(tag: str, title: str, text: str, *, source: str = "", model: str = "Claude", is_draft: bool = True, ts_ms: int | None = None) -> dict:
    """A card as the feed stores it. Raises ValueError if it can't be posted."""
    title, text = (" ".join(x.split()) for x in (title, text))
    if tag not in CARD_TAGS:
        raise ValueError(f"The kind is one of {', '.join(CARD_TAGS)}.")
    if not re.search(r"[.?!]$", title) or len(title) > 110 or not text or len(text) > 260:
        raise ValueError("A card needs a title of at most 110 characters that ends as a sentence does, and a text of at most 260.")
    if not own_words():  # only the list in ~/.config/physproof-live/redact.txt knows names, so without it no words are safe
        raise ValueError("Without the list of private words nothing can be sent.")
    for part in (title, text):
        if clean(part) != part or not PLAIN_RE.fullmatch(re.sub("[?!=≈~√∞°]", "", part)) or UNSAFE_RE.search(part):
            raise ValueError("Something in it could be private, or isn't plain text.")
    if word := about_others(f"{title} {text}"):
        raise ValueError(f"“{word}” may speak of other people's work.")
    if is_draft and (claim := CLAIM_RE.search(f"{title} {text}")):
        raise ValueError(f"“{claim.group()}” claims a result, and this is a draft.")
    fields = [f"title={title}", f"tag={tag}", f"plain={title}", f"say={text}", *(["draft=1"] if is_draft else []), f"summary={source or text}"]
    return {"kind": "status", "module": "note:card", "model": model, "ts": ts_ms or int(time.time() * 1000), "text": "[DISPATCH|card] " + " | ".join(fields)}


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
    ap.add_argument("--tag", choices=CARD_TAGS, help="Post a card of this kind")
    ap.add_argument("--title", default="", help="What a card says, in one plain sentence")
    ap.add_argument("--topic", default="", help="For a note: what the work is about, the same words every time, because they keep the notes together")
    ap.add_argument("--text", required=True, help="For a card, why it matters and what is open. For a note, where the work stands. One or two plain sentences")
    ap.add_argument("--reviewed", action="store_true", help="The work was reviewed, so leave out that it is a draft")
    ap.add_argument("--model", default="Claude", help="Whose logo the entry gets")
    ap.add_argument("--room", choices=ALLOWED_ROOMS, default="main")
    ap.add_argument("--url", default=os.environ.get("PHYSPROOF_SYNC_URL", "https://physproof.thisness.us"))
    ap.add_argument("--dry-run", action="store_true", help="Print the line and send nothing")
    args = ap.parse_args()
    try:
        say = {"model": args.model, "is_draft": not args.reviewed}
        event = card_event(args.tag, args.title, args.text, **say) if args.tag else note_event(args.topic, args.text, **say)
    except ValueError as err:
        ap.error(str(err))
    if args.dry_run:
        print(json.dumps(event, indent=2, ensure_ascii=False))
        return
    answer = post([event], url=args.url, room=args.room)
    print(json.dumps({"ok": answer.get("ok"), "latest_seq": answer.get("latest_seq")}))


if __name__ == "__main__":
    main()
