"""Focused tests for the local repository privacy hooks."""

from __future__ import annotations

import sys
import os
import shutil
import subprocess
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch


ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "scripts"))
import verify_repo_write


class GitIdentityTests(unittest.TestCase):
    def test_parses_git_identity_without_exposing_it(self) -> None:
        identity = verify_repo_write.parse_identity(
            "synthetic-login <12345+synthetic-login@users.noreply.github.com> 1700000000 +0000"
        )
        self.assertEqual(identity, ("synthetic-login", "12345+synthetic-login@users.noreply.github.com"))

    def test_accepts_authenticated_github_no_reply_formats(self) -> None:
        self.assertTrue(
            verify_repo_write.validate_identity_emails(
                "12345+synthetic-login@users.noreply.github.com",
                "synthetic-login@users.noreply.github.com",
                "synthetic-login",
            )
        )

    def test_rejects_mismatched_and_personal_provider_identities(self) -> None:
        non_github_email = "synthetic" + "@" + "example.test"
        self.assertFalse(
            verify_repo_write.validate_identity_emails(
                "other-login@users.noreply.github.com",
                "synthetic-login@users.noreply.github.com",
                "synthetic-login",
            )
        )
        self.assertFalse(
            verify_repo_write.validate_identity_emails(
                non_github_email,
                non_github_email,
                "synthetic-login",
            )
        )

    def test_identity_failure_message_never_includes_address(self) -> None:
        private_fixture = "synthetic-owner" + "@" + "example.test"
        with patch.object(verify_repo_write, "authenticated_github_login", return_value="synthetic-login"), patch.object(
            verify_repo_write,
            "current_git_identities",
            return_value=(("synthetic-login", private_fixture), ("synthetic-login", private_fixture)),
        ):
            ok, message = verify_repo_write.check_current_identity()
        self.assertFalse(ok)
        self.assertNotIn(private_fixture, message)
        self.assertIn("account", message)

    def test_rejects_a_no_reply_address_with_a_private_display_name(self) -> None:
        email = "synthetic-login@users.noreply.github.com"
        self.assertFalse(verify_repo_write.is_safe_public_identity("Synthetic Employee", email))
        self.assertTrue(verify_repo_write.is_safe_public_identity("synthetic-login", email))


class PushGuardTests(unittest.TestCase):
    def test_parses_branch_update_without_revealing_paths(self) -> None:
        updates, error = verify_repo_write.parse_push_updates(
            "refs/heads/synthetic-branch " + "a" * 40 + " refs/heads/synthetic-branch " + "b" * 40
        )
        self.assertIsNone(error)
        self.assertEqual(len(updates), 1)
        self.assertEqual(updates[0].local_ref, "refs/heads/synthetic-branch")

    def test_rejects_tag_pushes_and_branch_deletions(self) -> None:
        zero = "0" * 40
        tag = verify_repo_write.PushUpdate("refs/tags/v1", "a" * 40, "refs/tags/v1", zero)
        deleted = verify_repo_write.PushUpdate("refs/heads/x", zero, "refs/heads/x", "a" * 40)
        self.assertIn("tag pushes", verify_repo_write.inspect_push_updates([tag])[1])
        self.assertIn("deletion", verify_repo_write.inspect_push_updates([deleted])[1])

    def test_ignored_path_detector_does_not_return_path_names(self) -> None:
        fake_path = b"ignored-synthetic-path.bin"
        with patch.object(
            verify_repo_write,
            "run_git",
            return_value=__import__("subprocess").CompletedProcess(
                ["git"], 0, fake_path + b"\0", b""
            ),
        ):
            ignored = verify_repo_write.contains_ignored_paths([fake_path])
        self.assertTrue(ignored)

    def test_outgoing_commit_author_and_committer_are_verified(self) -> None:
        update = verify_repo_write.PushUpdate(
            "refs/heads/synthetic-branch", "b" * 40, "refs/heads/synthetic-branch", "a" * 40
        )
        safe_email = "synthetic-login" + "@users.noreply.github.com"

        def evaluate(author_email: str, committer_email: str) -> tuple[bool, str]:
            record = b"\x1esynthetic-login\x00" + author_email.encode() + b"\x00synthetic-login\x00" + committer_email.encode()
            with patch.object(verify_repo_write, "run_git", side_effect=[
                __import__("subprocess").CompletedProcess(["git"], 0, b"", b""),
                __import__("subprocess").CompletedProcess(["git"], 0, record, b""),
            ]), patch.object(verify_repo_write, "changed_paths", return_value=([], None)), patch.object(
                verify_repo_write, "contains_ignored_paths", return_value=False
            ), patch.object(verify_repo_write, "check_patch_whitespace", return_value=True), patch.object(
                verify_repo_write, "run_public_delta_scan", return_value=True
            ):
                return verify_repo_write.inspect_push_updates([update])

        self.assertEqual(evaluate(safe_email, safe_email), (True, ""))
        private_email = "synthetic-owner" + "@" + "example.test"
        ok, message = evaluate(private_email, safe_email)
        self.assertFalse(ok)
        self.assertNotIn(private_email, message)


class HistoryScanTests(unittest.TestCase):
    def test_scans_replaced_file_versions_without_revealing_matches(self) -> None:
        with tempfile.TemporaryDirectory(prefix="moondog-synthetic-history-") as temp:
            repo = Path(temp)
            scripts = repo / "scripts"
            scripts.mkdir()
            shutil.copy2(ROOT / "scripts" / "scan_public_git_delta.py", scripts)
            shutil.copy2(ROOT / "scripts" / "audit_public_git_history.py", scripts)

            def git(*args: str) -> subprocess.CompletedProcess[bytes]:
                return subprocess.run(["git", *args], cwd=repo, capture_output=True, check=False)

            self.assertEqual(git("init", "--quiet").returncode, 0)
            self.assertEqual(git("config", "user.name", "synthetic-login").returncode, 0)
            self.assertEqual(
                git("config", "user.email", "synthetic-login@users.noreply.github.com").returncode, 0
            )
            self.assertEqual(git("commit", "--allow-empty", "-m", "synthetic baseline").returncode, 0)
            base = git("rev-parse", "HEAD").stdout.decode().strip()

            fixture = "synthetic-owner" + "@" + "example.test"
            (repo / "synthetic-report.txt").write_text("Synthetic fixture " + fixture + "\n")
            self.assertEqual(git("add", "synthetic-report.txt").returncode, 0)
            self.assertEqual(git("commit", "-m", "synthetic introduce fixture").returncode, 0)
            (repo / "synthetic-report.txt").write_text("Synthetic replacement\n")
            self.assertEqual(git("add", "synthetic-report.txt").returncode, 0)
            self.assertEqual(git("commit", "-m", "synthetic replace fixture").returncode, 0)
            head = git("rev-parse", "HEAD").stdout.decode().strip()

            scan = subprocess.run(
                [sys.executable, str(scripts / "scan_public_git_delta.py"), "range", base, head],
                cwd=repo,
                capture_output=True,
                check=False,
            )
            diagnostics = scan.stdout + scan.stderr
            self.assertNotEqual(scan.returncode, 0)
            self.assertIn(b"email_address", diagnostics)
            self.assertNotIn(fixture.encode(), diagnostics)


class HookInstallerTests(unittest.TestCase):
    def clean_git_env(self) -> dict[str, str]:
        env = os.environ.copy()
        env.update({"GIT_CONFIG_GLOBAL": os.devnull, "GIT_CONFIG_NOSYSTEM": "1", "GIT_CONFIG_COUNT": "0"})
        return env

    def make_checkout(self, root: Path) -> dict[str, str]:
        env = self.clean_git_env()
        subprocess.run(["git", "init", "--quiet", str(root)], check=True, env=env)
        hooks = root / ".githooks"
        hooks.mkdir()
        for name in ("pre-commit", "commit-msg", "pre-push"):
            path = hooks / name
            path.write_text("#!/bin/sh\nexit 0\n", encoding="utf-8")
            path.chmod(0o755)
        return env

    def run_installer(self, root: Path, env: dict[str, str]) -> subprocess.CompletedProcess[str]:
        return subprocess.run(
            [sys.executable, str(ROOT / "scripts" / "install_git_hooks.py")],
            cwd=root,
            check=False,
            capture_output=True,
            text=True,
            env=env,
            timeout=10,
        )

    def configured_hooks_path(self, root: Path, env: dict[str, str]) -> subprocess.CompletedProcess[str]:
        return subprocess.run(
            ["git", "config", "--local", "--get", "core.hooksPath"],
            cwd=root,
            check=False,
            capture_output=True,
            text=True,
            env=env,
        )

    def test_installer_sets_repository_hooks_when_no_custom_path_exists(self) -> None:
        with tempfile.TemporaryDirectory(prefix="moondog-hook-install-") as directory:
            root = Path(directory)
            env = self.make_checkout(root)
            result = self.run_installer(root, env)
            self.assertEqual(result.returncode, 0, result.stderr)
            self.assertEqual(self.configured_hooks_path(root, env).stdout.strip(), ".githooks")

    def test_installer_refuses_to_replace_custom_hooks_path(self) -> None:
        with tempfile.TemporaryDirectory(prefix="moondog-hook-custom-") as directory:
            root = Path(directory)
            env = self.make_checkout(root)
            subprocess.run(
                ["git", "config", "--local", "core.hooksPath", ".custom-hooks"],
                cwd=root,
                check=True,
                env=env,
            )
            result = self.run_installer(root, env)
            self.assertNotEqual(result.returncode, 0)
            self.assertNotIn(".custom-hooks", result.stdout + result.stderr)
            self.assertEqual(self.configured_hooks_path(root, env).stdout.strip(), ".custom-hooks")


if __name__ == "__main__":
    unittest.main()
