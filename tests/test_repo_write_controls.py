"""Focused tests for the local repository privacy hooks."""

from __future__ import annotations

import sys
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


if __name__ == "__main__":
    unittest.main()
