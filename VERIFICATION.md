# 0.2.0 announcement update — 2026-12-03

- Overlaid all 71 archive files onto the Workshop base checkout; every file matched before extraction.
- Added the token category/prompt graphs, mock recalculation and pinned comparisons to the existing 0.2.0 in-extension What’s New. Advanced announcement revision to `2026-12-workshop-02-tokens` so previously acknowledged accounts can see the update.
- PASS: typecheck, 113 tests and rebuilt frontend/backend bundles. PASS: What’s New browser journey at 1440px and 390px, including acknowledgement, reopening, previous revision, error retry and teardown.

# Token graph — 2026-12-03

- PASS: `bun run verify`: TypeScript, 113 unit tests, distribution build. New tests cover SDK/current transport count shapes, unavailable counts, grouping, repeated contributions, excluded duplicates, empty categories and ambiguous IDs.
- PASS: `scripts/check-token-graph.mjs` in headless Edge at 1440×1000, 768×1000 and 390×1000. Controlled mock host/tokenizer, real distribution frontend. Keyboard category navigation, header/child/zero bars, mock select reassembly, pinned token delta, prompt editor navigation, runtime drill-down, failure/retry, close during pending count, zero preset writes, no page errors or document overflow. History fixture omits content and supplies assembled-message bounds. Screenshots: `test-evidence/token-graph/focus-*.png`.
- PASS: native Spindle checkpoint, mock preview at phone/tablet/desktop: Workshop opens and exposes Tokens, no reported page/layout errors. First attempt against sandboxed server timed out; repeated against reachable temporary preview passed.
- PASS: bundle audit: closed dependency graphs, within byte budgets, no findings. Source identity is not certified by this static tool; bundles are rebuilt from this folder by `bun run build`.
- LIMITATION: workbench static validator uses SDK 0.6.84 versus this project's pinned 0.6.31; reports existing variable/message union incompatibilities, bundled JS type narrowing and unresolved `marked`, `dompurify`, Bun/Node test declarations. No token-module diagnostic was reported. Local pinned-SDK typecheck passes.
- NOT RUN in a real installed Lumiverse host: live tokenizer/model resolution, provider precision, actual native editor integration and host theme variants. Workbench lifecycle adapter cannot exercise this extension: rejects `ctx.uuid` before opening it and lacks preset-editor/backend/token APIs. Custom mock-host browser journey covers opening and closing with an outstanding count; it does not certify installed-host lifecycle.
- Limits: no active chat means no assembly/graph. Missing tokenizer APIs or unusable counts fail visibly. Source attribution uses the public breakdown, not private host `tokenCountContent`; history ranges can include interleaved injections. Pre-counts come from assembly's configured tokenizer; explicit model changes require countable message bounds/content. Comparison is session-only and assumes tokenizer configuration stays unchanged if the host omits metadata. Images/provider overhead and billing are excluded.
- Intended files: `src/frontend.ts`, new `src/token-analysis.ts`, new `src/token-view.ts`, `test/frontend-layout-contract.test.ts`, new `test/token-analysis.test.ts`, new `scripts/check-token-graph.mjs`, generated `dist/frontend.js`, README, CHANGELOG, MANIFEST and this report. Backend behavior and manifest permissions are unchanged.
- Rollback: reinstall the prior extension distribution. For source rollback, restore the listed tracked files from your prior revision and remove only the four new source/test/script files (two source modules, one test, one script), then rebuild. No saved preset/mock migration is required.

# Reference UI audit and redesign — 2026-12-02

## Audit findings

- P1: long diff lines required horizontal scrolling. Source cause: Reference reused the agent diff renderer and its preformatted table cells. Replaced with a Reference-specific fixed-layout table, wrapped content cells, fixed gutters and a single content scroll region. Verified long spaced text and unbroken macro strings without horizontal overflow.
- P2: button density and repeated labels consumed reading space. Reference duplicated the outer toolbar refresh command, repeated change titles/counts and embedded an agent card plus disclosure inside its own panel. Removed the duplicate inner refresh and all agent-card coupling. One preset/Read-Compare toolbar, one changed-prompt navigator and a compact per-change summary replace the old stack.
- P1: Read-mode search could remain visibly present in Compare because the input display rule overrode the native hidden state. Canonical scoped hidden rules now govern every Reference-owned hidden element; browser checks assert the search is absent from Compare's accessible controls.
- P2: refresh reset the selected comparison while the saved snapshot reloaded. Preserved the position through the loading state and retained identity when updating available changes.

## Implementation and preserved behavior

- Replaced Reference markup, its canonical CSS, mode controls and comparison rendering in `src/reference-view.ts`. Deleted obsolete `.workshop-reference-controls` and agent-card/diff-wrapper dependencies from Reference. Shared agent review markup/CSS remains unchanged.
- Kept public account-scoped read APIs, stale-request suppression, read-only raw content/copy fallback, category navigation/search, outer refresh, docking/hide/reparenting, metadata comparisons, line numbers, diff signs and bounded large-diff rendering. No macro evaluation, preset mutation or new storage is introduced.
- Native unsynced text reaches comparison through the existing derived editor value in `src/frontend.ts`. Cached snapshot identities avoid rebuilding comparison DOM when the data has not changed.
- Responsive structure: narrow reader layout stacks at 600px; existing 900px preview docking remains. Coarse-pointer controls use 40px targets. Long labels wrap in the reader; native selectors retain full option names and full-name title text.

## Verification

- PASS: `bun run verify` — typecheck, 110 unit tests and rebuilt extension bundles.
- PASS: `scripts/check-reference-view.mjs` at 1440px/390px: copy success and keyboard fallback, literal untrusted text, category search, draft isolation, preview docking/hide, stale reads, unavailable/deleted presets, outer refresh, agent reparenting and remount.
- PASS: new `scripts/check-reference-comparison.mjs` at 1440px/773px/390px (390px uses a proper mobile viewport and touch): 33 changed prompts, long Unicode names/macros, computed wrapping/no horizontal overflow, previous/next and keyboard navigation, native unsynced text, metadata, refresh selection retention, 500-row first page and complete expansion, no-change/empty states, mode switching and zero preset writes.
- Evidence: `test-evidence/reference-redesign/reference-compare-1440.png`, `reference-compare-773.png`, `reference-compare-390.png` and reader screenshots. Desktop, narrow and mobile comparison/reader renders were visually inspected. The synthetic host's white native editor and unrelated outer toolbar are outside this Reference redesign.
- NOT RUN: live Lumiverse/user-preset rendering, physical phones, WebKit or actual OS native select-picker rendering. Native option names remain fully accessible; selected text can be truncated by a narrow native selector.

## Delivery and rollback

- Intended files: `src/reference-view.ts`, the current-draft callback in `src/frontend.ts`, new `scripts/check-reference-comparison.mjs`, updated `scripts/check-reference-view.mjs`, the existing announcement's reference description, README/CHANGELOG/MANIFEST/this report and rebuilt distribution bundles. Package version and announcement revision remain unchanged.
- Rollback: restore the preceding Reference implementation and callback, remove the added comparison harness, and rebuild. Preserve the earlier fullscreen, mobile editing, agent and announcement work. No host/core edits, private data changes, branch changes or commits were made.

# Fullscreen and editing optimization verification — 2026-12-02

## Fullscreen

- PASS: `scripts/check-fullscreen-editing.mjs` simulates Spindle's actual inline modal geometry refresh against the built extension. Verified initial fullscreen, 1440→1000→1600 desktop resize, 1.25 UI scale, phone safe-top, keyboard viewport shrink/restore, no mutation churn after settling, and observer release on close. No host/core files were edited.
- The original audit reproduced 960×660 content inside a 1000×700 viewport and stale 1440×900 content after growing to 1600×1000. The fixed helper fills both resized viewports. The permanent regression separately verifies canonical keyboard height/safe-area variables.

## Editing performance and data safety

- PASS: `bun run verify` — typecheck, 110 unit tests and distribution build. The new analysis tests cover reuse, content/name changes, duplicate/reused IDs, and cache pruning.
- PASS: `scripts/check-fullscreen-editing.mjs` uses 300 synthetic prompts to verify zero closed-drawer DOM mutations during input, lazy context rendering/release, immediate native draft retention across navigation, same-task input→Save→Apply, agent undo-to-original, and keeping the latest agent text on leaving. No preset writes occur until explicit Apply.
- PASS: `scripts/check-agent-workspace.mjs`, `scripts/check-variable-sandbox.mjs`, and `scripts/check-issue-review.mjs` cover desktop/phone-sized layouts, local drafts, Apply/backup flows, mock invalidation and reset, host conflicts, retry/Stop, teardown and remount.
- Synthetic 390×844, 6× CPU slowdown, 15 input events per sample: median normal-editor handler time at 100 prompts fell from 122.1 ms to 1.5 ms; at 300 prompts from 359.9 ms to 1.4 ms. Agent handler time at 300 prompts fell from 315.1 ms to 2.1 ms. Closed-drawer added/removed node counts fell to zero. These measure synchronous input-handler work with a mock native editor, excluding real React editor work, paint, server assembly and actual phone hardware.
- Evidence: `test-evidence/investigation/findings.json`, `profile-findings.json` and `after-findings.json`. Before/after samples are synthetic measurements, not a device-performance guarantee.

## What's new and delivery

- PASS: `scripts/check-update-notice.mjs` at desktop/phone sizes with six release highlights, acknowledgement, Settings reopening, enabled/disabled announcements and older-host fallbacks. Updated desktop/mobile screenshots in `test-evidence/update-notice/` were visually inspected.
- Package and announcement remain 0.2.0, revision `2026-12-workshop-02`; the two fixes were added to the same curated announcement without resetting acknowledgements.
- Intended files for this change: `src/frontend.ts`, `src/workshop-core.ts`, `src/agent-workspace.ts`, reference activation refresh in `src/reference-view.ts`, `src/update-notice.ts`, new `test/prompt-analysis.test.ts`, new `scripts/check-fullscreen-editing.mjs`, relevant existing browser/layout checks, README/CHANGELOG/MANIFEST/this report and rebuilt distribution bundles. Earlier reference, agent and notice work remains intact.
- Rollback: reverse only this fullscreen/cache/deferred-presentation/manual-edit optimization and its added tests/script, restore the previous release-highlight list if desired, then rebuild. Use MANIFEST.md for the cumulative source inventory; no destructive installer, branch change or commit was made.
- NOT RUN: live Lumiverse integration, a physical phone/keyboard, PWA or WebKit device testing. The host's real keyboard reporting and native editor rendering remain external factors.

# What's new announcement verification — 2026-12-02

- PASS: `bun run verify` — typecheck, 108 unit tests, rebuilt frontend/backend bundles. `git diff --check` reports no whitespace errors.
- PASS: `scripts/check-update-notice.mjs` in headless Chromium at 1440×900 and 390×844 with synthetic Spindle/account storage. Covers no startup announcement; automatic first workspace entry; displayed version/highlights; centered responsive geometry; fixed header/footer with scrolling highlights; keyboard autofocus/Escape and focus return; Close without acknowledgement; suppression for the current frontend session; saved acknowledgement across reload; Settings reopening without a mounted workspace; old revisions; save failure/retry; no preset writes; teardown.
- PASS: disabled automatic announcements issue no status request and remain manually reopenable. Missing frontend UUID capability produces an explicit incompatibility message with no UUID fallback or notice-storage request. Unsupported Settings registration retains the header shortcut.
- PASS: `test/update-notice.test.ts` verifies authenticated per-account scope, forged frontend account rejection by design, store restart, old revisions, invalid messages, corrupt preferences and storage failures without false acknowledgement.
- PASS: existing `scripts/check-agent-workspace.mjs` regression at desktop/mobile dimensions after adding the shared header action and Settings registration.
- Evidence: `test-evidence/update-notice/workshop-whats-new-1440.png` and `workshop-whats-new-390.png`. Both responsive layouts were visually inspected; the mobile layout was corrected to keep header and acknowledgement visible while content scrolls.
- NOT RUN: live Lumiverse account/provider integration, real multi-browser account synchronization, physical mobile/PWA tests, or installing this release. Browser tests use synthetic host APIs and storage; actual persistence uses Spindle account-scoped userStorage.
- Configuration: `src/update-notice.ts`, revision `2026-12-workshop-02`, display version `0.2.0`; package.json and spindle.json are also `0.2.0` as requested. Subsequent package changes alone never change announcement acknowledgement.
- Intended feature files: new `src/update-notice.ts`, `src/update-notice-backend.ts`, `src/update-notice-view.ts`, `test/update-notice.test.ts`, `scripts/check-update-notice.mjs`; integration in `src/backend.ts`, `src/frontend.ts`, `scripts/workshop-fixture.mjs`; version metadata, README, CHANGELOG, MANIFEST, this report, and rebuilt distribution bundles. Full cumulative source inventory is in MANIFEST.md.
- Rollback: remove notice integration/Settings registration and the added notice modules/tests/script, restore prior package/manifest version strings if desired, then rebuild. Preserve the earlier reference-comparison and agent-mode changes. To stop only automatic announcements, set `UPDATE_NOTICE.enabled` to false and rebuild; existing acknowledgements remain intact. No Studio/core files, host presets, Git branches or commits were changed.

# Agent mode controls verification — 2026-12-02

- PASS: `bun run verify` — typecheck, 104 unit tests, synchronized frontend/backend builds.
- PASS: `node scripts/check-agent-workspace.mjs` — headless Chromium with synthetic host/provider fixtures at 1440×900 and 390×844. Checks Preview collapsed on entry; navigation, assistant and preview resizing; keyboard resizing; restoring side-preview layout on exit; centered leave dialog on both viewports; thinking-box visibility; elapsed-time updates; cumulative reported token totals; Stop, retry, stale-result rejection, Apply/backup confirmation, unload and remount. The fixture exercises the streaming API; unit tests cover older non-streaming hosts.
- PASS: backend fixture completes 13 model rounds and 48 tool calls, beyond both former caps; verifies token totals, unavailable usage, streamed thinking before completion, provider continuation signatures, and cancellation of pending streams without late staging.
- Evidence: `test-evidence/agent-mode/` contains synthetic desktop/mobile screenshots, including centered dialogs and an active thinking box. Dialog screenshots and desktop thinking screenshot were visually inspected.
- NOT RUN: live Lumiverse/provider integration, physical mobile/touch or PWA tests. Provider/host limits remain outside Workshop's control. Token counts update at completed responses and may be unavailable/partial when omitted by the provider.
- Intended files for this change: `src/agent-backend.ts`, `src/agent-workspace.ts`, new `src/agent-resizer.ts`, agent-mode portions of `src/frontend.ts`, `test/agent.test.ts`, `scripts/check-agent-workspace.mjs`, `scripts/workshop-fixture.mjs`, `README.md`, this report, and rebuilt `dist/backend.js` / `dist/frontend.js`.
- Rollback: reverse only these agent-mode edits and remove the added resizer module, then rebuild. Preserve the earlier reference-preset comparison changes in shared files. No host preset, configuration, branch or commit was changed.

# Manage prompts verification

- `bun run verify`: typecheck, unit tests, and extension build.
- `test/prompt-manager.test.ts` covers detached factory defaults, supported markers, implicit category memberships, root breakouts, category movement, keyboard steps across categories, both category deletion choices, duplicate identities/titles, empty lists, and atomic rejection of invalid or locked operations.
- `scripts/check-prompt-manager.mjs` uses the existing controlled Workshop/Spindle/native-editor fixture on desktop (1440px) and a touch-enabled notched-phone representation (390px). It checks add forms, marker creation, category movement, mouse dragging, move controls, both deletion choices, title search, local cancellation, existing unsaved editor content, close/reopen, final Apply, pre-Apply backup contents, storage failure/retry, stale organizer and staged-draft conflicts, discard, teardown/remount, focus return, accessible control names, disclosure states, and a 143-item list at a shorter mobile height.
- Run after `bun run build`, with `PLAYWRIGHT_MODULE` pointing to an existing Playwright `index.mjs`. Set `PLAYWRIGHT_CHANNEL=msedge` to use installed Edge and optionally `WORKSHOP_SCREENSHOT_DIR` for screenshots.
- Bulk-move regression coverage checks all-or-nothing validation, preset order across categories, inherited root breakouts, filtered selections, indeterminate Select visible state, clearing selection, and final Apply. Desktop/mobile geometry checks assert equal-width Add buttons, aligned move controls, and the smaller drop target.
- Existing find/replace and issue-review browser regressions are also run on desktop/mobile to check the shared draft and Apply flow.
- These checks use synthetic data. Live Lumiverse integration and physical iPhone/PWA behavior were not exercised.

# Preset find and replace verification

- `bun run verify`: typecheck, unit tests, and synchronized extension bundles.
- `scripts/check-find-replace.mjs` uses the controlled Workshop fixture at 1440px and 390px, including the canonical safe-top variable, keyboard opening/dismissal, focus return, affected-prompt before/after previews, cancellation, stale-preview refusal, local staging, final Apply, backup failure/retry, the “Before Find and Replace” backup and its original content, unrelated host changes, toolbar selection visibility, teardown and remount.
- Run with `PLAYWRIGHT_MODULE` pointing to an existing Playwright installation. `PLAYWRIGHT_CHANNEL=msedge` uses installed Edge when bundled Chromium is unavailable.
- Checklist coverage verifies keyboard selection, Replace (n) counts, clearing all checks, selection retention on refresh, removal of nonmatching selections, and applying only the checked prompts.
- Matching is literal and case-sensitive, supports multiline text and empty replacements, includes disabled prompts, and excludes locked prompts. Names and variable definitions are unchanged.
- Browser checks use controlled fixtures; live Loom integration and physical iPhone/PWA behavior were not exercised.

# Workshop 0.5.0 verification

- `bun run verify`: typecheck, 47 unit tests, and synchronized distribution build.
- The controlled desktop/mobile review fixture also exercises ordinary prompt draft navigation, local Save, reopening prompts, dual-editor promotion, distinct Apply counts, header containment, atomic batch writes, unrelated host refreshes, touched-prompt conflicts, and discard/reset of the mounted editors.
- Existing mock-variable browser checks run with the new sections-first default.

# Workshop 0.4.0 verification

- `bun run verify`: typecheck, 47 unit tests, and synchronized distribution build.
- Issue-review core tests cover ordered per-prompt issues, duplicate identities, local multi-prompt fixes, caller isolation, atomic Apply, original-baseline conflicts, and reverting a fix.
- `scripts/check-issue-review.mjs` uses the real distribution bundle with a minimal controlled native-editor/Spindle structure on desktop/mobile: draft navigation, local Save, close/reopen, batch Apply, unrelated host changes, conflicting edits, Cancel, discard, modal teardown and footer containment.
- The controlled editor fixture is not a substitute for live Loom mounting; live checks must exercise the actual editor without applying changes to personal presets.

# Workshop 0.3.9 verification

- `bun run verify`: typecheck, 43 unit tests, and synchronized distribution build.
- Desktop/mobile browser fixture verifies full-width values beneath the name/reset header, slider numbers beside their tracks, and stable control positions across edits/reset. Existing keyboard and write-isolation checks remain covered.

# Workshop 0.3.8 verification

- `bun run verify`: typecheck, 43 unit tests, and synchronized distribution build.
- Desktop/mobile browser fixture verifies switch semantics, Space toggling, and unchanged switch, value-label, and slider positions when overrides activate. Existing editing/reset/isolation checks remain covered.

# Workshop 0.3.7 verification

- `bun run verify`: typecheck, 43 unit tests, and synchronized distribution build.
- Controlled browser checks at desktop/mobile widths cover direct editing of all seven variable types, multiple owner groups in preset order, keyboard collapse, search expansion/restoration, empty results, form/map switching without duplicate controls, fresh host updates, reset, and close/reopen isolation.

# Workshop 0.3.6 verification

- Browser regression fixture uses a translucent rail theme and checks both mobile rails have a solid base beneath the theme tint. Desktop and mobile sandbox interaction checks remain covered.
- Live theme inspection confirmed `--lumiverse-bg-dark` resolves to `rgba(0, 0, 0, 0.15)`, explaining the mobile bleed-through.

# Workshop 0.3.5 verification

- `bun run verify`: full typecheck, unit tests, and distribution build.
- `test/variable-sandbox.test.ts`: immutable preview overlays, array isolation, reset to fresh host values, empty/zero values, invalid inputs, and stale/ambiguous definition handling.
- `scripts/check-variable-sandbox.mjs`: real Workshop distribution bundle with controlled Spindle/native-editor boundaries and assembly responses. Uses Playwright from the Lumiverse diagnostics tooling or another existing installation via `PLAYWRIGHT_MODULE`. Runs desktop (1440px) and mobile (390px) checks for all seven variable types, keyboard focus/selection, reset, host refresh, definition changes, close/reopen, and isolation from preset writes/native editor values.
- The browser fixture does not exercise live Lumiverse assembly or the extension updater. Verify those by updating Workshop from Lumi's Extensions tab and changing mock values against an active chat.

# Historical 0.3.4 verification

Workshop targets `lumiverse-spindle-types` 0.6.31 and the corresponding controlled Loom editor implementation.

Validation performed while assembling this archive:

- Every source/test TypeScript file passes a no-emit/no-check syntax parse in the artifact sandbox; full repository type validation remains part of the canonical local `bun run verify`.
- Focused Node assertions verify nested prompt-variable references such as `{{if::{{var::KL_CRAFT_FOCUS}}::...}}` are counted instead of falsely reported as unused.
- Frontend source contracts cover host-safe fullscreen modal promotion (including `--app-interactive-safe-top` / `--app-interactive-viewport-height`), the compact single topbar, Stack-default dry run, category row navigation with dedicated disclosure carets, the single next-action category bulk control, variable-pane thirds/halves with Show More, readable variable cards, dry-run search/content collapse, dual editors, and native variable sidecar geometry.
- Launcher contracts verify Workshop uses the canonical persistent `preset_editor_toolbar` mount point and no longer contains the registered-toolbar deferred-paint repair loop.
- Existing desynchronization, targeted-write, preview cancellation, and category-grouping tests remain in the cumulative source.
- Navigation-draft coverage verifies that primary/secondary prompt switches only guard editor lanes whose transient native drafts would actually be discarded, including the secondary-to-primary promotion case.
- Focused static contracts verify Stack is the initial dry-run tab, category disclosure uses its own caret control, category rows navigate to their Loom blocks, the prompt rail exposes only one next-action Expand/Collapse All control, and split-pane navigation still routes through the unsaved-draft guard.
- Distribution bundles are synchronized with the 0.3.4 source and pass `node --check`.
- All shipped text files use LF repository semantics.

The artifact sandbox does not provide Bun, so run the canonical repository suite locally before publishing:

```bash
bun install
bun run verify
```

## Deferred in 0.3.4 (implemented in 0.3.5)

Temporary editing of prompt-variable **values** remains deliberately deferred in 0.3.4. That should use a dedicated ephemeral preview-value layer rather than piggybacking on persisted preset/profile values.
