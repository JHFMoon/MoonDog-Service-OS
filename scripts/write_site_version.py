#!/usr/bin/env python3
"""Write the exact-main authority metadata required by public PWA proofs."""

from __future__ import annotations

import argparse
import json
import os
import re
import tempfile
from pathlib import Path


MAIN_SHA = re.compile(r"[0-9a-f]{40}\Z")
STABLE_VERSION = re.compile(r"\d+\.\d+\.\d+\Z")


def write_site_version(site_dir: Path, main_sha: str, stable_version: str) -> Path:
    """Atomically write Pages metadata after validating both release authorities."""
    if not MAIN_SHA.fullmatch(main_sha):
        raise ValueError("main SHA must be a full lowercase Git commit ID")
    if not STABLE_VERSION.fullmatch(stable_version):
        raise ValueError("Stable version must be a formal x.y.z release")
    if not site_dir.is_dir():
        raise ValueError("Pages staging directory must already exist")

    target = site_dir / "site-version.json"
    payload = {"mainSha": main_sha, "stableVersion": stable_version}
    temporary: Path | None = None
    try:
        with tempfile.NamedTemporaryFile(
            mode="w", encoding="utf-8", dir=site_dir,
            prefix=".site-version.", suffix=".tmp", delete=False,
        ) as output:
            json.dump(payload, output, indent=2)
            output.write("\n")
            temporary = Path(output.name)
        os.replace(temporary, target)
    finally:
        if temporary is not None:
            temporary.unlink(missing_ok=True)
    return target


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--site-dir", type=Path, required=True)
    parser.add_argument("--main-sha", required=True)
    parser.add_argument("--stable-version", required=True)
    args = parser.parse_args()
    write_site_version(args.site_dir, args.main_sha, args.stable_version)


if __name__ == "__main__":
    main()
