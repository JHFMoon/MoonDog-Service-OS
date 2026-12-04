from pathlib import Path
import subprocess
import sys
import tempfile
import unittest

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts"))
from verify_pr_merge_ref import verify_merge_ref


class PullRequestMergeRefTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.repo = Path(self.temp.name)
        self.git("init", "-q", "-b", "main")
        self.git("config", "user.name", "Synthetic Fixture")
        self.git("config", "user.email", "synthetic@example.com")

        (self.repo / "base.txt").write_text("initial protected base\n")
        self.git("add", "base.txt")
        self.git("commit", "-qm", "synthetic initial base")
        self.event_base = self.git("rev-parse", "HEAD")

        self.git("branch", "pull-request", self.event_base)
        self.git("checkout", "-q", "pull-request")
        (self.repo / "change.txt").write_text("synthetic pull request\n")
        self.git("add", "change.txt")
        self.git("commit", "-qm", "synthetic pull request")
        self.pr_head = self.git("rev-parse", "HEAD")

        self.git("checkout", "-q", "main")
        (self.repo / "base.txt").write_text("initial protected base\nadvanced protected base\n")
        self.git("commit", "-qam", "synthetic protected base advance")
        self.current_base = self.git("rev-parse", "HEAD")
        self.git("update-ref", "refs/remotes/origin/main", self.current_base)
        self.merge_commit = self.make_merge_ref(self.current_base)

    def tearDown(self):
        self.temp.cleanup()

    def git(self, *args):
        return subprocess.check_output(
            ["git", "-C", str(self.repo), *args], text=True,
            stderr=subprocess.DEVNULL,
        ).strip()

    def make_merge_ref(self, base):
        tree = self.git("rev-parse", f"{self.pr_head}^{{tree}}")
        return self.git(
            "commit-tree", tree, "-p", base, "-p", self.pr_head,
            "-m", "synthetic GitHub pull request merge ref",
        )

    def verify(self, **overrides):
        values = {
            "repo": self.repo,
            "base_ref": "main",
            "event_base_sha": self.event_base,
            "merge_sha": self.merge_commit,
            "pr_head_sha": self.pr_head,
        }
        values.update(overrides)
        return verify_merge_ref(**values)

    def test_accepts_exact_pr_head_after_main_fast_forward_since_event(self):
        parents = self.git("rev-list", "--parents", "-n", "1", self.merge_commit).split()[1:]
        self.assertNotEqual(parents[0], self.event_base)
        self.assertEqual(parents[1], self.pr_head)
        self.assertTrue(self.verify())

    def test_rejects_event_base_that_is_not_an_ancestor_of_current_main(self):
        self.assertFalse(self.verify(event_base_sha=self.pr_head))

    def test_rejects_merge_ref_for_a_different_pr_head(self):
        self.assertFalse(self.verify(pr_head_sha=self.event_base))

    def test_rejects_main_that_moves_after_merge_ref_creation(self):
        (self.repo / "base.txt").write_text("main moved again\n")
        self.git("commit", "-qam", "synthetic later main advance")
        later_base = self.git("rev-parse", "HEAD")
        self.git("update-ref", "refs/remotes/origin/main", later_base)
        self.assertFalse(self.verify())

    def test_rejects_unprotected_base_ref(self):
        self.assertFalse(self.verify(base_ref="stable"))


if __name__ == "__main__":
    unittest.main()
