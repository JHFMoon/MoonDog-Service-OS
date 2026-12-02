#!/usr/bin/env python3
"""Enable the repository's privacy preflight hooks without replacing custom hooks."""

from __future__ import annotations

import subprocess
import sys
from pathlib import Path


REQUIRED_HOOKS = ("pre-commit", "commit-msg", "pre-push")


def git(root: Path, *args: str) -> subprocess.CompletedProcess[str]:
    try:
        return subprocess.run(
            ["git", *args], cwd=root, check=False, capture_output=True, text=True, timeout=10
        )
    except (OSError, subprocess.TimeoutExpired):
        return subprocess.CompletedProcess(["git", *args], 1, "", "")


def repository_root() -> Path | None:
    try:
        result = subprocess.run(
            ["git", "rev-parse", "--show-toplevel"],
            check=False,
            capture_output=True,
            text=True,
            timeout=10,
        )
    except (OSError, subprocess.TimeoutExpired):
        return None
    if result.returncode != 0:
        return None
    return Path(result.stdout.strip()).resolve()


def install(root: Path) -> tuple[bool, str]:
    hooks_dir = root / ".githooks"
    for hook in REQUIRED_HOOKS:
        path = hooks_dir / hook
        if not path.is_file() or not path.stat().st_mode & 0o111:
            return False, "Required repository privacy hooks are missing or not executable."

    existing = git(root, "config", "--get", "core.hooksPath")
    if existing.returncode == 0:
        if existing.stdout.strip() == ".githooks":
            return True, "Repository privacy hooks are already enabled."
        return False, "A different Git hook path is configured; inspect it before changing hook configuration."
    if existing.returncode != 1:
        return False, "Cannot safely inspect the current Git hook configuration."

    configured = git(root, "config", "--local", "core.hooksPath", ".githooks")
    if configured.returncode != 0:
        return False, "Cannot enable the repository privacy hooks."
    return True, "Repository privacy hooks enabled for this checkout."


def main() -> int:
    root = repository_root()
    if root is None:
        print("Run this command from inside a Git checkout.", file=sys.stderr)
        return 1
    ok, message = install(root)
    print(message, file=sys.stderr if not ok else sys.stdout)
    return 0 if ok else 1


if __name__ == "__main__":
    raise SystemExit(main())
