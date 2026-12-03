# Lumiverse Workshop v0.2.0 — Source Manifest

Cumulative editable extension source including token usage graphs, preset comparison, agent workspace controls and the curated What's new dialog. Package and manifest version are 0.2.0; announcement identity remains independently maintained in `src/update-notice.ts`. Distribution bundles are included for extension updates. No Studio or upstream/core source is included.

## Files

- `.gitignore`
- `CHANGELOG.md`
- `MANIFEST.md`
- `README.md`
- `VERIFICATION.md`
- `assets/workshop-icon.png`
- `bun.lock`
- `dist/backend.js`
- `dist/frontend.js`
- `package.json`
- `scripts/build.mjs`
- `scripts/check-agent-workspace.mjs`
- `scripts/check-backup-settings.mjs`
- `scripts/check-find-replace.mjs`
- `scripts/check-fullscreen-editing.mjs`
- `scripts/check-issue-review.mjs`
- `scripts/check-prompt-manager.mjs`
- `scripts/check-reference-comparison.mjs`
- `scripts/check-reference-view.mjs`
- `scripts/check-token-graph.mjs`
- `scripts/check-update-notice.mjs`
- `scripts/check-variable-sandbox.mjs`
- `scripts/workshop-fixture.mjs`
- `spindle.json`
- `src/agent-backend.ts`
- `src/agent-change-view.ts`
- `src/agent-changes.ts`
- `src/agent-core.ts`
- `src/agent-macros.ts`
- `src/agent-markdown.ts`
- `src/agent-resizer.ts`
- `src/agent-workspace.ts`
- `src/backend-core.ts`
- `src/backend.ts`
- `src/backup-core.ts`
- `src/backup-manager.ts`
- `src/backup-settings.ts`
- `src/find-replace.ts`
- `src/frontend.ts`
- `src/prompt-manager-core.ts`
- `src/prompt-manager.ts`
- `src/reference-backend.ts`
- `src/reference-diff.ts`
- `src/reference-view.ts`
- `src/shared.ts`
- `src/update-notice-backend.ts`
- `src/token-analysis.ts`
- `src/token-view.ts`
- `src/update-notice-view.ts`
- `src/update-notice.ts`
- `src/uuid.ts`
- `src/workshop-core.ts`
- `test/agent-changes.test.ts`
- `test/agent-macros.test.ts`
- `test/agent.test.ts`
- `test/backend-core.test.ts`
- `test/backup-core.test.ts`
- `test/backup-settings.test.ts`
- `test/find-replace.test.ts`
- `test/frontend-layout-contract.test.ts`
- `test/issue-review.test.ts`
- `test/pipeline-mock.test.ts`
- `test/prompt-analysis.test.ts`
- `test/prompt-manager.test.ts`
- `test/reference-diff.test.ts`
- `test/reference.test.ts`
- `test/token-analysis.test.ts`
- `test/update-notice.test.ts`
- `test/variable-sandbox.test.ts`
- `test/workshop-core.test.ts`
- `tsconfig.json`

## Evidence and rollback

Synthetic browser screenshots are in `test-evidence/`; verification scope, limitations and feature-specific rollback paths are recorded in `VERIFICATION.md`. Dependencies, private configuration and runtime account data are excluded from this source manifest.

## Text/EOL policy

Existing source encodings and line endings are preserved. New source files use UTF-8 and LF; generated bundles follow the build output conventions.
