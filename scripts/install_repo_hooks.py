#!/usr/bin/env python3
"""Install the repository's privacy and integrity hooks in local Git config."""

from __future__ import annotations

import os
import subprocess
import sys
from pathlib import Path


REQUIRED_HOOKS = ("pre-commit", "commit-msg", "pre-push")


def repository_root(start: Path | None = None) -> Path | None:
    try:
        result = subprocess.run(
            ["git", "rev-parse", "--show-toplevel"],
            cwd=start or Path.cwd(),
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


def install_hooks(start: Path | None = None) -> tuple[bool, str]:
    root = repository_root(start)
    if root is None:
        return False, "Cannot locate a Git checkout."

    hooks_dir = root / ".githooks"
    if not hooks_dir.is_dir() or hooks_dir.is_symlink():
        return False, "Repository hooks directory is missing or unsafe."
    for name in REQUIRED_HOOKS:
        hook = hooks_dir / name
        if not hook.is_file() or hook.is_symlink() or not os.access(hook, os.X_OK):
            return False, "A required repository hook is missing or not executable."

    try:
        existing = subprocess.run(
            ["git", "config", "--local", "--get", "core.hooksPath"],
            cwd=root,
            check=False,
            capture_output=True,
            timeout=10,
        )
        if existing.returncode == 0:
            configured_path = Path(os.fsdecode(existing.stdout.strip()))
            if not configured_path.is_absolute():
                configured_path = root / configured_path
            try:
                same_hooks = configured_path.resolve() == hooks_dir.resolve()
            except (OSError, RuntimeError):
                same_hooks = False
            if not same_hooks:
                return False, "A different Git hook path is configured; refusing to replace it."
            return True, "Repository hooks are already installed in local Git configuration."
        if existing.returncode != 1:
            return False, "Cannot safely inspect the existing Git hook configuration."

        configured = subprocess.run(
            ["git", "config", "--local", "core.hooksPath", ".githooks"],
            cwd=root,
            check=False,
            capture_output=True,
            timeout=10,
        )
        verified = subprocess.run(
            ["git", "config", "--local", "--get", "core.hooksPath"],
            cwd=root,
            check=False,
            capture_output=True,
            timeout=10,
        )
    except (OSError, subprocess.TimeoutExpired):
        return False, "Cannot configure repository hooks."
    if configured.returncode != 0 or verified.returncode != 0 or verified.stdout.strip() != b".githooks":
        return False, "Cannot verify repository hooks configuration."
    return True, "Repository hooks are installed in local Git configuration."


def main() -> int:
    ok, message = install_hooks()
    print(message, file=sys.stdout if ok else sys.stderr)
    return 0 if ok else 1


if __name__ == "__main__":
    raise SystemExit(main())
