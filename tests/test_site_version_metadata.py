"""Tests for the authority metadata emitted into the public Pages artifact."""

from __future__ import annotations

import json
import sys
import tempfile
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts"))
from write_site_version import write_site_version


class SiteVersionMetadataTests(unittest.TestCase):
    def test_writes_exact_main_and_stable_authority(self) -> None:
        main_sha = "a" * 40
        with tempfile.TemporaryDirectory() as temporary:
            site_dir = Path(temporary)
            path = write_site_version(site_dir, main_sha, "0.10.17")
            self.assertEqual(
                json.loads(path.read_text(encoding="utf-8")),
                {"mainSha": main_sha, "stableVersion": "0.10.17"},
            )
            self.assertEqual(list(site_dir.glob(".site-version.*.tmp")), [])

    def test_rejects_untrusted_main_sha_or_non_stable_version(self) -> None:
        with tempfile.TemporaryDirectory() as temporary:
            site_dir = Path(temporary)
            for main_sha, version in (("not-a-commit", "0.10.17"), ("a" * 40, "0.10.18-beta.459")):
                with self.subTest(main_sha=main_sha, version=version):
                    with self.assertRaises(ValueError):
                        write_site_version(site_dir, main_sha, version)
            self.assertFalse((site_dir / "site-version.json").exists())

    def test_refuses_to_create_or_write_outside_the_staging_directory(self) -> None:
        with tempfile.TemporaryDirectory() as temporary:
            missing = Path(temporary) / "missing"
            with self.assertRaises(ValueError):
                write_site_version(missing, "a" * 40, "0.10.17")
            self.assertFalse(missing.exists())


if __name__ == "__main__":
    unittest.main()
