from __future__ import annotations

import subprocess
import sys
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch


ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))

from scripts import verify_repo_write as guard  # noqa: E402


def completed(returncode: int = 0, stdout: bytes = b"", stderr: bytes = b"") -> subprocess.CompletedProcess[bytes]:
    return subprocess.CompletedProcess(["git"], returncode, stdout, stderr)


class GitIdentitySafeguardTests(unittest.TestCase):
    def test_github_no_reply_identity_must_match_authenticated_login(self) -> None:
        self.assertTrue(
            guard.validate_identity_emails(
                "123+synthetic-user@users.noreply.github.com",
                "synthetic-user@users.noreply.github.com",
                "synthetic-user",
            )
        )
        self.assertFalse(
            guard.validate_identity_emails(
                "other-user@users.noreply.github.com",
                "synthetic-user@users.noreply.github.com",
                "synthetic-user",
            )
        )

    def test_public_commit_identity_rejects_non_github_address(self) -> None:
        private_address = "synthetic" + "@example.invalid"
        self.assertFalse(guard.is_safe_public_identity("synthetic-user", private_address))

    def test_push_rejects_non_privacy_safe_outgoing_metadata_without_echoing_it(self) -> None:
        private_address = "synthetic" + "@example.invalid"
        commit_record = (
            "\x1eSynthetic Author\0" + private_address + "\0"
            "Synthetic Committer\0" + private_address + "\n"
        ).encode()
        update = guard.PushUpdate(
            "refs/heads/synthetic", "1" * 40, "refs/heads/synthetic", "2" * 40
        )
        with patch.object(guard, "run_git", side_effect=[completed(), completed(stdout=commit_record)]):
            ok, message = guard.inspect_push_updates([update])
        self.assertFalse(ok)
        self.assertIn("privacy-safe GitHub identities", message)
        self.assertNotIn(private_address, message)

    def test_push_accepts_synthetic_privacy_safe_fast_forward(self) -> None:
        commit_record = (
            "\x1esynthetic-user\0synthetic-user@users.noreply.github.com\0"
            "synthetic-user\0synthetic-user@users.noreply.github.com\n"
        ).encode()
        update = guard.PushUpdate(
            "refs/heads/synthetic", "1" * 40, "refs/heads/synthetic", "2" * 40
        )
        with (
            patch.object(guard, "run_git", side_effect=[completed(), completed(stdout=commit_record)]),
            patch.object(guard, "changed_paths", return_value=([], None)),
            patch.object(guard, "contains_ignored_paths", return_value=False),
            patch.object(guard, "check_patch_whitespace", return_value=True),
            patch.object(guard, "run_public_delta_scan", return_value=True),
        ):
            ok, message = guard.inspect_push_updates([update])
        self.assertTrue(ok, message)

    def test_push_rejects_tag_and_remote_deletion(self) -> None:
        tag = guard.PushUpdate("refs/tags/v0.0.0", "1" * 40, "refs/tags/v0.0.0", "2" * 40)
        deletion = guard.PushUpdate("(delete)", "0" * 40, "refs/heads/synthetic", "2" * 40)
        self.assertFalse(guard.inspect_push_updates([tag])[0])
        self.assertFalse(guard.inspect_push_updates([deletion])[0])

    def test_malformed_push_update_fails_closed(self) -> None:
        updates, error = guard.parse_push_updates("refs/heads/synthetic 123 refs/heads/synthetic\n")
        self.assertEqual(updates, [])
        self.assertIsNotNone(error)


class HookInstallerTests(unittest.TestCase):
    def make_checkout(self, root: Path) -> None:
        subprocess.run(["git", "init", "--quiet", str(root)], check=True)
        hooks = root / ".githooks"
        hooks.mkdir()
        for name in ("pre-commit", "commit-msg", "pre-push"):
            path = hooks / name
            path.write_text("#!/bin/sh\nexit 0\n", encoding="utf-8")
            path.chmod(0o755)

    def run_installer(self, root: Path) -> subprocess.CompletedProcess[str]:
        return subprocess.run(
            [sys.executable, str(ROOT / "scripts" / "install_repo_hooks.py")],
            cwd=root,
            check=False,
            capture_output=True,
            text=True,
            timeout=10,
        )

    def test_installer_sets_local_hooks_path(self) -> None:
        with tempfile.TemporaryDirectory(prefix="moondog-hooks-install-") as directory:
            root = Path(directory)
            self.make_checkout(root)
            result = self.run_installer(root)
            self.assertEqual(result.returncode, 0, result.stderr)
            configured = subprocess.run(
                ["git", "-C", str(root), "config", "--local", "--get", "core.hooksPath"],
                check=True,
                capture_output=True,
                text=True,
            )
            self.assertEqual(configured.stdout.strip(), ".githooks")

    def test_installer_preserves_custom_hooks_path(self) -> None:
        with tempfile.TemporaryDirectory(prefix="moondog-hooks-custom-") as directory:
            root = Path(directory)
            self.make_checkout(root)
            subprocess.run(
                ["git", "-C", str(root), "config", "--local", "core.hooksPath", ".custom-hooks"],
                check=True,
            )
            result = self.run_installer(root)
            self.assertNotEqual(result.returncode, 0)
            self.assertNotIn(str(root), result.stderr)
            configured = subprocess.run(
                ["git", "-C", str(root), "config", "--local", "--get", "core.hooksPath"],
                check=True,
                capture_output=True,
                text=True,
            )
            self.assertEqual(configured.stdout.strip(), ".custom-hooks")

    def test_installer_fails_when_hook_is_not_executable(self) -> None:
        with tempfile.TemporaryDirectory(prefix="moondog-hooks-incomplete-") as directory:
            root = Path(directory)
            self.make_checkout(root)
            (root / ".githooks" / "pre-push").chmod(0o644)
            result = self.run_installer(root)
            self.assertNotEqual(result.returncode, 0)
            self.assertIn("missing or not executable", result.stderr)
            unset = subprocess.run(
                ["git", "-C", str(root), "config", "--local", "--get", "core.hooksPath"],
                check=False,
                capture_output=True,
            )
            self.assertNotEqual(unset.returncode, 0)


if __name__ == "__main__":
    unittest.main()
