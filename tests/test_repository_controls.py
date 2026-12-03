#!/usr/bin/env python3
"""Focused tests for repository identity checks and hook installation."""

from __future__ import annotations

import os
import subprocess
import sys
import tempfile
import unittest
from contextlib import redirect_stderr
from io import StringIO
from pathlib import Path
from unittest.mock import patch


ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "scripts"))

import install_repo_hooks
import verify_repo_write


class IdentityControlTests(unittest.TestCase):
    def test_current_author_and_committer_must_match_authenticated_account(self) -> None:
        safe = ("JHFMoon", "12345+JHFMoon@users.noreply.github.com")
        with (
            patch.object(verify_repo_write, "authenticated_github_login", return_value="JHFMoon"),
            patch.object(verify_repo_write, "current_git_identities", return_value=(safe, safe)),
        ):
            self.assertEqual(verify_repo_write.check_current_identity(), (True, ""))

        mismatched_email = "person" + "@" + "example.invalid"
        mismatched = ("JHFMoon", mismatched_email)
        with (
            patch.object(verify_repo_write, "authenticated_github_login", return_value="JHFMoon"),
            patch.object(verify_repo_write, "current_git_identities", return_value=(safe, mismatched)),
        ):
            ok, message = verify_repo_write.check_current_identity()
        self.assertFalse(ok)
        self.assertNotIn("example.invalid", message)

    def test_no_reply_identity_is_bound_to_authenticated_login(self) -> None:
        self.assertTrue(verify_repo_write.no_reply_matches_login("12345+JHFMoon@users.noreply.github.com", "JHFMoon"))
        self.assertFalse(verify_repo_write.no_reply_matches_login("12345+JHFMoon@users.noreply.github.com", "OtherAccount"))
        synthetic_external_email = "person" + "@" + "example.invalid"
        self.assertFalse(verify_repo_write.no_reply_matches_login(synthetic_external_email, "JHFMoon"))

    def test_commit_message_and_push_entrypoints_fail_closed_before_scanning(self) -> None:
        with (
            patch.object(verify_repo_write, "check_current_identity", return_value=(False, "identity check failed")),
            patch.object(verify_repo_write, "staged_paths") as staged_paths,
            patch.object(verify_repo_write, "run_public_delta_scan") as public_scan,
            patch.object(verify_repo_write, "inspect_push_updates") as push_inspection,
            redirect_stderr(StringIO()),
        ):
            self.assertEqual(verify_repo_write.run_commit_check(), 1)
            self.assertEqual(verify_repo_write.run_commit_message_check("synthetic-message.txt"), 1)
            self.assertEqual(verify_repo_write.run_push_check(""), 1)

        staged_paths.assert_not_called()
        public_scan.assert_not_called()
        push_inspection.assert_not_called()

    def test_pre_push_scans_public_remote_ref_names_without_echoing_findings(self) -> None:
        synthetic_ref = "refs/heads/synthetic" + "@" + "example.invalid"
        update = f"refs/heads/topic {'a' * 40} {synthetic_ref} {'0' * 40}\n"
        diagnostic = StringIO()
        with (
            patch.object(verify_repo_write, "check_current_identity", return_value=(True, "")),
            patch.object(verify_repo_write, "inspect_push_updates") as inspect,
            redirect_stderr(diagnostic),
        ):
            result = verify_repo_write.run_push_check(update)

        self.assertEqual(result, 1)
        inspect.assert_not_called()
        self.assertIn("remote ref names", diagnostic.getvalue())
        self.assertNotIn("example.invalid", diagnostic.getvalue())

    def test_pre_push_allows_a_synthetic_safe_remote_ref(self) -> None:
        update = f"refs/heads/topic {'a' * 40} refs/heads/fix/59-01-source-lineage {'0' * 40}\n"
        with (
            patch.object(verify_repo_write, "check_current_identity", return_value=(True, "")),
            patch.object(verify_repo_write, "inspect_push_updates", return_value=(True, "")) as inspect,
        ):
            self.assertEqual(verify_repo_write.run_push_check(update), 0)
        inspect.assert_called_once()


class HookInstallationTests(unittest.TestCase):
    def make_checkout(self, root: Path) -> None:
        subprocess.run(["git", "init", "--quiet", str(root)], check=True)
        hook_dir = root / ".githooks"
        hook_dir.mkdir()
        for name in install_repo_hooks.REQUIRED_HOOKS:
            hook = hook_dir / name
            hook.write_text("#!/bin/sh\nexit 0\n", encoding="utf-8")
            hook.chmod(0o755)

    def test_installs_hooks_locally_and_verifies_configuration(self) -> None:
        with tempfile.TemporaryDirectory() as temp:
            root = Path(temp) / "checkout"
            root.mkdir()
            self.make_checkout(root)
            global_config = Path(temp) / "global.gitconfig"
            with patch.dict(os.environ, {"GIT_CONFIG_GLOBAL": str(global_config)}):
                ok, message = install_repo_hooks.install_hooks(root)
                local = subprocess.run(
                    ["git", "config", "--local", "--get", "core.hooksPath"],
                    cwd=root,
                    check=True,
                    capture_output=True,
                    text=True,
                )
            self.assertTrue(ok, message)
            self.assertEqual(local.stdout.strip(), ".githooks")
            self.assertFalse(global_config.exists())

    def test_missing_hook_fails_without_configuring_git(self) -> None:
        with tempfile.TemporaryDirectory() as temp:
            root = Path(temp) / "checkout"
            root.mkdir()
            subprocess.run(["git", "init", "--quiet", str(root)], check=True)
            ok, message = install_repo_hooks.install_hooks(root)
            result = subprocess.run(
                ["git", "config", "--local", "--get", "core.hooksPath"],
                cwd=root,
                check=False,
                capture_output=True,
            )
        self.assertFalse(ok)
        self.assertIn("missing or unsafe", message)
        self.assertNotEqual(result.returncode, 0)

    def test_custom_hooks_path_is_preserved_on_install_refusal(self) -> None:
        with tempfile.TemporaryDirectory() as temp:
            root = Path(temp) / "checkout"
            root.mkdir()
            self.make_checkout(root)
            subprocess.run(
                ["git", "config", "--local", "core.hooksPath", ".custom-hooks"],
                cwd=root,
                check=True,
            )
            ok, message = install_repo_hooks.install_hooks(root)
            configured = subprocess.run(
                ["git", "config", "--local", "--get", "core.hooksPath"],
                cwd=root,
                check=True,
                capture_output=True,
                text=True,
            )
        self.assertFalse(ok)
        self.assertIn("different Git hook path", message)
        self.assertEqual(configured.stdout.strip(), ".custom-hooks")


if __name__ == "__main__":
    unittest.main()
