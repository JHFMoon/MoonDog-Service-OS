# Repository engineering controls

These rules apply to implementation, review, testing, and release work in this repository.

## Durable work and storage

- GitHub branches and reviewed pull requests are the durable source of engineering work. Treat the cloud checkout as disposable execution space; keep verified work on an authorized branch and verify the remote head after a push.
- Reuse the existing checkout. Avoid duplicate clones, worktrees, package caches, and copied release packages. Remove only generated artifacts or caches confirmed to be disposable.
- Retain historical release packages only as required by the supported updater, integrity-verification, and recovery policy. Do not duplicate them in cloud storage or remove published packages or protected tags as a storage cleanup.
- Preserve local-only commits, staged changes, branches, release integrity, and recovery evidence. Do not use destructive history operations or discard unrelated work.

## Data and public surfaces

- Use synthetic operational data exclusively. Never place dealership, customer, employee, RO, VIN, Workspace, credential, or private identity information in source, fixtures, tests, commit metadata, logs, artifacts, pull requests, or other public repository surfaces.
- Treat Git content, commit metadata, CI output, release artifacts, and pull request discussion as public. Run the repository's trusted privacy and history scanners; fix findings without weakening scanners or rewriting protected history.
- Do not modify real dealership Workspaces or use their data for tests.

## Git identity and write controls

- Before committing or pushing, authenticate GitHub CLI and install the repository hooks with `python3 scripts/install_repo_hooks.py`.
- The commit hook must verify both author and committer against the authenticated GitHub account's no-reply identity and scan staged content. The commit-message hook scans the proposed message. The pre-push hook checks every outgoing commit, changed path, whitespace, and public-history scan.
- Do not bypass hooks with `--no-verify`, disable scanners, or substitute an unverified identity. If a hook rejects an action, preserve the evidence, correct the cause, or stop at the protected gate.
- Never push tags or delete branches through ordinary development pushes. Use protected release procedures for packages and tags.

## Review, release, and recovery

- Preserve protected reviews, packaging, privacy, security, and guarded-merge requirements. Do not self-approve or claim publication from local tests.
- Keep Stable unchanged unless separately authorized. Preserve Workspace contents, store identity, original reports, manual overrides, historical data, and recovery evidence.
- Record verification against the exact commit head and distinguish software tests, synthetic pilot evidence, and real-world rollout.
