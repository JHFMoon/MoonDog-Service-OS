# Repository engineering controls

## Source of truth and execution storage

- GitHub branches, pull requests, and protected releases are the durable source of engineering work. Treat cloud execution storage as disposable; preserve verified changes in a privacy-safe, authorized GitHub branch as soon as the applicable gates allow it.
- Before removing local state, confirm that every required commit and uncommitted change is preserved. Keep one checkout where practical; do not create duplicate clones or worktrees without a concrete isolation need.
- Keep generated packages and test caches local and disposable. Do not delete, replace, or rewrite published release history or assets as a storage cleanup measure.

## Privacy and synthetic data

- Use exclusively synthetic operational data in code, tests, fixtures, screenshots, logs, issues, pull requests, comments, artifacts, and release materials.
- Never add personal, dealership, customer, employee, advisor, technician, repair-order, VIN, contact, credential, or Workspace information to any public repository surface. `.gitignore` is not a privacy boundary.
- Run the repository's privacy and publication checks for the exact proposed public change. Preserve scanner failures as blockers; do not suppress findings or weaken checks.

## Git identity and write checks

- Configure the tracked local hooks after cloning: `git config --local core.hooksPath .githooks`. Keep the hooks executable.
- Before every commit, verify that Git author and committer names and emails match the authenticated GitHub account and that both emails use that account's GitHub no-reply identity. The pre-commit and commit-message hooks enforce this and scan staged content.
- Before every push, inspect the exact outgoing refs and heads. The pre-push hook verifies privacy-safe identities, fast-forward ancestry, protected tag/deletion rules, ignored paths, whitespace, and the trusted public-history scan. Do not bypass the hooks or retry a blocked push without a relevant correction.
- A local hook is an additional guard, not a replacement for required protected reviews, CI, package verification, publication checks, or guarded merge.

## Preservation and release boundaries

- Preserve Workspace contents, store identity, source reports, manual overrides, historical data, and recovery evidence. Never use live dealership data for development or acceptance tests.
- Treat a branch as durable only after its remote ref is verified. Keep protected packaging, privacy, security, review, and publication gates mandatory. Do not promote Stable without separate explicit approval.
