# MoonDog Engineering Continuation Ledger

This is a non-sensitive execution checkpoint, not proof of a continuously running coding agent. Always reconcile it against the latest GitHub commits, pull requests, manifests, workflow runs, and protected release policy before acting.

**Current closure-policy override — 2026-10-19 (owner-directed):** No issue may be held open solely because the owner has not performed a live Windows, Edge, OneDrive or browser test. Remove mandatory physical validation and owner-attestation gates from #164/#58; treat `docs/EDGE-ONEDRIVE-FIELD-VALIDATION.md` only as a voluntary diagnostic protocol. The remaining synthetic engineering tests, reliability/security requirements, protected exact-head checks and Beta provenance stay mandatory. This directive supersedes historical references to mandatory field evidence in the dated checkpoint entries below. Live #164 software criteria 164-02…09 (minus the former field-only 164-01) are not all verified and #164 must stay open for those reasons, not for missing browser testing.

## Current execution authority

Use the [maintained GitHub checkpoint in #799](https://github.com/JHFMoon/MoonDog-Service-OS/issues/799#issuecomment-7376800915) for exact main/PR heads, published versus staged versions, CI evidence, protected approvals and the next executable action. Update that checkpoint in place rather than appending competing current snapshots here. Re-query GitHub before acting; every dated entry below is historical evidence, not current authorization or release status. The live issue acceptance registry and issue-specific requirements remain authoritative for closure.

## Temporary private engineering recovery storage

GitHub is the permanent source of MoonDog software and engineering work. Google Drive is temporary private recovery storage only, used when needed for verified recovery, authorized history remediation or engineering preservation. A Drive backup is not an authoritative software source, accepted installation, or published release.

Preserve verified engineering on an authorized, privacy-safe GitHub branch or pull request as soon as the required checks permit. Treat cloud filesystems and Drive as disposable execution or recovery space, never the only home of engineering work. Reuse the existing checkout, avoid redundant worktrees and checkout copies, and remove only generated artifacts confirmed to be disposable after their evidence is no longer needed.

Before each commit and push, verify the author and committer use the repository-approved privacy-safe Git identity and that no private personal, dealership, customer, or employee information is entering a public repository surface. Run the required privacy checks against the exact content and history being published. Use synthetic operational data and fixtures exclusively.

Before and after every upload, use only a dedicated MoonDog engineering recovery folder and verify that the folder and uploaded object remain owner-only with restricted sharing. Never enable public links, external sharing, or additional collaborators. If owner-only access or sharing state cannot be verified, do not upload or rely on the object. Do not search, open, change, move, or delete unrelated Drive files.

Use exclusively synthetic engineering data. Never upload dealership operational data, credentials, customer records, employee information, Workspace contents, or unredacted operational evidence. Encrypt sensitive recovery archives before upload. Keep the decryption key separately recoverable from the archive, under independent access control; never store the key in GitHub or alongside the archive. If an archive cannot be safely encrypted or its key cannot be independently recovered, do not upload it.

Before relying on a backup, verify its integrity after upload and perform an actual restore into an isolated recovery location. Record the verification method and outcome privately. Maintain a private inventory with each backup's purpose, creation date, retention requirement, and deletion eligibility. Keep the inventory, Drive links, account identifiers, archive contents, and decryption material off all public repository surfaces and GitHub issues, pull requests, logs, and artifacts.

When a backup is no longer required for recovery, rollback, history remediation, or acceptance, request explicit owner approval to delete it. After approval, remove only the exact inventoried backup object and verify that unrelated Drive content remains untouched. Never delete an obsolete backup before approval. If ownership, access, integrity, key recovery, restoration, or retention status is uncertain, preserve the object and record the blocker privately.

## Historical engineering checkpoint — October 28, 2026 UTC

This replaces the October 19 live handoff below; older material is retained as history only. Reconcile against GitHub before acting. This ledger does not imply a background agent.

- **Main:** `45303afa248212b77f25c5ad024f8fb406e284c2`.
- **Beta:** `0.10.18-beta.191`, manifest SHA-256 `179d1d2c995bbfbb0340f29f6b0c5a13d5fb729f0900264408414554b83e0a8c`.
- **Stable:** `0.10.17`, manifest SHA-256 `10d9801feb53063c5b88ea69e3250622b498bfbef04aef58cd8f1ffe08bf6141`; unchanged.
- **Protect Main:** ruleset #24665513 is active, requires pull requests and strict Publication Check from Actions app 15368, forbids deletion/non-fast-forward updates, and has no bypass actors.
- **Closed/merged:** #566, #567, #570, #589 and #591. Issue #60 was closed by verified closure run #40696274472. #164 remains closed. Open parent issues are #58, #59, #61 and #571; #212 remains deferred.
- **Open PRs:** #590, exact head `30a1289f2a7e0566338a0432af64d5525d86d661`, based on main `45303afa248212b77f25c5ad024f8fb406e284c2`; and #592, this documentation refresh. #592's exact-head checks and review run after this ledger update. It defers Store Overview and Open RO Daily Focus rendering independently, refreshes each on its owner view, and includes synthetic regressions for owner-view activation, visible updates, hidden invalidation, date rollover, cancellation, helper boundaries, and extracted renderAll harnesses.
- **#590 exact-head evidence at this checkpoint:** Publication Check #40700740847 failed at runtime/package parity because Beta .191 predates this runtime; Clean Install Proof #40700740820 had passed before this checkpoint was written; Codex review on this exact head was still running. Prepare Beta Package #40700733588 and Guarded PR Merge #40700733541 failed at token creation because GitHub Actions reports `[@octokit/auth-app] appId option is required`. No package was pushed and #590 was not merged.
- **Verified source-lineage increment:** PR #533 exact head `a2b66b53560abc10a52f87a92e249953c60cdd02` passed Publication #40330562702, Clean Install #40330562633 and Codex review with no findings; merge `629984be990655ebf926726c4038dddd8adcc1b1`. #59-01 remains partial.

### One prioritized execution queue

1. Complete the one required repository setup: install/authorize the scoped MoonDog Release GitHub App and configure Actions secrets `MOONDOG_RELEASE_APP_ID` and `MOONDOG_RELEASE_APP_PRIVATE_KEY`, plus repository variable `MOONDOG_RELEASE_APP_LOGIN` with the exact `<slug>[bot]` login. Workflows require Actions read, Contents write, Issues write and Pull requests write. The available GitHub connector cannot install the App or manage repository secrets/variables.
2. Resume #590 at its exact current head: complete review and Clean Install Proof, build and verify a package matching that runtime, rerun Publication Check, and merge only through authorized protected conditions.
3. After #590, continue P0 #59 source authority, conflicting evidence, scheduler and recovery criteria, reusing merged #532/#533 proof and avoiding duplicate work.
4. Continue remaining measurable #58 and #61 operational criteria. Report-layout learning for Trade AR, Appointment Activity and Menu Sales is already present in Beta .191; this is not evidence that unattended releases work.
5. Keep #212 deferred.

Stable, Workspace and private data were not changed. Public test fixtures remain synthetic. No installation, Windows/Edge/OneDrive field test, or continuous execution is claimed.

## Historical engineering checkpoint — October 18, 2026 Pacific (October 19 UTC) — superseded

**This is a retained historical snapshot and does not supersede the current October 19 checkpoint above.** For current status use the linked matrix and live GitHub evidence.

- **Main:** `a970bb7ee04b949d23a9db59c6969385a7edd55d`, trusted Beta 113 merge from PR #258.
- **Published Beta:** `0.10.18-beta.113`; exact live manifest SHA-256 `dbdaabb552f47cfbbdd98a20a8ed7289a4bd71cfe65a1d6322a62d00333fac4a`. Package URL is `https://raw.githubusercontent.com/JHFMoon/MoonDog-Service-OS/main/updates/packages/moondog-0.10.18-beta.113.json`.
- **Stable:** `0.10.17`, unchanged; no promotion, migration or installed Windows confirmation.
- **Protected source merges:** PR #253 Daily Walk calendar (merge `7b2194afffef0edb0a1df1760ae6e6859c85aa91`); PR #255 corrected release regression (merge `b451852bc792d4d146477874e7cf11a0d831a78c`); PR #257 invalid administrative dates (merge `edcf56a56e9dbdca49b0f6d17f56c552ad8e5e2d`).
- **Trusted Beta merges:** PR #256 Beta 112 (merge `5fbe82d16e71f0754ab1d5400269d02357056fc3`); PR #258 Beta 113 (merge current main). Superseded failed package PR #254 closed without merge.
- **Latest exact-head verification:** Beta 113 package PR #258 head `de656aa5514b3c808a80818dcb9e077a3bcb3188`; Publication Check run `39186603987` / job `117850235313` success, Clean Install Proof run `39186605860` / job `117850240324` success, both GitHub Actions source app `15368`. Latest logs report 79 Python and 365 Node tests passed, zero failures; browser/Meeting and synthetic package install checks passed. Post-merge live manifest checked separately.
- **Review evidence:** PR #257 year-zero date edge case corrected at `0e230b14c9eb3c5dc66589bacaf4d69fc3ff9a30`, synthetic regression commit `4134420e0af8ca4b3e896aef036f161b2ccc8431`; substantive review thread resolved. No unresolved review finding was present at that protected merge; later PR #259 review correctly identified a separate historical-revision edge case not covered by PR #257.
- **Verified acceptance criteria:** #60 60-04 (configured manager workdays, including selected Sunday and excluded Monday). **60-08 is PARTIALLY COMPLETE, NOT VERIFIED COMPLETE:** current administrative dates now reject impossible/year-zero values, but production `adminCloseoutState` still counts malformed prior dates in `closeout.revisions` as missed promises. The P2 review on PR #259 surfaced this untested legacy/import path. #60 and #59 remain open.
- **Open roadmap issues:** #164, #58, #59, #60, #61, #212. None should be closed without all respective closure conditions. #212 trend-aware coaching deferred behind source/operational reliability.
- **Open PRs:** #259 documentation-only acceptance checkpoint (new P2 review finding about invalid historical revision dates; correct docs and require fresh exact-head CI before protected merge); draft #220 Workspace history isolation remains blocked for missing authorized overlapping-root regression. No bypass or reattempt of denied operation. Restricted #183 and #189 untouched.
- **External field gap:** Windows/Edge/OneDrive folder picker, startup/hydration, true multi-computer behavior and measured hardware performance require separately collected evidence per `docs/EDGE-ONEDRIVE-FIELD-VALIDATION.md`. Synthetic Chromium and clean-install CI do not prove that field behavior.
- **Remaining engineering:** P0 #164/#59 storage recovery and read-back/concurrency fault matrix, source authority, #58 measurable startup/latency p50/p95, #60 broader manager RO/carryover workflow completeness, #61 user preferences/lineage/release notes and other regressions, and deferred #212 sustained coaching. Source/program test work is partial; only criterion 60-04 above is now fully verified complete. Current-date validation is published but historical revision handling still blocks criterion 60-08. Beta 112 changelog references the release-test repair (#255) rather than clearly naming the operational calendar change (#253); document and improve future release-note provenance without bypassing trusted workflow rules.
- **Exact next executable engineering action:** when an authorized code-branch operation is available, add a real-function synthetic `adminCloseoutState` regression with malformed prior commitment dates and valid missed revisions; reject malformed historical dates/timestamps when counting `missedRevisions` without losing legitimate misses. Verify protected source PR and trusted Beta before upgrading 60-08. A separate new branch creation on 2026-10-18 Pacific was blocked by OpenAI safety checks; do **not** retry it via another route. Meanwhile continue independent #164/#59 interrupted storage-write, stale-handle and read-back-mismatch investigation read-only; protect Workspace and Stable.

## Standing guardrails
- Approved direction: scalable, offline-capable Fixed Operations platform; progressive modernization; action-first command center; constrained autonomous internal operations.
- Routine verified changes may enter Beta only through approved gates. Stable promotion always requires separate explicit authorization.
- Customer, VIN, employee, repair-order, source-report, Files To Learn, backup, and Workspace data never belong in this public repository.
- Work in small, independently testable increments. Do not skip a failing check or claim an unverified publication.
- An agent needs a separately configured, authorized runner to resume execution after a session ends. No continuously running code agent has been verified here.

## Historical GitHub checkpoint (October 18, 2026, Beta 99; superseded)

**Read this first as a dated snapshot.** Re-fetch public `main`, open issues/PRs, CI and the live manifest whenever resuming. The older October 17 record below is preserved only as historical evidence; its Beta, PR and local-branch statuses are not current.

- Last verified `main`: `9d8d3ce7cf8ed45297811a85b6e3644995be8b44`.
- Manifest Beta: `0.10.18-beta.99`, SHA-256 `34e3b982012688c6b0821e47ded75ecc6f73429387712bb52fc783ae80611277`. Published **does not mean installed**.
- Protected Stable: `0.10.17`; no promotion authorized.
- Six open issues: **#164, #58, #59, #60, #61, #212**. #212 remains explicitly deferred.
- Merged/verified increments: PR #219 bounded backup scan, PR #221 Beta 98, PR #222 Windows/Edge field-validation guide, **PR #223** fail-closed OneDrive recovery journal/installer UI preflight (squash `70db8c773f0b381286597da97fcf100c81aacfcb`), and **PR #226** trusted Beta 99 publication (`f6c5a46c64e890d3d146b11fcd4ef1ca8d30fc80`). PR #223's last exact-head Publication Check and Clean Install Proof passed, and the substantive review thread was resolved.
- **Draft PR #220**, `feature/59-history-workspace-isolation-20261018`, head `56e0d2224aa6c49a1f487897996b7d2e61216239`: production cache-generation safeguard is preserved but the needed *new* overlapping-workspace regression write was blocked by tool safety. Existing CI green is not sufficient for merge. Do not bypass denial or merge this draft.
- **PR #224 merged** as `9d8d3ce7cf8ed45297811a85b6e3644995be8b44` after exact-head Publication Check, Clean Install Proof and P2 review correction. Its 240-cycle test flushes each completed Home, Meeting, Performance and Open RO visit, checks cache reuse, and verifies source/day refresh. This is synthetic coverage, not a real hardware speed benchmark.
- **PR #225**, `docs/61-refresh-continuation-ledger-20261018`: this date-stamped continuation update. This documentation-only PR must pass current exact-head checks and protected merge.
- **Draft PR #227**, `fix/61-reviewed-beta-release-notes-20261018`: removes generic post-merge Beta note override so the existing builder can summarize the reviewed commit title. Protected workflow/test modification **not yet reviewed or merged**; do not auto-merge before validation.
- Real Windows Edge/OneDrive, installed dashboard, and hardware startup/memory metrics have **not** been verified. Field protocol: `docs/EDGE-ONEDRIVE-FIELD-VALIDATION.md`. Do not upload raw traces or protected operational files.

**Next executable sequence:** Merge this documentation PR #225 through fresh exact-head CI after bringing forward current `main`. Review the protected workflow/test diff in draft PR #227 independently before any merge, keep #220 draft under its denied regression-writing constraint, then continue remaining #164/#58/#59/#60/#61 work with real Windows Edge evidence only where available.

## Verified baseline at checkpoint (October 17, 2026)
- Public `main`, local `main`, and the recovery work branch base: `50ebbdfdfe5386fa77a90883eeac16317ed36f68`.
- Public Stable manifest: `0.10.17`, package SHA-256 `10d9801feb53063c5b88ea69e3250622b498bfbef04aef58cd8f1ffe08bf6141`.
- Public Beta manifest: `0.10.18-beta.85`, package SHA-256 `cce5cf59a07b76ec69222b69c095aa269efa354dc547dc1fbae177953cf748a9`; the public manifest was independently read from `main`.
- The previously reported local Beta 86 package and SHA-256 `4f9b3958374ac835dcb3cd3e7fccacd38479870f1219e42903e466d9eb489842` were not present in the checkout, Git refs, or session artifacts. A replacement local candidate was built from the current recovery source as `0.10.18-beta.86`, SHA-256 `1a149c10b6c7b4ae340846e80d2618ec89cb90ff7f20bc287f43614340993515`. It is verified but unpublished; do not treat the old reported digest as evidence.
- Exact-head GitHub CI for PR #190 exposed two public-history tests that depended on bytecode objects present only in local agent-checkpoint refs. Follow-up commit `c41dab1b42ba0bbcd7c03f6df6ec09e014ef779d` removes those unnecessary synthetic-test bytecode allowlists and makes the regression test self-contained. The follow-up passes local Python and JavaScript suites but has not been pushed; rerun exact-head checks after it is pushed. Local all-ref audits may still flag local-only checkpoint objects, which are not part of GitHub's public refs.
- PRs #184 and #185 are represented in current `main`; #185 is closed. PR #186 and #187 are open with successful Publication Check and Clean Install Proof runs on their observed heads. PR #189 is open and draft; its exact-head checks passed and its synthetic selection/isolation tests passed, but it has no review and remains unapproved.
- PR #183 is open and draft, based on an older `main` commit, with no review. Its branch contains a strict positive/negative/revoked/quoted-token parser and regression tests, and its workflow checks out the trusted parser from `main` and rechecks live PR consent before merging. This local source change applies that parser to the active guarded-merge checks and the other consent-validation helpers; it still requires a current base, independent security review, and required exact-head checks.
- PR #182 remains draft and behind current `main`; PR #144 is behind its older base. Neither should be treated as ready to merge.
- This checkout contains uncommitted recovery work. Local tests do not constitute GitHub CI on a new commit.
- Issue #161's current runtime already keys Meeting/Performance reuse on the business date and the 18:00 working-day boundary. Local regression coverage now verifies midnight refresh, one-time close/open cutoff refresh, unchanged-state reuse, and stale-navigation cancellation; the issue remains open remotely until reviewed/published.

## Automation status
On the observed public `main`, Publication Check is scheduled Monday at 11:23 UTC and the public-history audit runs daily at 09:23 UTC. Clean Install Proof currently runs on pull requests and manual dispatch, not on a schedule. Therefore the installed Monday workflow does not yet guarantee a Chromium clean-install proof before the 10 AM Pacific review.

This local change moves the weekly full verification to Clean Install Proof at 13:23 UTC Monday and removes the duplicate Publication Check schedule. It is not installed on GitHub until reviewed and merged. The job runs regression, publication, module-sync, deterministic ZIP, Chromium clean-install, TV/navigation, and Beta install/launch checks; GitHub schedule delivery can be delayed.

No unattended code-editing agent or authorized persistent runner was verified. GitHub Actions provides scheduled checks and guarded packaging, not autonomous code editing. A separately configured and authorized runner is still required for changes to be researched, implemented, reviewed, and submitted after this session ends.

## Autonomous execution status
The repository contains GitHub Actions for verification, packaging and publication; this alone is **not** an autonomous coding agent. Before enabling recurring engineering work, verify a real authorized runner, supported identity and permission boundaries, budgets, safe stop/rollback, and an on-call owner for security findings. Do not create unbounded continuous work or claim background progress without those capabilities.
