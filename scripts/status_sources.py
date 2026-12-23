"""Readings that the status scripts share: each figure is counted or read in the file that defines it.

There are no default values here. A figure that can't be found raises `SourceMissing`, and the script that asked for it
either stops or leaves the figure out.
"""
from __future__ import annotations

import ast
import re
from pathlib import Path
from typing import Any


class SourceMissing(Exception):
    """The file that defines a figure is not there, or does not contain it any more."""


def read(path: Path) -> str:
    try:
        return path.read_text(encoding="utf-8-sig")
    except OSError as err:
        raise SourceMissing(f"{path.name} can't be read ({err.strerror})") from None


def matches(path: Path, pattern: str) -> list[str]:
    """Every match of `pattern` in the file. No match at all means that the file has changed its form."""
    found = re.findall(pattern, read(path), re.M)
    if not found:
        raise SourceMissing(f"{path.name} contains nothing like /{pattern}/")
    return found


def python_constant(path: Path, name: str) -> Any:
    """The value of a constant in a Python file. The file is parsed and not run."""
    for node in ast.parse(read(path)).body:
        targets = node.targets if isinstance(node, ast.Assign) else [node.target] if isinstance(node, ast.AnnAssign) else []
        if any(isinstance(target, ast.Name) and target.id == name for target in targets):
            return ast.literal_eval(node.value)
    raise SourceMissing(f"{path.name} does not define {name}")


def proved_mutants(system_dir: Path) -> dict[str, int]:
    """The mutants that Lean theorems in physproof-system refute: wrong CMOS cells and forged LRAT proofs."""
    silicon = system_dir / "silicon" / "PhysProofSoC"
    return {
        "cmos": len(set(matches(silicon / "CmosMutants0.lean", r"^theorem (mutantC\d+)_\w+_killed\b"))),
        "lrat": len(set(matches(silicon / "Lrat0.lean", r"^theorem (mutantL\d+)_\w+_killed\b"))),
    }
