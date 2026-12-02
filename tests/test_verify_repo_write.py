"""Regression tests for repository-first privacy-safe Git write controls."""

import subprocess
import unittest
from unittest.mock import patch

from scripts import verify_repo_write as guard


class RepositoryWriteGuardTests(unittest.TestCase):
    def test_no_reply_identity_must_match_authenticated_login(self):
        self.assertTrue(guard.no_reply_matches_login("53975601+JHFMoon@users.noreply.github.com", "JHFMoon"))
        self.assertFalse(guard.no_reply_matches_login("other@users.noreply.github.com", "JHFMoon"))
        self.assertFalse(guard.no_reply_matches_login("person@example.com", "JHFMoon"))

    def test_public_commit_identity_accepts_only_verified_public_forms(self):
        self.assertTrue(guard.is_safe_public_identity("JHFMoon", "53975601+JHFMoon@users.noreply.github.com"))
        self.assertTrue(guard.is_safe_public_identity("GitHub", "noreply@github.com"))
        self.assertFalse(guard.is_safe_public_identity("JHFMoon", "person@example.com"))
        self.assertFalse(guard.is_safe_public_identity("Different Name", "53975601+JHFMoon@users.noreply.github.com"))

    def test_push_update_parser_fails_closed_on_malformed_ref_data(self):
        sha = "a" * 40
        updates, error = guard.parse_push_updates(f"refs/heads/topic {sha} refs/heads/topic {sha}\n")
        self.assertIsNone(error)
        self.assertEqual(len(updates), 1)
        updates, error = guard.parse_push_updates("refs/heads/topic not-a-sha refs/heads/topic not-a-sha\n")
        self.assertEqual(updates, [])
        self.assertIsNotNone(error)

    def test_push_rejects_tag_deletion_and_non_fast_forward_updates(self):
        sha = "a" * 40
        main = "b" * 40
        allowed, message = guard.inspect_push_updates([
            guard.PushUpdate("refs/heads/topic", sha, "refs/tags/v1", main)
        ])
        self.assertFalse(allowed)
        self.assertIn("tag", message)

        allowed, message = guard.inspect_push_updates([
            guard.PushUpdate("(delete)", "0" * 40, "refs/heads/topic", main)
        ])
        self.assertFalse(allowed)
        self.assertIn("deletion", message)

        with patch.object(guard, "run_git", return_value=subprocess.CompletedProcess([], 1, b"", b"")):
            allowed, message = guard.inspect_push_updates([
                guard.PushUpdate("refs/heads/topic", sha, "refs/heads/topic", main)
            ])
        self.assertFalse(allowed)
        self.assertIn("Non-fast-forward", message)

    def test_push_rejects_unsafe_outgoing_commit_identity(self):
        sha = "a" * 40
        base = "b" * 40
        unsafe_identity_record = b"\x1eSynthetic author\x00person@example.com\x00JHFMoon\x0053975601+JHFMoon@users.noreply.github.com\n"
        with (
            patch.object(guard, "run_git", side_effect=[
                subprocess.CompletedProcess([], 0, b"", b""),
                subprocess.CompletedProcess([], 0, unsafe_identity_record, b""),
            ]),
        ):
            allowed, message = guard.inspect_push_updates([
                guard.PushUpdate("refs/heads/topic", sha, "refs/heads/topic", base)
            ])
        self.assertFalse(allowed)
        self.assertIn("privacy-safe", message)


if __name__ == "__main__":
    unittest.main()
