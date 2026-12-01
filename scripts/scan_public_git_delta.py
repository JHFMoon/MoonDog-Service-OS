#!/usr/bin/env python3
"""Run the trusted public-history scanner against staged or outgoing content.

The scanner and its policy remain unchanged. Temporary bare repositories borrow
immutable source objects and contain only synthetic preflight refs.
"""

from __future__ import annotations

import os
import re
import subprocess
import sys
import tempfile
from pathlib import Path


ROOT = Path(__file__).resolve().parents[1]
SCANNER = ROOT / "scripts" / "audit_public_git_history.py"
GIT_REPOSITORY_ENV = (
    "GIT_DIR", "GIT_WORK_TREE", "GIT_INDEX_FILE", "GIT_PREFIX", "GIT_COMMON_DIR",
    "GIT_OBJECT_DIRECTORY", "GIT_ALTERNATE_OBJECT_DIRECTORIES",
)


def isolated_git_environment() -> dict[str, str]:
    env = os.environ.copy()
    for key in GIT_REPOSITORY_ENV:
        env.pop(key, None)
    return env


def git(args: list[str], *, env: dict[str, str] | None = None, input_bytes: bytes | None = None) -> subprocess.CompletedProcess[bytes]:
    try:
        return subprocess.run(
            ["git", *args], cwd=ROOT, env=env, input=input_bytes,
            check=False, capture_output=True, timeout=60
        )
    except (OSError, subprocess.TimeoutExpired):
        return subprocess.CompletedProcess(["git", *args], 1, b"", b"")


def staged_entries() -> tuple[list[bytes] | None, str | None]:
    changed = git(["diff", "--cached", "--name-only", "-z"])
    if changed.returncode != 0:
        return None, "Cannot enumerate staged files."
    paths = {path for path in changed.stdout.split(b"\0") if path}
    if not paths:
        return [], None
    result = git(["ls-files", "--stage", "-z"])
    if result.returncode != 0:
        return None, "Cannot inspect staged file objects."
    entries: list[bytes] = []
    for record in result.stdout.split(b"\0"):
        if not record:
            continue
        metadata, separator, path = record.partition(b"\t")
        fields = metadata.split()
        if not separator or len(fields) != 3:
            return None, "Cannot parse staged file objects safely."
        mode, oid, stage = fields
        if path not in paths:
            continue
        if stage != b"0" or oid == b"0" * len(oid):
            return None, "Resolve staged conflicts before committing."
        entries.append(mode + b" " + oid + b" 0\t" + path + b"\0")
    return entries, None


def create_scan_repository(temp: str) -> tuple[Path | None, dict[str, str] | None, str | None]:
    bare = Path(temp) / "audit.git"
    init = git(["init", "--quiet", "--bare", str(bare)], env=isolated_git_environment())
    if init.returncode != 0:
        return None, None, "Cannot create the temporary public-content scan."
    common = git(["rev-parse", "--path-format=absolute", "--git-common-dir"])
    if common.returncode != 0:
        return None, None, "Cannot locate the current repository object store."
    object_dir = (Path(common.stdout.decode("utf-8", "replace").strip()) / "objects").resolve()
    alternates = bare / "objects" / "info" / "alternates"
    alternates.write_text(str(object_dir) + "\n", encoding="utf-8")
    env = isolated_git_environment()
    env.update({"GIT_DIR": str(bare), "GIT_WORK_TREE": str(ROOT), "GIT_INDEX_FILE": str(Path(temp) / "index")})
    return bare, env, None


def run_audit(env: dict[str, str]) -> tuple[bool, str]:
    try:
        result = subprocess.run(
            [sys.executable, str(SCANNER)], cwd=ROOT, env=env,
            check=False, capture_output=True, timeout=120
        )
    except (OSError, subprocess.TimeoutExpired):
        return False, "Public-content privacy scan could not complete."
    if result.returncode != 0:
        lines = (result.stdout + result.stderr).decode("utf-8", "replace").splitlines()
        for line in lines:
            if (
                line.startswith("Git history objects inspected:")
                or line.startswith("Audit scope:")
                or line.startswith("Redacted candidate categories:")
                or line.startswith("REVIEW REQUIRED:")
                or line.startswith("No blocking candidate matches")
                or line.startswith("  ") and ": " in line and line.rsplit(": ", 1)[-1].isdigit()
            ):
                print(line, file=sys.stderr)
        return False, "Public-content privacy scan found a candidate or could not complete."
    return True, ""


def scan_entries(entries: list[bytes]) -> tuple[bool, str]:
    if not entries:
        return True, ""

    with tempfile.TemporaryDirectory(prefix="moondog-public-preflight-") as temp:
        bare, env, error = create_scan_repository(temp)
        if error or bare is None or env is None:
            return False, error or "Cannot create the temporary public-content scan."
        env.pop("GITHUB_STEP_SUMMARY", None)
        env.pop("PUBLIC_HISTORY_AUDIT_STATUS", None)
        if git(["read-tree", "--empty"], env=env).returncode != 0:
            return False, "Cannot initialize the temporary public-content scan."
        if git(["update-index", "-z", "--index-info"], env=env, input_bytes=b"".join(entries)).returncode != 0:
            return False, "Cannot assemble the temporary public-content scan."
        tree = git(["write-tree"], env=env)
        if tree.returncode != 0:
            return False, "Cannot write the temporary public-content scan tree."

        commit_env = env.copy()
        commit_env.update({
            "GIT_AUTHOR_NAME": "Synthetic public preflight",
            "GIT_AUTHOR_EMAIL": "public-preflight@example.com",
            "GIT_COMMITTER_NAME": "Synthetic public preflight",
            "GIT_COMMITTER_EMAIL": "public-preflight@example.com",
        })
        commit = git(["commit-tree", tree.stdout.decode("ascii").strip(), "-m", "Public content preflight"], env=commit_env)
        if commit.returncode != 0:
            return False, "Cannot create the temporary public-content scan commit."
        if git(["update-ref", "refs/heads/preflight", commit.stdout.decode("ascii").strip()], env=env).returncode != 0:
            return False, "Cannot pin the temporary public-content scan tree."

        env.pop("GIT_INDEX_FILE", None)
        return run_audit(env)


def scan_history(base: str, head: str) -> tuple[bool, str]:
    resolved: list[str] = []
    for ref in (base, head):
        revision = git(["rev-parse", "--verify", "--end-of-options", f"{ref}^{{commit}}"])
        if revision.returncode != 0:
            return False, "Cannot identify the outgoing commit history."
        resolved.append(revision.stdout.decode("ascii", "replace").strip())
    base, head = resolved
    if not re.fullmatch(r"[0-9a-fA-F]{40}", base) or not re.fullmatch(r"[0-9a-fA-F]{40}", head):
        return False, "Cannot identify the outgoing commit history."
    if git(["merge-base", "--is-ancestor", base, head]).returncode != 0:
        return False, "Cannot establish the outgoing commit history."
    commits = git(["rev-list", "--reverse", f"{base}..{head}"])
    if commits.returncode != 0:
        return False, "Cannot enumerate outgoing commits."
    outgoing: list[tuple[str, str | None, bytes]] = []
    for commit_oid in commits.stdout.decode("ascii", "replace").splitlines():
        commit = git(["cat-file", "commit", commit_oid])
        if commit.returncode != 0:
            return False, "Cannot inspect outgoing commit content."
        headers, separator, message = commit.stdout.partition(b"\n\n")
        tree_line = next((line for line in headers.splitlines() if line.startswith(b"tree ")), None)
        if not separator or tree_line is None:
            return False, "Cannot parse outgoing commit content."
        parent_line = next((line for line in headers.splitlines() if line.startswith(b"parent ")), None)
        parent = parent_line[7:].decode("ascii", "replace") if parent_line else None
        if parent and not re.fullmatch(r"[0-9a-fA-F]{40}", parent):
            return False, "Cannot identify an outgoing commit parent."
        outgoing.append((commit_oid, parent, message))
    with tempfile.TemporaryDirectory(prefix="moondog-public-history-") as temp:
        _, env, error = create_scan_repository(temp)
        if error or env is None:
            return False, error or "Cannot create the temporary public-content scan."
        env.pop("GITHUB_STEP_SUMMARY", None)
        env.pop("PUBLIC_HISTORY_AUDIT_STATUS", None)
        empty_blob = git(["hash-object", "-w", "--stdin"], env=env, input_bytes=b"")
        if empty_blob.returncode != 0:
            return False, "Cannot initialize the outgoing-content scan."
        empty_oid = empty_blob.stdout.strip()
        entries: list[bytes] = []
        for commit_oid, parent, message in outgoing:
            if parent:
                changed = git(["diff-tree", "--no-commit-id", "--name-only", "-r", "-z", parent, commit_oid])
            else:
                changed = git(["diff-tree", "--root", "--no-commit-id", "--name-only", "-r", "-z", commit_oid])
            if changed.returncode != 0:
                return False, "Cannot enumerate outgoing file changes."
            paths = [path for path in changed.stdout.split(b"\0") if path]
            for path in paths:
                pathspec = ":(literal)" + os.fsdecode(path)
                snapshot = git(["ls-tree", "-r", "-z", "--full-tree", commit_oid, "--", pathspec])
                if snapshot.returncode != 0:
                    return False, "Cannot inspect an outgoing file version."
                rows = [row for row in snapshot.stdout.split(b"\0") if row]
                if not rows:
                    entries.append(b"100644 " + empty_oid + b" 0\tpreflight-history/" + commit_oid.encode("ascii") + b"/" + path + b"\0")
                for row in rows:
                    metadata, separator, original_path = row.partition(b"\t")
                    fields = metadata.split()
                    if not separator or len(fields) != 3:
                        return False, "Cannot parse an outgoing file version."
                    mode, object_type, oid = fields
                    if object_type != b"blob" or mode == b"160000":
                        return False, "Submodule or non-blob changes require manual privacy review."
                    staged_path = b"preflight-history/" + commit_oid.encode("ascii") + b"/" + original_path
                    entries.append(mode + b" " + oid + b" 0\t" + staged_path + b"\0")
            message_blob = git(["hash-object", "-w", "--stdin"], env=env, input_bytes=message)
            if message_blob.returncode != 0:
                return False, "Cannot prepare an outgoing commit message for scanning."
            message_path = b"preflight-messages/" + commit_oid.encode("ascii")
            entries.append(b"100644 " + message_blob.stdout.strip() + b" 0\t" + message_path + b"\0")

        if git(["read-tree", "--empty"], env=env).returncode != 0:
            return False, "Cannot initialize the outgoing-content scan."
        if git(["update-index", "-z", "--index-info"], env=env, input_bytes=b"".join(entries)).returncode != 0:
            return False, "Cannot assemble outgoing content for scanning."
        tree = git(["write-tree"], env=env)
        if tree.returncode != 0:
            return False, "Cannot write the outgoing-content scan tree."
        commit_env = env.copy()
        commit_env.pop("GIT_INDEX_FILE", None)
        commit_env.update({
            "GIT_AUTHOR_NAME": "Synthetic public preflight",
            "GIT_AUTHOR_EMAIL": "public-preflight@example.com",
            "GIT_AUTHOR_DATE": "1700000000 +0000",
            "GIT_COMMITTER_NAME": "Synthetic public preflight",
            "GIT_COMMITTER_EMAIL": "public-preflight@example.com",
            "GIT_COMMITTER_DATE": "1700000000 +0000",
        })
        preflight = git(["commit-tree", tree.stdout.decode("ascii").strip(), "-m", "Outgoing content preflight"], env=commit_env)
        if preflight.returncode != 0:
            return False, "Cannot prepare outgoing content for scanning."
        if git(["update-ref", "refs/heads/preflight", preflight.stdout.decode("ascii", "replace").strip()], env=env).returncode != 0:
            return False, "Cannot pin outgoing content for scanning."
        env.pop("GIT_INDEX_FILE", None)
        return run_audit(env)


def scan_message(message_path: str) -> tuple[bool, str]:
    try:
        message = Path(message_path).read_bytes()
    except OSError:
        return False, "Cannot read the proposed commit message."
    with tempfile.TemporaryDirectory(prefix="moondog-public-message-") as temp:
        _, env, error = create_scan_repository(temp)
        if error or env is None:
            return False, error or "Cannot create the temporary public-content scan."
        env.pop("GITHUB_STEP_SUMMARY", None)
        env.pop("PUBLIC_HISTORY_AUDIT_STATUS", None)
        empty_tree = git(["mktree"], env=env, input_bytes=b"")
        if empty_tree.returncode != 0:
            return False, "Cannot initialize the proposed-message scan."
        commit_env = env.copy()
        commit_env.pop("GIT_INDEX_FILE", None)
        commit_env.update({
            "GIT_AUTHOR_NAME": "Synthetic public preflight",
            "GIT_AUTHOR_EMAIL": "public-preflight@example.com",
            "GIT_COMMITTER_NAME": "Synthetic public preflight",
            "GIT_COMMITTER_EMAIL": "public-preflight@example.com",
        })
        commit = git(["commit-tree", empty_tree.stdout.decode("ascii").strip(), "-F", "-"], env=commit_env, input_bytes=message)
        if commit.returncode != 0:
            return False, "Cannot prepare the proposed-message scan."
        if git(["update-ref", "refs/heads/preflight", commit.stdout.decode("ascii").strip()], env=env).returncode != 0:
            return False, "Cannot pin the proposed-message scan."
        return run_audit(env)


def main(argv: list[str] | None = None) -> int:
    args = list(sys.argv[1:] if argv is None else argv)
    if args == ["staged"]:
        entries, error = staged_entries()
    elif len(args) == 3 and args[0] == "range":
        ok, message = scan_history(args[1], args[2])
        if not ok:
            print(message, file=sys.stderr)
            return 1
        return 0
    elif len(args) == 2 and args[0] == "message":
        ok, message = scan_message(args[1])
        if not ok:
            print(message, file=sys.stderr)
            return 1
        return 0
    else:
        print("Usage: scan_public_git_delta.py staged | range BASE HEAD | message MESSAGE_FILE", file=sys.stderr)
        return 2
    if error:
        print(error, file=sys.stderr)
        return 1
    ok, message = scan_entries(entries or [])
    if not ok:
        print(message, file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
