#!/usr/bin/env python3
"""Download JuliaMono v0.63.2 Regular TTF and subset strictly to Lean 4 / PhysProof
non-ASCII math Unicode codepoints (Tier-1 BMP + Tier-2 SMP) into WOFF2 shards
via `uvx --from fonttools[woff] pyftsubset`.
"""
from __future__ import annotations

import json
import subprocess
import tempfile
import urllib.request
from pathlib import Path

JULIAMONO_TTF_URL = (
    "https://github.com/cormullion/juliamono/raw/v0.63.2/webfonts/JuliaMono-Regular.ttf"
)
JULIAMONO_RELEASE_URL = (
    "https://github.com/cormullion/juliamono/releases/download/v0.63.2/JuliaMono.tar.gz"
)

# Core Lean 4 / Mathlib symbols guaranteed in Tier-1 even if not yet in a module desc
CORE_LEAN_BMP = [
    *range(0x0391, 0x03AA),  # Greek Upper
    *range(0x03B1, 0x03CA),  # Greek Lower
    0x00AC, 0x00B1, 0x00B2, 0x00B3, 0x00B7, 0x00B9, 0x00D7, 0x00F7,
    *range(0x2070, 0x209D),  # Super/subscripts
    *range(0x2100, 0x2150),  # Letterlike / Blackboard bold (ℕ ℤ ℚ ℝ ℂ ℍ)
    *range(0x2190, 0x21FF),  # Arrows (→ ← ↔ ↦ ⇒ ⇔)
    *range(0x2200, 0x2300),  # Math operators (∀ ∃ ∈ ∉ ∅ ∑ ∏ √ ∞ ∧ ∨ ∫ ≈ ≠ ≤ ≥ ⊂ ⊆ ⊕ ⊗ ⊢ ⊨ ∎)
    *range(0x27C0, 0x27FF),  # Misc Math A & Supplemental Arrows A (⟨ ⟩ ⟦ ⟧ ⟶)
    *range(0x2980, 0x2999),  # Misc Math B brackets
    0x2014, 0x2013, 0x2022, 0x2026, 0x2016, 0x2713, 0x2717, 0x25A0, 0x25CF,
]


def compress_ranges(codepoints: list[int]) -> str:
    cps = sorted(set(codepoints))
    if not cps:
        return ""
    ranges: list[str] = []
    start = prev = cps[0]
    for cp in cps[1:]:
        if cp == prev + 1:
            prev = cp
        else:
            ranges.append(f"U+{start:04X}" if start == prev else f"U+{start:04X}-{prev:04X}")
            start = prev = cp
    ranges.append(f"U+{start:04X}" if start == prev else f"U+{start:04X}-{prev:04X}")
    return ", ".join(ranges)


def fetch_juliamono_ttf(dest: Path) -> Path:
    try:
        req = urllib.request.Request(JULIAMONO_TTF_URL, headers={"User-Agent": "physproof-live"})
        with urllib.request.urlopen(req, timeout=20) as r:
            dest.write_bytes(r.read())
        if dest.stat().st_size > 1_000_000:
            return dest
    except Exception:
        pass
    # Fallback: release tarball
    import tarfile

    tar_path = dest.parent / "JuliaMono.tar.gz"
    req = urllib.request.Request(JULIAMONO_RELEASE_URL, headers={"User-Agent": "physproof-live"})
    with urllib.request.urlopen(req, timeout=30) as r:
        tar_path.write_bytes(r.read())
    with tarfile.open(tar_path, "r:gz") as tf:
        for member in tf.getmembers():
            if member.name.endswith("JuliaMono-Regular.ttf"):
                f = tf.extractfile(member)
                assert f is not None
                dest.write_bytes(f.read())
                return dest
    raise RuntimeError("JuliaMono-Regular.ttf not found in release tarball")


def main() -> None:
    import argparse

    parser = argparse.ArgumentParser()
    parser.add_argument("--unicode-json", help="Optional unicode-codepoints.json from extract_physproof.py")
    parser.add_argument(
        "--out-dir",
        default=str(Path(__file__).resolve().parent.parent / "public" / "fonts"),
    )
    args = parser.parse_args()

    bmp_set = set(CORE_LEAN_BMP)
    smp_set = set(range(0x1D400, 0x1D800))  # fallback full SMP math if no json
    if args.unicode_json and Path(args.unicode_json).exists():
        data = json.loads(Path(args.unicode_json).read_text(encoding="utf-8"))
        for cp in data.get("bmp", []):
            bmp_set.add(int(cp[2:], 16))
        smp_list = [int(cp[2:], 16) for cp in data.get("smp", [])]
        if smp_list:
            smp_set = set(smp_list)

    out_dir = Path(args.out_dir).resolve()
    out_dir.mkdir(parents=True, exist_ok=True)

    with tempfile.TemporaryDirectory() as tmp:
        ttf_path = fetch_juliamono_ttf(Path(tmp) / "JuliaMono-Regular.ttf")
        print(f"Downloaded JuliaMono-Regular.ttf ({ttf_path.stat().st_size:,} B)")

        bmp_unicodes = compress_ranges(sorted(bmp_set))
        smp_unicodes = compress_ranges(sorted(smp_set))

        bmp_out = out_dir / "juliamono-lean-bmp.woff2"
        smp_out = out_dir / "juliamono-lean-smp.woff2"

        for label, urange, out_file in [
            ("BMP", bmp_unicodes, bmp_out),
            ("SMP", smp_unicodes, smp_out),
        ]:
            cmd = [
                "uvx",
                "--from",
                "fonttools[woff]",
                "pyftsubset",
                str(ttf_path),
                f"--unicodes={urange.replace(' ', '')}",
                "--flavor=woff2",
                "--layout-features=*",
                "--no-hinting",
                "--desubroutinize",
                f"--output-file={out_file}",
            ]
            subprocess.check_call(cmd)
            print(f"Built {label} shard: {out_file.name} ({out_file.stat().st_size:,} B)")

        manifest = {
            "source": "JuliaMono v0.63.2 (SIL Open Font License 1.1)",
            "bmp_bytes": bmp_out.stat().st_size,
            "bmp_unicode_range": bmp_unicodes,
            "smp_bytes": smp_out.stat().st_size,
            "smp_unicode_range": smp_unicodes,
        }
        (out_dir / "font-manifest.json").write_text(json.dumps(manifest, indent=2), encoding="utf-8")
        print("BMP unicode-range:", bmp_unicodes[:160], "...")
        print("SMP unicode-range:", smp_unicodes)


if __name__ == "__main__":
    main()
