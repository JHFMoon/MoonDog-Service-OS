#!/usr/bin/env python3
"""Install the tracked repository hooks into this checkout's local Git config."""

from __future__ import annotations

import subprocess
import sys
from pathlib import Path


def main() -> int:
    root_result = subprocess.run(
        ["git", "rev-parse", "--show-toplevel"],
        check=False,
        capture_output=True,
        text=True,
    )
    if root_result.returncode != 0:
        print("Run this installer from a MoonDog Git checkout.", file=sys.stderr)
        return 1
    root = Path(root_result.stdout.strip()).resolve()
    hooks = root / ".githooks"
    required = (hooks / "pre-commit", hooks / "commit-msg", hooks / "pre-push")
    if any(not path.is_file() or not path.stat().st_mode & 0o111 for path in required):
        print("The tracked repository hooks are missing or not executable.", file=sys.stderr)
        return 1
    configured = subprocess.run(
        ["git", "config", "--get", "core.hooksPath"],
        cwd=root,
        check=False,
        capture_output=True,
        text=True,
    )
    if configured.returncode == 0:
        configured_path = Path(configured.stdout.strip())
        if not configured_path.is_absolute():
            configured_path = root / configured_path
        if configured_path.resolve() == hooks.resolve():
            print("Repository privacy hooks are already enabled.")
            return 0
        print("A different Git hook path is configured; refusing to replace it.", file=sys.stderr)
        return 1
    if configured.returncode != 1:
        print("Could not safely inspect the existing Git hook configuration.", file=sys.stderr)
        return 1
    result = subprocess.run(
        ["git", "config", "--local", "core.hooksPath", ".githooks"],
        cwd=root,
        check=False,
        capture_output=True,
        text=True,
    )
    if result.returncode != 0:
        print("Could not install repository hooks in this checkout.", file=sys.stderr)
        return 1
    print("Installed repository privacy hooks for this checkout.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
