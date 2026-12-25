# Keep sessions and Secret Box panels — 2026-10-09

The reported Keep error was a bootstrap/session race. React development
StrictMode can repeat effect setup and cleanup; the previous preparation path
also selected Default Secret Box, invalidating another pending preparation.
Production does not replay that development effect, but overlapping IO and
navigation still require session guards.

Default preparation now reads metadata and access status without selecting a
box or clearing an existing session. Revision checks reject a result after lock
or explicit box selection. Keep sends one preparation through the development
probe, ignores obsolete async results, and cancels authentication that already
started when its view closes. Genuine session changes still require explicit
password entry and show an actionable message in all 13 bundled languages.
Missing/corrupt metadata errors retain their detail.

Home and Last tool remain side by side. At narrow widths the whole control moves
below the description instead of squeezing its options onto separate lines.
Launch preference behavior and persistence are unchanged.

Secret Box editors now fill the file workspace. Back to files preserves the
existing save/discard/cancel guard and returns focus to the selected file.
Text and JSON panes no longer have an inset window frame; narrow JSON split
view stacks vertically. New local SVG folders and document glyphs cover all
eight content kinds, light/dark and forced colors. Tiles show a readable name
and translated type; the toolbar exposes creation, import and refresh.
Filename context menus and keyboard actions remain available in the editor.
Closing a modal restores its opener while respecting a newer menu/dialog.

No storage migration, new IPC channel, persisted plaintext, background upload
or dependency was introduced. Recovery and encrypted saves retain their prior
contracts.

## Verification

The fixtures use RAM notes or isolated temporary profiles/vaults, never the
user's vault.

- `pnpm test --maxWorkers=4`: 133 files, 1,147 tests passed.
- `pnpm typecheck`: passed.
- `pnpm build`: passed; the existing large bundled-catalog chunk warning remains.
- `pnpm test:i18n:coverage`: 2,419 messages, 2,194 catalog rows passed.
- `pnpm test:ui:secret-box`: passed. Development StrictMode bootstrap,
  cancellation, stale reads and explicit retry; launch options in 13 languages
  at 1,180/900/720/480 px; editor panels at 1,180/720/480 px; folder navigation,
  save failure/retry/discard, keyboard menu placement and nested Keep dialogs.
  Keep passed 69 computed light/dark contrast checks (minimum ratio 5.22).
- `node tests/privatebox-drafts-ui.smoke.mjs`: passed. Rename retains a draft,
  saved-file export is explicit, deletion can be cancelled and newer edits made
  during Save remain dirty.
- `node tests/privatebox-media-ui.smoke.mjs`: passed. Actual WAV/WebM playback
  under production CSP and object URL release on close.
- `node tests/vault-lock-ui.smoke.mjs`: passed. Plaintext masking, explicit
  reauthenticated draft recovery and privacy metadata retention.
- `node tests/ux-review-ui.smoke.mjs`: passed. 51 routes in both themes at
  1,180×760 and 720×500, input boundaries, controls and window/favorite actions.
- `node tests/electron-security.smoke.mjs`: passed on Windows Electron 44.5.1.
  Native production preload/renderer, stale-session refusal, key clearing,
  permission/navigation controls and renderer-crash recovery. Expected negative
  IPC checks print refusal diagnostics; the fixture lacks the app-theme handler.
- `node tests/electron-privatebox-drafts.smoke.mjs`: passed. Native close/reload
  preserves unsaved input, Save blocks close and explicit discard closes.
- `git diff --check` and syntax checks for the three new smoke scripts: passed.

`pnpm test:ui:secret-box` is included in the desktop CI matrix. It combines real
React development StrictMode, production Settings layout in 13 languages,
full-panel/folder navigation and draft behavior, keyboard menu geometry and Keep
dialog/contrast checks. Production renderer CSP, media playback, vault lock and
native IPC/close checks are covered by the existing smoke scripts.

Local native verification is Windows only. The configured Linux/macOS CI matrix
has not run for these uncommitted changes. Physical multiple monitors, touch
hardware and third-party software combinations were not exercised. Translation
geometry checks do not substitute for native-speaker editorial review. No signed
installer was produced in this task.
