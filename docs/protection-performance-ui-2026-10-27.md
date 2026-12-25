# Protection, editor performance and UI review — 2026-10-27

Scope: the existing protected build/release path and shared CodeEditor, including
the native find/replace panel shown in the reported screenshot. Existing local
changes were preserved. This is not a full application audit or redesign.

## Protection decisions

| Technique/library | Decision | Runtime/performance implications |
| --- | --- | --- |
| electron-vite V8 bytecode | Retain for production main; source fallback is forbidden | Existing production path; no new periodic work. Bytecode is reversible and strings/runtime data remain observable. |
| @electron/fuses + Electron ASAR integrity | Retain; verify packaged artifacts | Runtime support is Windows/macOS. Build-time hashing alone does not enforce integrity on Linux. |
| Signed distribution/notarization | Use the existing signed release profiles when credentials exist | Authenticating the publisher complements archive hashes; this review did not produce a signed installer. |
| Ed25519 offline licensing | Retain verifier/issuer foundation | Prevents forged signed claims, not a patched executable. Activation UI and entitlement enforcement remain unimplemented; no new paid policy was introduced. |
| javascript-obfuscator | Do not apply globally in this change | Control-flow flattening, dead-code insertion and runtime string decoding can increase runtime cost and bundle size. Any selective experiment needs functional and performance comparison first. |
| Native modules/Rust/C++ or WASM | Consider only for a measured bottleneck or valuable isolated algorithm | Additional platform/build complexity; neither guarantees confidentiality on a user-controlled machine. |

Renderer/preload source remains inspectable; preloads keep the sandbox enabled.
Do not weaken the sandbox to compile preload bytecode. Issuer private keys must
remain outside releases. Vault encryption stays independent of licensing and
code protection. No anti-debug loops, background scanning, telemetry or network
activation was added.

The initial dependency audit also rejected vulnerable DOMPurify (via Mermaid),
Electron, Vitest mocker, Undici and fast-uri versions. Electron is pinned to
44.9.1, Vitest to 4.1.12, Mermaid's DOMPurify to 3.4.17, Undici major 6/7 to
6.29.1/7.30.1 and fast-uri major 3 to 3.1.9. The lockfile was resolved explicitly,
then installed with pnpm 10.33.4 and `--frozen-lockfile`. No major framework
migration or new obfuscation library was introduced.

### Packaging defect fixed

The old gate rejected JavaScript directly under `out/main`, but allowed an
unprotected JavaScript bundle in a nested main directory. The gate now applies
an explicit executable allowlist throughout main, including only the bootstrap,
bytecode loader and the two deliberate sandbox helper scripts. It also refuses
environment files, VCS metadata, source backups and additional signing-key file
extensions anywhere in output. These checks run at packaging, not app startup.
They catch accidental artifacts by path/name, not arbitrary secrets hidden in
otherwise allowed assets or runtime dependencies.

Regression fixtures cover nested executable leakage, environment files,
backups/signing files, original target/runtime checks and sandbox preload allowance.

## Editor performance and correctness

The UI wrapper reconfigures CodeMirror whenever extension/setup/callback identity
changes. Previously ordinary text updates rebuilt those inputs, including language
extensions. Stable callbacks/setup now retain identity; diagnostic highlights use
an isolated compartment. Valid input needs no diagnostic transaction.

Admission filters now skip non-document changes. When the UTF-16 length times
three already fits the UTF-8 byte cap, encoding is unnecessary; near the cap an
exact UTF-8 byte check still rejects oversized edits. Selection/search/cursor
transactions no longer serialize and encode the full document for admission.

`readOnly` previously set only `editable=false`, leaving programmatic replace
commands writable. It now also sets CodeMirror read-only state, removing Replace
from output search panels. Search/replace and undo remain native CodeMirror behavior.
An input listener fixes another native panel edge case: pasted replacement text
must reach search state before Enter executes Replace, rather than waiting until
keyup/change and accidentally using the previous replacement. It uses the existing
CodeMirror search APIs, now declared as a direct dependency, and removes its
listener on editor destruction.

## UI changes

The shared native search panel now uses app colors, system UI typography, rounded
32px controls, explicit focus indicators, a usable close target and wrapping layout.
Styling is scoped to CodeEditor and uses no animation, blur or extra UI dependency.
Find/replace labels are translated through the existing 13-language catalog.
Code and user data are never passed through translation.

## Verification

Baseline production-renderer fixture: 40 typed spaces in valid JSON caused
40 editor configuration transactions. The fixture records configuration counts
and elapsed interaction time separately; automation delay makes elapsed time an
interaction measurement, not a parser/CPU benchmark.

Verified results:

- `pnpm test --maxWorkers=2 --testTimeout=15000`: 142 files / 1,398 tests passed.
  The original default-parallel run timed out in crypto, i18n and Windows helper
  fixtures; two workers removed all but the catalog's 5-second timeout. The final
  run increases the default test deadline without changing assertions or explicit
  performance-test deadlines. No production timeout was increased.
- `pnpm typecheck` and `pnpm build`: passed with Electron 44.9.1 bytecode.
- `pnpm security:audit`: passed with the existing two hash-verified local patches;
  no unmitigated runtime/build advisories were reported.
- `pnpm test:i18n:coverage`: passed (2,662 source messages, 2,409 catalog rows).
- `pnpm test:ui:editor`: passed. The same 40 typed spaces now cause **zero**
  configuration transactions (41 total transactions versus 81 baseline). Search,
  paste-then-Enter replacement, replace-all, undo, option toggles, error highlight
  clearing, opening an already-invalid vault JSON fixture without changing its
  bytes, output read-only behavior and focus restoration pass. Diagnostic effects
  wait for the editor instance, including first mount. Light/dark at
  1280/820px and Vietnamese screenshots were rendered and visually inspected.
- `node tests/sql-ui.smoke.mjs`: passed real workers, debounce, manual formatting,
  bounded 780 KB input, responsive event loop, cancellation and navigation cleanup.
- `node tests/charts-ui.smoke.mjs`: passed 12 chart kinds and six diagram kinds,
  SVG/PNG export, project roundtrip, invalid-input preservation, light/dark and
  EN/VI/AR responsive coverage; no remote requests, page errors or CSP violations.
- `pnpm test:electron:protection`: passed on Windows with actual production
  bytecode, workspace IPC, clipboard widget and both ASAR helpers operating offline
  with sandbox. Modified main bytecode, either helper script and ASAR header were
  each refused by native Electron and the verifier. Repeated unsubscribe and the
  localized unsaved-close dialog also passed. This is an unsigned instrumented
  fixture, not a signed production installer or a guarantee against cracking.

Browser UI fixtures use an isolated profile with fake desktop bridges and do not
certify installed-app startup, total process RAM, OS dialogs, real user files or
macOS/Linux execution. Elapsed typing automation times are not CPU benchmarks.
Native protection and navigation measurements are recorded separately below.

One quiet final navigation round in headless Chromium: cold paint 65–145 ms and warm
paint 27–59 ms across Lorem, Timestamp, JSON, YAML, SQL, Regex, Mock API and OCR.
Home kept heavy tool/editor chunks lazy and OCR engine/models unloaded. YAML/Regex
worker debounce, completion disposal, pending-unmount cancellation and restored
draft results passed. An earlier pre-final run recorded a 64 ms long task on JSON
cold open; the final round recorded none at or above 50 ms. These observations do
not establish a consistently jank-free editor load. Home requested 1,886,515 bytes
of JavaScript; reducing initial catalog/bundle loading remains a performance
candidate. This is one final round in a loopback
production-renderer fixture, not a performance guarantee or a comparable before/
after installed-app benchmark.

## Sources

- [electron-vite source protection](https://electron-vite.org/guide/source-code-protection)
- [Electron ASAR integrity](https://www.electronjs.org/docs/latest/tutorial/asar-integrity)
- [javascript-obfuscator options and performance warnings](https://github.com/javascript-obfuscator/javascript-obfuscator)
- [CodeMirror API](https://codemirror.net/docs/ref/)

For an issuer compromise: stop issuing with that key, protect recovery material,
and ship a reviewed signed release with a new trusted key ID. Permanently offline
installations cannot receive immediate revocation. Roll back UI/build changes via
their source files; this change introduces no storage migrations or vault rekeying.
