from importlib.util import module_from_spec, spec_from_file_location
from pathlib import Path
import hashlib
import json
import tempfile
import unittest

ROOT = Path(__file__).resolve().parents[1]
SPEC = spec_from_file_location("build_beta_package", ROOT / "scripts" / "build_beta_package.py")
MODULE = module_from_spec(SPEC)
SPEC.loader.exec_module(MODULE)


class BetaBuilderTests(unittest.TestCase):
    def test_next_beta_only_increments_preview_number(self):
        self.assertEqual(MODULE.next_beta("0.10.18-beta.2"), "0.10.18-beta.3")

    def test_package_history_is_complete_and_derived_from_exact_package_bytes(self):
        with tempfile.TemporaryDirectory() as folder:
            root = Path(folder)
            packages = root / "updates" / "packages"
            packages.mkdir(parents=True)
            package = {"formatVersion": 1, "version": "0.10.18-beta.4", "approvedFiles": [], "files": []}
            raw = json.dumps(package).encode()
            (packages / "moondog-0.10.18-beta.4.json").write_bytes(raw)
            MODULE.regenerate_package_history(root)
            history = json.loads((root / "updates" / "package-history.json").read_text())
            self.assertEqual(history["format"], "moondog-package-history")
            self.assertEqual(set(history["versions"]), {package["version"]})
            entry = history["versions"][package["version"]]
            self.assertEqual(entry["sha256"], hashlib.sha256(raw).hexdigest())
            self.assertEqual(entry["channel"], "beta")
            self.assertEqual(entry["version"], package["version"])

    def test_package_history_fails_closed_on_misnamed_or_mismatched_package_identity(self):
        with tempfile.TemporaryDirectory() as folder:
            root = Path(folder)
            packages = root / "updates" / "packages"
            packages.mkdir(parents=True)
            package = {"formatVersion": 1, "version": "0.10.18-beta.5", "approvedFiles": [], "files": []}
            (packages / "moondog-0.10.18-beta.4.json").write_text(json.dumps(package))
            with self.assertRaises(SystemExit):
                MODULE.regenerate_package_history(root)

    def test_three_way_merge_preserves_beta_only_and_reviewed_source_changes(self):
        base = b"a\nbeta-anchor\nx1\nx2\nx3\nsource-anchor\nz\n"
        current = b"a\nbeta-anchor\nbeta-only\nx1\nx2\nx3\nsource-anchor\nz\n"
        candidate = b"a\nbeta-anchor\nx1\nx2\nx3\nsource-anchor changed\nz\n"
        merged = MODULE.merge_text(current, base, candidate, "example.js").decode("utf-8")
        self.assertIn("beta-only", merged)
        self.assertIn("source-anchor changed", merged)
        self.assertNotIn("<<<<<<<", merged)


if __name__ == "__main__":
    unittest.main()
