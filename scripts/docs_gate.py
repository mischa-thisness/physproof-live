#!/usr/bin/env python3
"""Hold the documentation of the PhysProof repositories to rules that a machine can check.

Each repository describes itself in `docs/docs-gate.json`:

  prose      files whose wording and figures are checked
  facts      figures: a name, the shell command that measures it, and patterns that find it in the prose
  citations  (PhysProof) the lock, the bibliography and the manifest to compare
  archive    (PhysProof) the licence of the whole archive, where it is not the one in CITATION.cff
  mutants    deliberate errors that the checks must notice

Commands (`--repo DIR` is the repository to check, by default the current directory):

  check         run every check below; exit 1 on a finding
                  facts      docs/facts.json and the prose agree with fresh measurements
                  claims     strong wording appears only where docs/CLAIMS.md grades it
                  shared     marked blocks equal their source in physproof-live/docs/shared/
                  links      relative links in the prose point to files that exist
                  citations  titles and authors equal what the citation lock resolved
                  archive    .zenodo.json, if there is one, gives the author, title and licence of CITATION.cff
  write         measure the facts, write docs/facts.json, and refresh figures and shared blocks in the prose
  mutants       apply each deliberate error in memory and fail if the checks stay silent
  run-commands  run the bash blocks that follow a `<!-- docs-gate:run -->` line, from the repository's root

Only the Python standard library is used. Facts and README blocks are shell commands that the checked repository
supplies, so run this only on a repository that you trust.
"""

from __future__ import annotations

import argparse
import difflib
import json
import re
import subprocess
import sys
import unicodedata
import urllib.parse
from pathlib import Path

SHARED_DIR = Path(__file__).resolve().parent.parent / "docs" / "shared"
CONFIG = "docs/docs-gate.json"
FACTS = "docs/facts.json"
CLAIMS = "docs/CLAIMS.md"
ARCHIVE = ".zenodo.json"
CITATION = "CITATION.cff"
GRADES = {"proved", "model only", "tested", "simulated", "measured", "planned", "not claimed"}

# Wording that says more than a proof about a model can carry. docs/CLAIMS.md may allow an exact phrase.
STRONG = re.compile(
    r"world['’]?s[- ]first|\bfirst[- ]ever\b"
    r"|\bverified (?:RISC-V |RV64GC |open |custom |bare-metal )*"
    r"(?:silicon|operating systems?|chips?|hardware|processors?|microprocessors?|OS|RTL|microkernel)\b"
    r"|\b(?:actual|real) (?:64-bit |physical |open-source )*(?:silicon|hardware|processors?|microchips?|chips?)\b"
    r"|\b(?:manufacturable|unforgeable|unbreakable|unhackable|tamper-proof|bug-free|signed-off)\b",
    re.I,
)
SHARED_BLOCK = re.compile(r"(<!-- shared:([a-z-]+):start -->\n)(.*?)(<!-- shared:\2:end -->)", re.S)
LINK = re.compile(r"\]\(([^)\s]+)\)")
LOCKED_AUTHORS = 8
# Zenodo takes the version and the date from the GitHub release, so the file must not repeat them.
ARCHIVE_KEYS = {
    "upload_type", "title", "creators", "description", "access_right", "license", "language", "keywords", "related_identifiers",
}
ARCHIVE_OPTIONAL_KEYS = {"communities"}
ARCHIVE_TAGS = {"a", "br", "code", "em", "li", "ol", "p", "strong", "ul"}
RUN_BLOCK = re.compile(r"<!-- docs-gate:run -->\s*\n```bash\n(.*?)```", re.S)


class Repo:
    """A repository whose files can be overlaid with changed text, so that mutants never touch the disk."""

    def __init__(self, root: Path, overlay: dict[str, str] | None = None, measured: dict[str, str] | None = None):
        self.root = root
        self.overlay = overlay or {}
        self.config = json.loads(self.read(CONFIG))
        self._measured = measured

    def read(self, rel: str) -> str:
        return self.overlay[rel] if rel in self.overlay else (self.root / rel).read_text(encoding="utf-8")

    def exists(self, rel: str) -> bool:
        return rel in self.overlay or (self.root / rel).exists()

    def measured(self) -> dict[str, str]:
        if self._measured is None:
            self._measured = {f["name"]: measure(self.root, f) for f in self.config.get("facts", [])}
        return self._measured


def measure(root: Path, fact: dict) -> str:
    run = subprocess.run(["bash", "-euo", "pipefail", "-c", fact["command"]], cwd=root, capture_output=True, text=True)
    value = run.stdout.strip()
    if run.returncode or not value:
        raise SystemExit(f"fact {fact['name']}: the command failed\n{run.stderr.strip()[-800:]}")
    return value


def shown(value: str, like: str) -> str:
    """The value in the style of the text it replaces: 1844 or 1,844."""
    return f"{int(value):,}" if value.isdigit() and ("," in like or (int(value) >= 1000 and len(like) < 4)) else value


def figures(repo: Repo):
    """Yield (file, line, fact, written, current, match) for every figure that a pattern finds."""
    for fact in repo.config.get("facts", []):
        current = repo.measured()[fact["name"]]
        for pattern in fact.get("patterns", []):
            for rel in repo.config["prose"]:
                text = repo.read(rel)
                for m in re.finditer(pattern, text):
                    yield rel, text.count("\n", 0, m.start(1)) + 1, fact["name"], m.group(1), current, m


def check_facts(repo: Repo) -> list[str]:
    found = []
    recorded = json.loads(repo.read(FACTS))["facts"]
    for fact in repo.config.get("facts", []):
        name, now = fact["name"], repo.measured()[fact["name"]]
        if recorded.get(name, {}).get("value") != now:
            found.append(f"{FACTS}: {name} is {recorded.get(name, {}).get('value')}, measured {now}")
    for name in recorded.keys() - {f["name"] for f in repo.config.get("facts", [])}:
        found.append(f"{FACTS}: {name} is not in {CONFIG}")
    seen = set()
    for rel, line, name, written, now, _ in figures(repo):
        seen.add(name)
        if written.replace(",", "") != now:
            found.append(f"{rel}:{line}: {name} is written as {written}, measured {now}")
    for fact in repo.config.get("facts", []):
        if fact.get("patterns") and fact["name"] not in seen:
            found.append(f"{CONFIG}: no pattern of {fact['name']} matches the prose any more")
    return found


def claims_table(repo: Repo) -> list[tuple[str, str, str]]:
    rows = []
    for line in repo.read(CLAIMS).splitlines():
        cells = [c.strip() for c in re.split(r"(?<!\\)\|", line)[1:-1]]
        if len(cells) == 3 and cells[0].startswith("“"):
            rows.append((cells[0].strip("“”"), cells[1], cells[2]))
    return rows


def check_claims(repo: Repo) -> list[str]:
    if not repo.exists(CLAIMS):
        return [f"{CLAIMS} is missing"]
    found, rows = [], claims_table(repo)
    texts = {rel: repo.read(rel) for rel in repo.config["prose"]}
    for phrase, grade, evidence in rows:
        if grade not in GRADES:
            found.append(f"{CLAIMS}: “{phrase}” has the unknown grade “{grade}”")
        if not LINK.search(evidence):
            found.append(f"{CLAIMS}: “{phrase}” links to no evidence")
        lines = [(rel, line) for rel, text in texts.items() for line in text.splitlines() if phrase in line]
        if not lines:
            found.append(f"{CLAIMS}: “{phrase}” is no longer in the prose")
        for rel, line in lines:
            if grade == "model only" and not re.search(r"\bmodel", line, re.I):
                found.append(f"{rel}: “{phrase}” is graded “model only”, but its paragraph does not say “model”")
    for rel, text in texts.items():
        text = SHARED_BLOCK.sub(lambda m: "\n" * m.group(0).count("\n"), text)  # shared blocks quote what not to say
        for number, line in enumerate(text.splitlines(), 1):
            allowed = [(line.find(p), line.find(p) + len(p)) for p, _, _ in rows if p in line]
            for m in STRONG.finditer(line):
                if not any(a <= m.start() and m.end() <= b for a, b in allowed):
                    found.append(f"{rel}:{number}: “{m.group(0)}” is not graded in {CLAIMS}")
    return found


def check_shared(repo: Repo) -> list[str]:
    found = []
    for rel in repo.config["prose"]:
        text = repo.read(rel)
        for m in SHARED_BLOCK.finditer(text):
            source = SHARED_DIR / f"{m.group(2)}.md"
            if not source.exists():
                found.append(f"{rel}: there is no shared text named {m.group(2)}")
            elif m.group(3) != source.read_text(encoding="utf-8"):
                found.append(f"{rel}: the shared text “{m.group(2)}” differs from physproof-live/docs/shared/")
        if text.count("<!-- shared:") != 2 * len(SHARED_BLOCK.findall(text)):
            found.append(f"{rel}: a shared block is not closed")
    return found


def check_links(repo: Repo) -> list[str]:
    found = []
    for rel in [*repo.config["prose"], CLAIMS]:
        if not rel.endswith(".md"):
            continue
        for m in LINK.finditer(repo.read(rel)):
            target = urllib.parse.unquote(m.group(1).strip("<>").split("#")[0])
            if not target or re.match(r"[a-z][a-z0-9+.-]*:|/", target, re.I):
                continue
            path = (repo.root / rel).parent / target
            if not path.exists():
                found.append(f"{rel}: the link to {target} leads nowhere")
    return found


def plain(text: str) -> str:
    """Letters and digits only, without markup, TeX commands, accents or case."""
    text = re.sub(r"<mml:math.*?</mml:math>|<[^>]+>|(?<!\\)\$[^$]*\$", "", text, flags=re.S)
    text = re.sub(r"\\[a-zA-Z]+|[{}\\$]", "", text).translate(str.maketrans({"ß": "ss", "ł": "l", "Ł": "L", "ø": "o", "Ø": "O"}))
    text = unicodedata.normalize("NFKD", text)
    return re.sub(r"[^a-z0-9]+", "", text.lower())


def surname(author: str) -> str:
    author = author.replace("\\ss", "ss")
    author = re.sub(r"\\[\"'`^~=.cvuHk](?:\{([a-zA-Z])\}|([a-zA-Z]))", r"\1\2", author)
    if "," in author:
        return plain(author.split(",")[0].split()[-1])
    return plain(author.split()[-1])


def bib_entries(text: str) -> dict[str, dict[str, str]]:
    entries = {}
    for m in re.finditer(r"^@\w+\{([^,\s]+),(.*?)^\}", text, re.S | re.M):
        fields = {}
        for f in re.finditer(r"^\s*(\w+)\s*=\s*(\{.*?\}|\".*?\"|\d+)\s*,?\s*$", m.group(2), re.S | re.M):
            fields[f.group(1).lower()] = re.sub(r"\s+", " ", f.group(2)[1:-1])
        entries[m.group(1)] = fields
    return entries


def compare_paper(where: str, title: str, authors: list[str], resolved: dict) -> list[str]:
    found = []
    a, b = plain(title), plain(resolved.get("title") or "")
    # Published and preprint titles differ in a word or a subtitle. A wrong title differs almost everywhere.
    if a and b and a not in b and b not in a and difflib.SequenceMatcher(None, a, b, autojunk=False).ratio() < 0.85:
        found.append(f"{where}: the title is “{title}”, the lock has “{resolved['title']}”")
    named = [x for x in authors if x != "others" and "collaboration" not in x.lower()]
    locked = [x for x in resolved.get("authors") or [] if len(plain(x)) > 1 and "collaboration" not in x.lower()]
    if not named or not locked:
        return found
    ours, theirs = {surname(x) for x in named}, plain(" ".join(locked))
    # The lock keeps at most LOCKED_AUTHORS names, so with a longer list only the first author must be among them.
    expected = named if len(resolved["authors"]) < LOCKED_AUTHORS else named[:1]
    found += [f"{where}: “{x}” is not an author in the lock" for x in expected if surname(x) not in theirs]
    if "others" not in authors:
        found += [f"{where}: the author “{x}” is missing" for x in locked if not any(o and o in plain(x) for o in ours)]
    return found


def check_citations(repo: Repo) -> list[str]:
    spec = repo.config.get("citations")
    if not spec:
        return []
    found = []
    lock = json.loads(repo.read(spec["lock"]))["entries"]
    accepted = spec.get("accepted", {})
    bib = bib_entries(repo.read(spec["bibliography"]))
    for entry in lock.values():
        if entry.get("status") != "verified":
            continue
        for key in entry.get("bib_keys", []):
            if key in bib and key not in accepted:
                authors = [x.strip() for x in re.split(r"\s+and\s+", bib[key].get("author", "")) if x.strip()]
                found += compare_paper(f"{spec['bibliography']}: {key}", bib[key].get("title", ""), authors, entry["resolved"])
    manifest = repo.read(spec["manifest"])
    for m in re.finditer(r"- title: (.+)\n\s+authors: \[(.*)\]\n\s+id: \"(\w+):(.+)\"", manifest):
        entry = lock.get(f"{m.group(3).lower()}:{m.group(4).lower()}")
        if entry and entry.get("status") == "verified" and m.group(4) not in accepted:
            authors = [x.strip() for x in m.group(2).split(",")]
            found += compare_paper(f"{spec['manifest']}: {m.group(4)}", m.group(1).strip('"'), authors, entry["resolved"])
    return found


def citation(text: str) -> tuple[str, str, list[dict[str, str]]]:
    """The title, the licence and the authors of a CITATION.cff, the authors in the form that Zenodo reads."""
    def value(key: str) -> str:
        m = re.search(rf'^{key}: *"?(.*?)"? *$', text, re.M)
        return m.group(1) if m else ""
    block = re.search(r"^authors:\n(.*?)(?=^\S|\Z)", text, re.S | re.M)
    authors = []
    for item in re.split(r"^  - ", block.group(1) if block else "", flags=re.M)[1:]:
        f = dict(re.findall(r'^ *([a-z-]+): *"?(.*?)"? *$', item, re.M))
        author = {"name": ", ".join(f[k] for k in ("family-names", "given-names") if f.get(k)) or f.get("name", "")}
        if f.get("orcid"):
            author["orcid"] = f["orcid"].rsplit("/", 1)[-1]
        authors.append(author)
    return value("title"), value("license"), authors


def is_orcid(text: str) -> bool:
    """The last character of an ORCID iD is a checksum of the others (ISO 7064 MOD 11-2)."""
    if not re.fullmatch(r"\d{4}-\d{4}-\d{4}-\d{3}[\dX]", text):
        return False
    total = 0
    for digit in text.replace("-", "")[:-1]:
        total = (total + int(digit)) * 2
    return "0123456789X"[(12 - total % 11) % 11] == text[-1]


def check_archive(repo: Repo) -> list[str]:
    """A GitHub release becomes a permanent record on Zenodo. With .zenodo.json, Zenodo ignores CITATION.cff."""
    if not repo.exists(ARCHIVE):
        return []
    text = repo.read(ARCHIVE)
    try:
        data = json.loads(text)
    except json.JSONDecodeError as error:
        return [f"{ARCHIVE}: not valid JSON: {error}"]
    title, licence, authors = citation(repo.read(CITATION))
    about = data.get("description", "")
    found = [f"{ARCHIVE}: {key} is missing" for key in sorted(ARCHIVE_KEYS - data.keys())]
    found += [f"{ARCHIVE}: {key} is not expected here" for key in sorted(data.keys() - ARCHIVE_KEYS - ARCHIVE_OPTIONAL_KEYS)]
    if "communities" in data:
        comms = data["communities"]
        if not isinstance(comms, list) or not comms or not all(
            isinstance(c, dict) and set(c.keys()) == {"identifier"} and isinstance(c["identifier"], str) and bool(re.fullmatch(r"[a-z0-9][a-z0-9-]*", c["identifier"]))
            for c in comms
        ):
            found.append(f"{ARCHIVE}: communities must be a non-empty list of {{\"identifier\": \"slug\"}} entries")
    if data.get("title") != title:
        found.append(f"{ARCHIVE}: the title is “{data.get('title')}”, {CITATION} has “{title}”")
    if not authors or data.get("creators") != authors:
        found.append(f"{ARCHIVE}: the creators are {data.get('creators')}, {CITATION} has {authors}")
    found += [f"{ARCHIVE}: {a['orcid']} is not an ORCID iD" for a in authors if "orcid" in a and not is_orcid(a["orcid"])]
    # Zenodo takes one licence for the whole archive. Where files of others need another one than ours, the config names it.
    whole = repo.config.get("archive", {}).get("license", licence.lower())
    if data.get("license") != whole:
        found.append(f"{ARCHIVE}: the licence is {data.get('license')}, expected {whole}")
    if whole != licence.lower() and licence.replace("-", " ") not in about:
        found.append(f"{ARCHIVE}: the description does not name {licence}, the licence of our own files")
    if re.search(r"[\w.+-]+@[\w-]+\.\w", text):
        found.append(f"{ARCHIVE}: an email address would become public for good")
    for tag in sorted(set(re.findall(r"</?([a-z0-9]+)", about)) - ARCHIVE_TAGS):
        found.append(f"{ARCHIVE}: <{tag}> is not among the tags that this check allows")
    return found


CHECKS = {
    "facts": check_facts,
    "claims": check_claims,
    "shared": check_shared,
    "links": check_links,
    "citations": check_citations,
    "archive": check_archive,
}


def run_checks(repo: Repo) -> list[str]:
    return [f"{name}: {finding}" for name, check in CHECKS.items() for finding in check(repo)]


def write(repo: Repo) -> None:
    commit = subprocess.run(["git", "rev-parse", "HEAD"], cwd=repo.root, capture_output=True, text=True).stdout.strip()
    facts = {f["name"]: {"value": repo.measured()[f["name"]], "command": f["command"]} for f in repo.config.get("facts", [])}
    path = repo.root / FACTS
    old = json.loads(path.read_text(encoding="utf-8")) if path.exists() else {}
    if old.get("facts") != facts:
        doc = {"note": "Written by physproof-live/scripts/docs_gate.py. Do not edit.", "measured_on_top_of": commit, "facts": facts}
        path.write_text(json.dumps(doc, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
        print(f"wrote {FACTS}")
    changes: dict[str, set] = {}
    for rel, _, _, written, now, m in figures(repo):
        if written.replace(",", "") != now:
            changes.setdefault(rel, set()).add((m.start(1), m.end(1), shown(now, written)))
    for rel in repo.config["prose"]:
        text = before = repo.read(rel)
        for start, end, new in sorted(changes.get(rel, ()), reverse=True):
            text = text[:start] + new + text[end:]
        text = SHARED_BLOCK.sub(
            lambda m: m.group(1) + (SHARED_DIR / f"{m.group(2)}.md").read_text(encoding="utf-8") + m.group(4), text
        )
        if text != before:
            (repo.root / rel).write_text(text, encoding="utf-8", newline="\n")
            print(f"updated {rel}")


def fill(text: str, facts: dict[str, str]) -> str:
    """Put current figures into a mutant, so that it survives a change of the figure: {{name}} or, with commas, {{name,}}."""
    def value(match: re.Match) -> str:
        current = facts[match.group(1)]
        return f"{int(current):,}" if match.group(2) else current
    return re.sub(r"\{\{(\w+)(,?)\}\}", value, text)


def run_mutants(repo: Repo) -> int:
    clean = set(run_checks(repo))
    survived = 0
    for mutant in repo.config.get("mutants", []):
        text = repo.read(mutant["file"])
        find = fill(mutant["find"], repo.measured())
        if find not in text:
            print(f"STALE     {mutant['name']}: the text to change is not in {mutant['file']}")
            survived += 1
            continue
        changed = Repo(repo.root, {mutant["file"]: text.replace(find, mutant["replace"], 1)}, repo.measured())
        new = [f for f in run_checks(changed) if f not in clean]
        caught = any(f.startswith(mutant["check"] + ":") for f in new)
        survived += not caught
        print(f"{'caught' if caught else 'SURVIVED':<9} {mutant['name']}")
    print(f"{len(repo.config.get('mutants', [])) - survived} of {len(repo.config.get('mutants', []))} documentation mutants caught")
    return 1 if survived or not repo.config.get("mutants") else 0


def run_commands(repo: Repo) -> int:
    failed = ran = 0
    for rel in repo.config["prose"]:
        if not rel.endswith(".md"):
            continue
        for m in RUN_BLOCK.finditer(repo.read(rel)):
            ran += 1
            print(f"--- {rel}\n{m.group(1)}", flush=True)
            code = subprocess.run(["bash", "-euo", "pipefail", "-c", m.group(1)], cwd=repo.root).returncode
            failed += code != 0
            print(f"--- exit {code}", flush=True)
    print(f"{ran - failed} of {ran} documented command blocks ran")
    return 1 if failed or not ran else 0


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("command", choices=["check", "write", "mutants", "run-commands"])
    parser.add_argument("--repo", type=Path, default=Path.cwd())
    args = parser.parse_args()
    repo = Repo(args.repo.resolve())
    if args.command == "write":
        write(repo)
        return 0
    if args.command == "mutants":
        return run_mutants(repo)
    if args.command == "run-commands":
        return run_commands(repo)
    findings = run_checks(repo)
    print("\n".join(findings) if findings else f"docs_gate: {', '.join(CHECKS)} pass for {repo.root.name}")
    return 1 if findings else 0


if __name__ == "__main__":
    sys.exit(main())
