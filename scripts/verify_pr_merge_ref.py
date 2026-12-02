#!/usr/bin/env python3
"""Fail-closed verification of the GitHub pull-request merge ref."""

import argparse
from pathlib import Path
import re
import subprocess
import sys


SHA_PATTERN = re.compile(r"[0-9a-f]{40}")


def _git(repo, *args):
    result = subprocess.run(
        ["git", "-C", str(repo), *args],
        text=True,
        stdout=subprocess.PIPE,
        stderr=subprocess.DEVNULL,
        check=False,
    )
    return result.stdout.strip() if result.returncode == 0 else None


def verify_merge_ref(repo, base_ref, event_base_sha, merge_sha, pr_head_sha):
    """Accept only a merge ref for the exact PR head and current main.

    GitHub may refresh a pull-request merge ref after ``main`` advances without
    refreshing the immutable event payload. Permit that forward-only race when
    the event base remains an ancestor of the current protected base.
    """
    if base_ref != "main":
        return False
    if not all(
        isinstance(value, str) and SHA_PATTERN.fullmatch(value)
        for value in (event_base_sha, merge_sha, pr_head_sha)
    ):
        return False

    current_base = _git(repo, "rev-parse", "--verify", "refs/remotes/origin/main^{commit}")
    event_base = _git(repo, "rev-parse", "--verify", f"{event_base_sha}^{{commit}}")
    merge_commit = _git(repo, "rev-parse", "--verify", f"{merge_sha}^{{commit}}")
    pr_head = _git(repo, "rev-parse", "--verify", f"{pr_head_sha}^{{commit}}")
    if not all((current_base, event_base, merge_commit, pr_head)):
        return False

    parents = _git(repo, "rev-list", "--parents", "-n", "1", merge_commit)
    if not parents:
        return False
    parent_ids = parents.split()[1:]
    if len(parent_ids) != 2 or parent_ids != [current_base, pr_head]:
        return False

    ancestry = subprocess.run(
        ["git", "-C", str(repo), "merge-base", "--is-ancestor", event_base, current_base],
        stdout=subprocess.DEVNULL,
        stderr=subprocess.DEVNULL,
        check=False,
    )
    return ancestry.returncode == 0


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--base-ref", required=True)
    parser.add_argument("--event-base-sha", required=True)
    parser.add_argument("--merge-sha", required=True)
    parser.add_argument("--pr-head-sha", required=True)
    parser.add_argument("--repo", type=Path, default=Path(__file__).resolve().parents[1])
    args = parser.parse_args(argv)

    if not verify_merge_ref(
        args.repo, args.base_ref, args.event_base_sha, args.merge_sha, args.pr_head_sha
    ):
        print(
            "Pull-request merge ref does not match the exact head and current protected main.",
            file=sys.stderr,
        )
        return 1
    print("Pull-request merge ref verified.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
