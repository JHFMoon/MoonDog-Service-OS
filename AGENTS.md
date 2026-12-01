# Repository engineering rules

## Source and workspace

- GitHub branches and reviewed commits are the durable source of engineering work. Treat the cloud filesystem as disposable execution space: commit verified work to a scoped branch and preserve it remotely only after privacy checks pass.
- Reuse the existing checkout and worktrees. Do not create duplicate repository copies for parallel tasks. Keep generated packages and dependency caches out of Git; retain historical release packages already published by GitHub.
- Use one private, verified recovery bundle only when a task needs a history migration. Keep it outside the repository, verify its hash and refs, and do not upload it.

## Privacy and test data

- Use exclusively synthetic operational data in code, fixtures, browser tests, and screenshots. Never read from or copy a dealership Workspace, OneDrive, customer, employee, repair-order, VIN, credential, or other real operational data into a public repository surface.
- Keep real operational data out of source files, commit messages, branches, release artifacts, Actions logs, and public issues. Existing `.gitignore` rules and the `Publication Check` current-tree, contextual-history, and strict-history scanners are required safeguards; do not weaken or bypass them.
- Before every commit and push, install the repository hooks with `python3 scripts/install_git_hooks.py`. The hooks verify the Git author and committer against the authenticated GitHub account's no-reply address, reject ignored operational-data paths, and reject local tag or branch deletion pushes.
- If a privacy scan finds existing public history, identify the exact refs and preserve a private recovery copy. Never rewrite `main`, Stable tags, or unrelated refs. Any non-fast-forward ref migration requires explicit approval of its exact expected-head plan and an expected-head lease.

## Verification and releases

- Use the test commands defined in the repository workflows. Keep synthetic acceptance separate from software acceptance and real-dealership rollout.
- Preserve packaging, privacy, review, publication, backup, Workspace, and release gates. Merge through the guarded mechanism when eligible; never self-approve or bypass a failed control.
- Beta publication requires reviewed, verified source and the protected publication path. Do not promote Stable without separate explicit authorization.
