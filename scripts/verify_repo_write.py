#!/usr/bin/env python3
"""Fail-closed local Git safeguards for repository commits and pushes.

Diagnostics deliberately omit Git identity values and staged/pushed paths.
"""

from __future__ import annotations

import re
import shutil
import subprocess
import sys
import tempfile
from dataclasses import dataclass
from pathlib import Path
from typing import Iterable


LOGIN_RE = re.compile(r"^[A-Za-z0-9-]{1,39}$")
NO_REPLY_RE = re.compile(
    r"^(?:[0-9]+\+)?(?P<login>[A-Za-z0-9-]{1,39}(?:\[bot\])?)@users\.noreply\.github\.com$",
    re.IGNORECASE,
)
ZERO_SHA_RE = re.compile(r"^0+$")


@dataclass(frozen=True)
class PushUpdate:
    local_ref: str
    local_sha: str
    remote_ref: str
    remote_sha: str


def no_reply_matches_login(email: str, login: str) -> bool:
    match = NO_REPLY_RE.fullmatch(email.strip())
    return bool(match and match.group("login").casefold() == login.casefold())


def parse_identity(identity: str) -> tuple[str, str] | None:
    match = re.fullmatch(r"(?P<name>.*) <(?P<email>[^<>]+)> [0-9]+ [+-][0-9]{4}", identity.strip())
    if not match:
        return None
    return match.group("name").strip(), match.group("email").strip()


def parse_identity_email(identity: str) -> str | None:
    parsed = parse_identity(identity)
    return parsed[1] if parsed else None


def validate_identity_emails(author_email: str | None, committer_email: str | None, login: str) -> bool:
    if not LOGIN_RE.fullmatch(login):
        return False
    return bool(
        author_email
        and committer_email
        and no_reply_matches_login(author_email, login)
        and no_reply_matches_login(committer_email, login)
    )


def is_safe_public_identity(name: str, email: str) -> bool:
    normalized = email.strip().casefold()
    identity_name = name.strip().casefold()
    match = NO_REPLY_RE.fullmatch(normalized)
    if match:
        return identity_name == match.group("login").casefold()
    return normalized in {"web-flow@github.com", "noreply@github.com"} and identity_name in {
        "github", "github-actions[bot]"
    }


def authenticated_github_login() -> str | None:
    if not shutil.which("gh"):
        return None
    try:
        result = subprocess.run(
            ["gh", "api", "user", "--jq", ".login"],
            check=False,
            capture_output=True,
            text=True,
            timeout=15,
        )
    except (OSError, subprocess.TimeoutExpired):
        return None
    login = result.stdout.strip()
    if result.returncode != 0 or not LOGIN_RE.fullmatch(login):
        return None
    return login


def current_git_identities() -> tuple[tuple[str, str] | None, tuple[str, str] | None]:
    identities: list[tuple[str, str] | None] = []
    for variable in ("GIT_AUTHOR_IDENT", "GIT_COMMITTER_IDENT"):
        try:
            result = subprocess.run(
                ["git", "var", variable],
                check=False,
                capture_output=True,
                text=True,
                timeout=5,
            )
        except (OSError, subprocess.TimeoutExpired):
            return None, None
        if result.returncode != 0:
            return None, None
        identities.append(parse_identity(result.stdout))
    return identities[0], identities[1]


def check_current_identity() -> tuple[bool, str]:
    login = authenticated_github_login()
    author, committer = current_git_identities()
    if login is None:
        return False, "Cannot verify the authenticated GitHub account. Authenticate GitHub CLI before committing or pushing."
    if not author or not committer or not (
        no_reply_matches_login(author[1], login)
        and no_reply_matches_login(committer[1], login)
        and author[0].casefold() == login.casefold()
        and committer[0].casefold() == login.casefold()
    ):
        return False, "Git author and committer names and emails must match the authenticated GitHub account."
    return True, ""


def parse_push_updates(data: str) -> tuple[list[PushUpdate], str | None]:
    updates: list[PushUpdate] = []
    for line in data.splitlines():
        fields = line.split()
        if not fields:
            continue
        if len(fields) != 4:
            return [], "Cannot safely inspect the requested push."
        local_ref, local_sha, remote_ref, remote_sha = fields
        if not re.fullmatch(r"[0-9a-fA-F]{40}", local_sha) or not re.fullmatch(r"[0-9a-fA-F]{40}", remote_sha):
            return [], "Cannot safely inspect the requested push."
        updates.append(PushUpdate(local_ref, local_sha, remote_ref, remote_sha))
    return updates, None


def run_git(args: list[str], input_bytes: bytes | None = None) -> subprocess.CompletedProcess[bytes]:
    try:
        return subprocess.run(
            ["git", *args],
            input=input_bytes,
            check=False,
            capture_output=True,
            timeout=30,
        )
    except (OSError, subprocess.TimeoutExpired):
        return subprocess.CompletedProcess(["git", *args], 1, b"", b"")


def staged_paths() -> tuple[list[bytes] | None, str | None]:
    result = run_git(["diff", "--cached", "--name-only", "-z"])
    if result.returncode != 0:
        return None, "Cannot safely inspect staged paths."
    return [path for path in result.stdout.split(b"\0") if path], None


def changed_paths(base: str, head: str) -> tuple[list[bytes] | None, str | None]:
    result = run_git(["diff", "--name-only", "-z", base, head])
    if result.returncode != 0:
        return None, "Cannot safely inspect pushed paths."
    return [path for path in result.stdout.split(b"\0") if path], None


def contains_ignored_paths(paths: Iterable[bytes]) -> bool | None:
    path_list = list(paths)
    if not path_list:
        return False
    result = run_git(
        ["check-ignore", "--no-index", "-z", "--stdin"],
        b"\0".join(path_list) + b"\0",
    )
    if result.returncode not in (0, 1):
        return None
    return bool(result.stdout)


def check_patch_whitespace(base: str | None = None, head: str | None = None) -> bool:
    args = ["diff", "--check"]
    if base is None:
        args.append("--cached")
    else:
        args.extend([base, head or ""])
    return run_git(args).returncode == 0


def update_is_zero(sha: str) -> bool:
    return bool(ZERO_SHA_RE.fullmatch(sha))


def inspect_push_updates(updates: Iterable[PushUpdate]) -> tuple[bool, str]:
    for update in updates:
        if update.remote_ref.startswith("refs/tags/"):
            return False, "Local tag pushes are disabled; use the protected release workflow."
        if update_is_zero(update.local_sha):
            return False, "Remote branch deletion is disabled by the repository hook."
        if update_is_zero(update.remote_sha):
            base_result = run_git(["merge-base", update.local_sha, "origin/main"])
            if base_result.returncode != 0:
                return False, "Cannot establish a trusted main base for this new branch."
            base = base_result.stdout.decode("ascii", "replace").strip()
        else:
            base = update.remote_sha
            ancestry = run_git(["merge-base", "--is-ancestor", base, update.local_sha])
            if ancestry.returncode != 0:
                return False, "Non-fast-forward pushes require a separately approved exact-ref migration."

        commits = run_git(["log", "--format=%x1e%an%x00%ae%x00%cn%x00%ce", f"{base}..{update.local_sha}"])
        if commits.returncode != 0:
            return False, "Cannot verify outgoing commit identities."
        for record in commits.stdout.split(b"\x1e"):
            fields = [field.strip().decode("utf-8", "replace") for field in record.strip().split(b"\0")]
            if not record.strip():
                continue
            if len(fields) != 4 or not (
                is_safe_public_identity(fields[0], fields[1])
                and is_safe_public_identity(fields[2], fields[3])
            ):
                return False, "Push rejected: outgoing commit identities must use privacy-safe GitHub identities."
        paths, error = changed_paths(base, update.local_sha)
        if error:
            return False, error
        ignored = contains_ignored_paths(paths or [])
        if ignored is None:
            return False, "Cannot safely inspect pushed paths."
        if ignored:
            return False, "Push rejected: an ignored operational-data, credential, or generated path is included."
        if not check_patch_whitespace(base, update.local_sha):
            return False, "Push rejected: the outgoing patch has whitespace errors."
        if not run_public_delta_scan(["range", base, update.local_sha]):
            return False, "Push rejected: outgoing content did not pass the trusted public-history scanner."
    return True, ""


def run_commit_check() -> int:
    ok, message = check_current_identity()
    if not ok:
        print(message, file=sys.stderr)
        return 1
    paths, error = staged_paths()
    if error:
        print(error, file=sys.stderr)
        return 1
    ignored = contains_ignored_paths(paths or [])
    if ignored is None:
        print("Cannot safely inspect staged paths.", file=sys.stderr)
        return 1
    if ignored:
        print("Commit rejected: an ignored operational-data, credential, or generated path is staged.", file=sys.stderr)
        return 1
    if not check_patch_whitespace():
        print("Commit rejected: the staged patch has whitespace errors.", file=sys.stderr)
        return 1
    if not run_public_delta_scan(["staged"]):
        print("Commit rejected: staged content did not pass the trusted public-history scanner.", file=sys.stderr)
        return 1
    return 0


def run_push_check(stdin_text: str) -> int:
    ok, message = check_current_identity()
    if not ok:
        print(message, file=sys.stderr)
        return 1
    updates, error = parse_push_updates(stdin_text)
    if error:
        print(error, file=sys.stderr)
        return 1
    public_refs = [
        update.remote_ref for update in updates
        if not update.remote_ref.startswith("refs/tags/") and not update_is_zero(update.local_sha)
    ]
    if not scan_public_ref_names(public_refs):
        print("Push rejected: remote ref names did not pass the trusted public-history scanner.", file=sys.stderr)
        return 1
    ok, message = inspect_push_updates(updates)
    if not ok:
        print(message, file=sys.stderr)
        return 1
    return 0


def run_commit_message_check(message_path: str) -> int:
    ok, message = check_current_identity()
    if not ok:
        print(message, file=sys.stderr)
        return 1
    if not run_public_delta_scan(["message", message_path]):
        print("Commit rejected: the proposed message did not pass the trusted public-history scanner.", file=sys.stderr)
        return 1
    return 0


def run_public_delta_scan(args: list[str]) -> bool:
    try:
        result = subprocess.run(
            [sys.executable, "scripts/scan_public_git_delta.py", *args],
            check=False,
            capture_output=True,
            text=True,
            timeout=150,
        )
    except (OSError, subprocess.TimeoutExpired):
        return False
    return result.returncode == 0


def scan_public_ref_names(ref_names: Iterable[str]) -> bool:
    names = [name for name in ref_names if name]
    if not names:
        return True
    try:
        with tempfile.TemporaryDirectory(prefix="moondog-ref-name-scan-") as temp:
            message = Path(temp) / "remote-refs.txt"
            message.write_text("\n".join(names), encoding="utf-8")
            return run_public_delta_scan(["message", str(message)])
    except OSError:
        return False


def main(argv: list[str] | None = None) -> int:
    args = list(sys.argv[1:] if argv is None else argv)
    if args == ["commit"]:
        return run_commit_check()
    if len(args) == 2 and args[0] == "commit-message":
        return run_commit_message_check(args[1])
    if args == ["push"]:
        return run_push_check(sys.stdin.read())
    print("Usage: verify_repo_write.py {commit|commit-message MESSAGE_FILE|push}", file=sys.stderr)
    return 2


if __name__ == "__main__":
    raise SystemExit(main())
