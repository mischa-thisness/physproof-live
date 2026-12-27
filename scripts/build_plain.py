#!/usr/bin/env python3
"""Plain explanations of the modules: plain/<area>.json (the source to edit) -> public/data/plain-<area>.json (loaded on hover).

    python3 scripts/build_plain.py                 # build, and report modules without text and texts without module
    python3 scripts/build_plain.py --import DIR    # first take over DIR/out-*.json ({"Module": {"plain", "goal"}})
    python3 scripts/build_plain.py --check         # write nothing, fail if a file in public/data is out of date

The areas and their modules come from public/data/dossier-<area>.json, so both kinds of file are split and named alike.
"""
import argparse
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SCHEMA = "ppl-plain-shard-v1"


def read_texts(path):
    """The texts of one file, or an error that names the file and the module."""
    doc = json.loads(path.read_text(encoding="utf-8"))
    out = {}
    for mod, text in doc.items():
        pair = {k: text[k].strip() if isinstance(text, dict) and isinstance(text.get(k), str) else "" for k in ("plain", "goal")}
        if not all(pair.values()):
            raise ValueError(f"{mod} needs both plain and goal")
        out[mod] = pair
    return out


def write_source(path, texts):
    """One module per line, sorted, so that a changed text is one changed line."""
    lines = (f"{json.dumps(mod)}: {json.dumps(texts[mod], ensure_ascii=False)}" for mod in sorted(texts))
    path.write_text("{\n" + ",\n".join(lines) + "\n}\n", encoding="utf-8", newline="\n")


def main(argv=None):
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--import", dest="import_dir", type=Path, metavar="DIR", help="take over DIR/out-*.json into plain/ first")
    ap.add_argument("--check", action="store_true", help="only compare")
    ap.add_argument("--source", type=Path, default=ROOT / "plain")
    ap.add_argument("--data", type=Path, default=ROOT / "public" / "data")
    args = ap.parse_args(argv)
    if args.check and args.import_dir:
        ap.error("--check writes nothing, so it can't import")

    areas, area_of = {}, {}
    for shard in sorted(args.data.glob("dossier-*.json")):
        slug = shard.stem.removeprefix("dossier-")
        areas[slug] = json.loads(shard.read_text(encoding="utf-8"))
        area_of.update(dict.fromkeys(areas[slug]["modules"], slug))
    if not areas:
        sys.exit(f"no dossier-*.json in {args.data}")

    sources = {p.stem: p for p in sorted(args.source.glob("*.json"))}
    texts, failed = {}, False
    for path in [*sources.values(), *(sorted(args.import_dir.glob("out-*.json")) if args.import_dir else [])]:
        try:
            texts.update(read_texts(path))
        except ValueError as err:  # also what json raises, for a file that is still being written
            print(f"SKIPPED {path}: {err}", file=sys.stderr)
            if path in sources.values():
                sys.exit(1)  # going on would drop the texts of a whole area
            failed = True

    if args.import_dir:
        args.source.mkdir(exist_ok=True)
        # A text whose module is gone stays in its old file until somebody renames or deletes it.
        home = {mod: slug for slug, path in sources.items() for mod in read_texts(path)}
        by_file = {}
        for mod, text in texts.items():
            by_file.setdefault(area_of.get(mod) or home.get(mod) or "root", {})[mod] = text
        for slug in sources.keys() | by_file.keys():
            path = args.source / f"{slug}.json"
            write_source(path, by_file[slug]) if slug in by_file else path.unlink()

    stale, total = [], 0
    wanted = {}
    for slug, doc in areas.items():
        modules = {mod: [texts[mod]["plain"], texts[mod]["goal"]] for mod in sorted(doc["modules"]) if mod in texts}
        total += len(modules)
        if modules:
            shard = {"schema": SCHEMA, "area": doc["area"], "modules": modules}
            wanted[f"plain-{slug}.json"] = json.dumps(shard, ensure_ascii=False, separators=(",", ":")) + "\n"
    for name in sorted({p.name for p in args.data.glob("plain-*.json")} | wanted.keys()):
        path = args.data / name
        if (path.read_text(encoding="utf-8") if path.exists() else None) == wanted.get(name):
            continue
        stale.append(name)
        if args.check:
            continue
        if name in wanted:
            path.write_text(wanted[name], encoding="utf-8", newline="\n")
        else:
            path.unlink()

    missing = sorted(area_of.keys() - texts.keys())
    gone = sorted(texts.keys() - area_of.keys())
    print(f"{total} of {len(area_of)} modules have a plain text; {len(stale)} files {'out of date' if args.check else 'written'}")
    for title, mods in (("WITHOUT TEXT", missing), ("NO LONGER EXISTS", gone)):
        for mod in mods:
            print(f"{title} {mod}")
    if args.check and stale:
        sys.exit("run python3 scripts/build_plain.py: " + ", ".join(stale))
    return 1 if failed else 0


if __name__ == "__main__":
    sys.exit(main())
