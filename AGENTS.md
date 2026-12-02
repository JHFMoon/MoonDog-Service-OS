# Repository engineering safeguards

## Source of truth and storage

- GitHub branches and pull requests are the durable source of engineering work. Treat the cloud checkout, caches, and generated artifacts as disposable execution space.
- Resume from the existing `#799` checkpoint and checkout. Reuse the current clone; do not create another clone or worktree without a concrete need.
- Preserve local commits and staged work before switching branches. Push verified, synthetic-only work to an authorized branch when the privacy preflight passes.
- Keep generated packages and test caches out of Git. Historical GitHub release packages are evidence and must not be deleted as a storage cleanup shortcut.

## Public data boundary

- Treat every public GitHub surface as public: commit metadata and messages, source, tests, documentation, issue and pull request text, CI logs, release notes, and packages.
- Use exclusively synthetic operational examples. Never copy dealership, customer, employee, VIN, repair order, credential, or Workspace contents into the repository or CI.
- Do not use a real personal email as a Git author or committer address. Do not print identity values in diagnostics or logs. Use the authenticated GitHub account's verified GitHub no-reply identity.
- Unknown provenance or privacy scan results fail closed. Do not weaken scanners, remove a failing historical finding, or rewrite history without explicit authorization for exact refs.

## Commit and push preflight

- Before the first commit or push in a checkout, run `python3 scripts/install_repo_hooks.py`. It activates `.githooks` only when no different hook path is already configured; investigate a custom path rather than replacing it.
- The hooks verify the authenticated GitHub account against the current author and committer, scan staged content and commit messages, and check outgoing commit identities and content before a push. Keep them enabled for every commit and push.
- If the hook configuration is missing, identity cannot be verified, or a scanner cannot complete, stop before committing or pushing. Never work around a failed preflight.
- Local hooks do not run for GitHub API or web edits. Keep the repository's protected reviews, required checks, and public-boundary CI in force for those writes; do not describe local hooks as protecting API writers.

## Release and data integrity

- Preserve Workspace contents, store identity, historical records, manual overrides, backups, and recovery evidence in all implementation and synthetic tests.
- A passing local test is not a merge, publication, installed-version proof, or acceptance closure. Require the exact-head protected checks and guarded delivery path before marking criteria complete.
- Stable promotion requires separate explicit authorization. Do not modify Stable tags or historical release assets during routine engineering or storage cleanup.
