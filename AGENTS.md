# Repository engineering and data safety

## Source of engineering work

- GitHub branches and reviewed pull requests are the durable source of engineering work. Treat cloud execution storage as disposable only after all unique changes, commits, and evidence are preserved.
- Reuse the existing checkout. Create another checkout or worktree only when parallel isolation is necessary and the storage cost is understood.
- Remove only generated files or caches verified as reproducible and unnecessary. Never delete historical GitHub release packages or unique engineering evidence to save space.

## Public data boundary

- Treat every tracked file, fixture, commit message, build artifact, pull request, workflow log, and release as public.
- Use exclusively synthetic operational data. Never copy real dealership, store, customer, repair-order, VIN, employee, credential, private email, or Workspace information into the repository or its public surfaces.
- Keep synthetic stores and browser profiles isolated. Do not use an actual dealership Workspace for tests, recovery, migration, or demonstrations.

## Git identity and privacy checks

- Before committing or pushing, use a Git author and committer identity that is privacy-safe and matches the authenticated GitHub account's generated no-reply identity. Never expose a private personal address in repository metadata, scripts, output, or logs.
- Install the repository hooks in each checkout with `python3 scripts/install_git_hooks.py`. Do not bypass them with `--no-verify`.
- Before committing, run `python3 scripts/scan_public_git_delta.py staged` and `python3 scripts/verify_repo_write.py commit`. Let the commit-message hook validate the message. The pre-push hook must validate the exact proposed ref updates and public Git delta.
- Keep privacy and security scanners enabled. Fix the offending content or identity; do not weaken, skip, or reconfigure scanners to make a check pass.

## Workspace, recovery, and release integrity

- Preserve Workspace contents, store identity, original reports, manual overrides, history, and recovery evidence. Do not silently install, migrate, reset, or repair a user's installation.
- Apply only explicitly authorized application-only repair, verify restored application bytes, and fail closed on unknown package authority, denied permissions, wrong roots, or unresolved recovery.
- Keep required packaging, privacy, security, owner-review, and CI gates intact. Never self-approve or bypass a protected review. Do not rewrite history, retarget tags, or perform non-fast-forward updates without explicit approval scoped to exact refs and expected heads.
- Do not promote Stable without separate explicit approval.
