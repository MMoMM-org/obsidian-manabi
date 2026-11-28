---
title: "Phase 1: Screenshot command"
status: in_progress
version: "1.0"
phase: 1
---

# Phase 1: Screenshot command

## Phase Context

**GATE**: Read all referenced files before starting this phase.

**Specification References**:
- `[ref: SDD/Building Block View; lines: 247-326]` (components, directory map)
- `[ref: SDD/Interface Specifications; lines: 327-432]` (internal API changes, data models)
- `[ref: SDD/Implementation Examples; lines: 433-514]`
- `[ref: SDD/Runtime View; lines: 515-572]` (flow, error handling)
- `[ref: SDD/Architecture Decisions; lines: 635-704]` (ADR-1, 2, 3, 5, 6, 7, 9)
- `[ref: SDD/Implementation Gotchas; lines: 774-787]`
- Code: `test/live/{vault,harness,capture,cdp,page,driver,cleanups,openSession,screenScenarios}.ts`, `test/live/screenshots.test.ts`, `test/live-unit/{vault,capture,cdp,page}.test.ts`, `scripts/live-open.ts`, `docs/live-testing.md`

**Key Decisions**:
- ADR-1 script, not a vitest live test; ADR-2 1200 × 800 @1x; ADR-3 the copy keeps file times; ADR-5 CDP clip; ADR-6 copy named `Manabi demo`, random parent removed; ADR-7 clean state per shot; ADR-9 failed shot keeps the old image

**Dependencies**:
- None (spec 003's `manabi-demo/` and the live harness exist). T1.1 and T1.2 run in parallel (different files: `vault.ts`/`harness.ts` vs `cdp.ts`/`capture.ts`/`page.ts`); T1.3 needs both; T1.4 needs T1.3 and the maintainer.

---

## Tasks

Delivers `npm run docs:screenshots`: a run on a copy of the demo vault that writes `docs/images/<name>.png` for every shot of the registry, with a report and diagnosis.

- [x] **T1.1 Named vault copy that keeps file times** `[activity: backend-service]` `[parallel: true]`

  1. Prime: `copyTempVault` and `isLocalState` (`test/live/vault.ts`), `copyVault`, `ownedVaults`, the emergency cleanup (`test/live/harness.ts`), `test/live-unit/vault.test.ts` `[ref: SDD/Internal API Changes; lines: 361-391]` `[ref: SDD/ADR-3, ADR-6]`
  2. Test: `copyTempVault(source, { name: "Manabi demo" })` returns `<tmp>/<random>/Manabi demo` with the vault inside; `keepTimes: true` keeps a note's mtime (set a fixed mtime on the source, compare); without the options the behaviour is unchanged (existing tests stay green); on failure nothing is left behind (parent included); the owned entry removes the random parent (unit-testable part: the path the cleanup removes)
  3. Implement: the two options in `copyTempVault`; `copyVault(source, options?)` passes them and registers the folder to remove (the parent when named) for `close()` and the emergency cleanup
  4. Validate: `npm test` (live-unit), typecheck
  5. Success: no temp folder name can appear in a picture `[ref: PRD/UD-4.3]`; nothing left after a run `[ref: PRD/UD-5.5]`; time labels from the demo's file times `[ref: PRD/UD-4.4]`

- [x] **T1.2 Clipped capture, region rectangles and the clean state** `[activity: backend-service]` `[parallel: true]`

  1. Prime: `CdpClient.screenshot` (`cdp.ts`), `CaptureWindow` (`capture.ts`: `open`, `fit`, `frames`, the private client), `markWindowSnippet` and the settings-window snippets (`page.ts`), `test/live-unit/{cdp,capture,page}.test.ts` (fake transport, snippet tests) `[ref: SDD/Internal API Changes; lines: 361-391]` `[ref: SDD/ADR-5, ADR-7]`
  2. Test: `screenshot({ clip })` sends `Page.captureScreenshot` with `clip: { x, y, width, height, scale: 1 }` and without `clip` sends today's request; `CaptureWindow.shoot(clip?)` uses the window's own client (settings window: the second client); `regionRectSnippet` evaluated against a DOM fixture returns the element's rect rounded outward, `null` when absent or zero-sized, and for `{ heading }` the span from that settings heading to the next heading of the same level; `cleanStateSnippet` adds one style element (caret, tooltips, hover popovers, notices hidden) and blurs the active element, and its undo removes the style
  3. Implement: the `clip` option, `CaptureWindow.shoot`, the two snippets in `page.ts` (they read `window.__mnbMarked || document`)
  4. Validate: `npm test` (live-unit), typecheck; the mockup run's code paths unchanged
  5. Success: a picture shows only the part its text is about `[ref: PRD/UD-4.2]`; no caret, tooltip or notice `[ref: PRD/UD-4.4]`

- [x] **T1.3 Shot registry, runner and the `docs:screenshots` command** `[activity: backend-service]`

  1. Prime: `[ref: SDD/Application Data Models; lines: 392-415]` `[ref: SDD/Example: the runner's loop; lines: 471-497]` `[ref: SDD/Error Handling; lines: 557-572]` `[ref: SDD/User Interface & UX; lines: 597-624]` (the screenshot set); `runScenario`/`CleanupStack`; `openSession.ts` and `scripts/live-open.ts` as the entry pattern; `screenScenarios.ts` for settings sub-pages, type picker and forms; the demo paths in `manabi-demo/`
  2. Test (`test/live-unit/docShots.test.ts`, fake driver and capture): `--only` parsing (comma list; an unknown name is an error listing the valid names, before any launch); a successful shot writes `<out>/<name>.png` via a temp file and rename; a failed scene, a missing region or a dark image marks the shot failed with the reason, leaves an existing `<name>.png` byte-identical, and writes `failed/<name>.png` and `failed/<name>.json`; the run continues after a failure; the summary line and `failed()` drive the exit code; `report.json` holds every shot with status and reason; registry invariants: names unique and kebab-case, `"window"` shots are the README ones
  3. Implement: `DocShot`/`Region` types and `DOC_SHOTS` (every shot of the SDD's screenshot set, with scenes for the demo vault's paths; never Create; shots whose demo note does not exist yet are kept and fail by name); `runDocShots` (launch once on `copyVault(DEMO_VAULT_DIR, { name: "Manabi demo", keepTimes: true })`, wait for index, Homepage note and Notebook Navigator, close start-up popups, per shot: `closeAll`, reset tabs, `mouseAway`, scene, `CaptureWindow.open` at 1200 × 800 @1x, light theme, clean state, region rect, `shoot`, brightness check, write; report and summary; `session.close()` in `finally`); `scripts/docs-screenshots.ts`; `"docs:screenshots"` in `package.json`; a "Docs screenshots" section in `docs/live-testing.md` (command, prerequisites, output, `--only`, the failed folder)
  4. Validate: `npm test`, lint, typecheck
  5. Success: one command takes every listed shot `[ref: PRD/UD-5.1]`; per-shot report and exit code `[ref: PRD/UD-5.2]`; a failure keeps the old image and leaves a diagnosis `[ref: PRD/UD-5.3]`; `--only` `[ref: PRD/UD-5.4]`; documented `[ref: PRD/UD-5.6]`

- [ ] **T1.4 First run on the Mac and scene fixes** `[activity: validate]`

  - Ask the maintainer to run `npm run build && OBSIDIAN_EXPECT_VERSION=1.15.0 npm run docs:screenshots`. Read every new PNG and `test/live/output/docs-shots/report.json` (and `failed/` for failures). Check each picture: right region, light theme, legible, no path, user name or temp folder name (UD-4.3), no caret, tooltip, notice or leftover tab (UD-4.4), size ≤ 500 KB (UD-4.7), README shots 1200 × 800 (UD-8.1). Fix scenes or regions (with unit tests where the logic changed) and ask for `--only` re-runs until every shot whose demo content exists is taken. Shots that need the handoff notes (kanji, exercise, adjective, kanji-titled vocab, grammar pattern, chapter-tagged vocab) may still fail by name; they are completed in Phase 3. Commit the accepted PNGs.
  - Success: the PNGs the Phase 2 pages need exist in `docs/images/` `[ref: PRD/UD-4.1, UD-4.2, UD-4.3]`; Obsidian and the temp vault are gone after the run `[ref: PRD/UD-5.5]`

- [ ] **T1.5 Phase Validation** `[activity: validate]`

  - Run all Phase 1 tests (`npm test`), lint, typecheck. Verify against SDD ADR-1, 2, 3, 5, 6, 7, 9 and PRD UD-5.x; the mockup screenshot run and the live tests are untouched in behaviour.
