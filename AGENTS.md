# Repository engineering controls

These rules apply to implementation, review, testing, and release work in this repository.

## Durable work and storage

- GitHub branches and reviewed commits are the durable source of engineering work. Treat the cloud checkout as disposable execution space; keep verified work on an authorized branch and verify the remote head after a push.
- Reuse the active checkout and existing worktrees. Create another worktree only when isolation is needed. Avoid duplicate clones, package caches, and copied release packages. Remove only generated artifacts and caches confirmed disposable.
- Preserve local-only commits, staged changes, active branches, release integrity, and recovery evidence. Retain published historical release packages on GitHub and keep the versions required by updater integrity and recovery policy. Do not rewrite history or discard unrelated work.
- If a history migration is separately authorized, keep one independently verified recovery bundle outside the repository; verify its hash and refs and do not upload it.

## Data and public surfaces

- Use exclusively synthetic operational data in code, fixtures, tests, browser sessions, screenshots, and other evidence. Never read from or copy a dealership Workspace, OneDrive, customer, employee, repair order, VIN, credential, private personal information, dealership identity, or other real operational data into a public repository surface.
- Treat Git content, commit metadata, branch names, CI output, release artifacts, pull requests, issues, and comments as public. Keep private identity and real operational data out of each surface.
- Preserve `.gitignore` protections and the trusted current-tree, contextual-history, and strict-history scanners. Fix findings without weakening scanners or bypassing their checks.
- Do not modify actual dealership Workspaces or use their data for tests.

## Git identity and write controls

- Before every commit and push, use the repository's supported hook installer and verify the current Git author and committer against the authenticated GitHub account's verified no-reply identity. Fail closed if identity verification is unavailable; never use a private email or bypass hooks.
- Commit hooks scan staged content and commit messages. Push hooks inspect every outgoing commit, changed file version, path, ref name, and public history. They reject ignored operational paths, local tag pushes, and branch deletion pushes.
- Do not use `--no-verify`, disable scanners, or substitute an unverified identity. If a hook rejects an action, preserve the evidence, correct the cause, or stop at the protected gate.

## Review, release, and recovery

- Preserve protected reviews, packaging, privacy, security, backup, Workspace, and guarded-merge requirements. Do not self-approve or claim publication from local tests.
- Preserve Workspace contents, store identity, original reports, manual overrides, historical data, and recovery evidence.
- Record verification against the exact commit head. Distinguish software tests, synthetic pilot evidence, and real-world rollout.
- Beta publication requires reviewed, verified source and the protected publication path. Do not promote Stable without separate explicit authorization.
