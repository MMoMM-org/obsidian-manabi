---
title: "Phase 7: Integration and release validation"
status: in_progress
version: "1.0"
phase: 7
---

# Phase 7: Integration and release validation

## Phase Context

**GATE**: Read all referenced files before starting this phase.

**Specification References**:
- `[ref: SDD/Directory Map]` `main.ts`, `test/live/`
- `[ref: SDD/System-Wide Patterns]` lifecycle
- `[ref: SDD/ADR-14]` live harness, manual checklist, traceability
- `[ref: SDD/Quality Requirements]` all gates
- `[ref: PRD/Success Metrics]`

**Key Decisions**:
- ADR-14: live tests drive real Obsidian over CDP; manual records for device-only ACs; traceability strict at release.
- ADR-10: verify on Obsidian 1.15.0 and the latest release.

**Dependencies**:
- Phases 5 and 6.

---

## Tasks

Wires everything in `main.ts`, proves the behaviour in real Obsidian and on devices, and enforces the release gates.

- [x] **T7.1 Plugin wiring and lifecycle** `[activity: integration]`

  1. Prime: `[ref: SDD/System-Wide Patterns]` (lifecycle); `[ref: SDD/Implementation Gotchas]` (`onUserEnable`, create-on-load)
  2. Test: `onload` constructs services, registers views, commands, code blocks, post-processor, editor extension, settings tab; first-run check on `onLayoutReady` and `onUserEnable`: `Initializer.checkFirstRun()` is called from both and `onSetup`/`onInitialize` are bound to SetupModal/InitPreview; `VaultIndexService` is constructed with `propWhitelist` (union of the kinds' `out.property` names) and the registry built from `KIND_FACTORIES`, started after layout-ready (`whenReady()` awaited by views) and `unload()`ed in `onunload`; `NoteCreator`/`NoteEditor` receive the registry and `PluginShim`; 0 vault writes on load/enable/layout-ready; unload → load → unload leaves 0 listeners, intervals, extensions; unload during index build stops it; no module-level mutable state; `onExternalSettingsChange` re-migrates; UI wiring (T5.3, T5.5, T5.6, T5.2): one `FormServices`; `registerView` for `FORM_VIEW_TYPE` and `SIDE_PANEL_VIEW_TYPE`; `registerCodeBlocks`; `registerCommands` / `registerMenus`; `registerRibbon`, with `ribbon.sync()` after every `saveSettings()` and in `onExternalSettingsChange`; `createFormActions(forms, createAddExampleSentence(forms))`; `HomeServices`, with `onInitStateChange` firing after `markDone` and after dismissal; `onCheckUpdates`; reuse `createSettingsTabDeps()`; `newNote` = `openTypePicker`; `initialize` = `SetupModal` with `start: "preview"`; `checkFirstRun` catches a rejected save and restores `initState` the way `markDone` does
     Linker (Phase 6): `const linker = new Linker({ index, shim, settings })`, `addChild(linker)`, `registerLivePreviewLinker(this, linker)`, `registerReadingLinker(this, linker)`, `if (__MANABI_DEV__) registerSyntaxNodeDump(this)` (keep the `if`), `linker.reconfigure()` after every linker/folders settings save and in `onExternalSettingsChange` `[ref: PRD/AC-10.5]` `[ref: PRD/AC-10.6]`
  3. Implement: `src/main.ts` (thin wiring)
  4. Validate: mock integration tests (`_runCleanup`, listener counts)
  5. Success: no writes without user action `[ref: PRD/AC-1.7]`; first-run behaviour wired `[ref: PRD/AC-1.1]` `[ref: PRD/AC-1.2]`; home offers "Initialize vault" until set up `[ref: PRD/AC-14.3]`

- [x] **T7.2 Live test harness** `[activity: test-strategy]`

  1. Prime: `[ref: SDD/ADR-14]`; `vitest.live.config.ts`; `[ref: research.md/§6.3 Live test list]`
  2. Test: harness self-test launches Obsidian with `--remote-debugging-port` on a temp vault built from fixtures, installs the built plugin, runs `app.commands.executeCommandById` via CDP and reads results from disk
  3. Implement: `test/live/harness.ts`, fixture vault builder, `docs/live-testing.md` (how to run locally on 1.15.0 and latest)
  4. Validate: `npm run test:live` runs the self-test locally
  5. Success: real-Obsidian checks are automatable `[ref: SDD/ADR-14]`

- [ ] **T7.3 Live end-to-end tests** `[activity: test-strategy]`

  1. Prime: `[ref: research.md/§6.3 Live test list]`; `[ref: PRD/Feature 2, 10, 17, 18]`
  2. Test: fresh vault shows the setup dialog once with no writes; init + idempotent re-run; vocab with kanji created through the real form (frontmatter, tags, `linker-include`, kanji companion); form tab survives opening other notes; edit conflict via external write; linker decorations in Live Preview and Reading view, not in code/links/properties/cursor line, hover preview and click open; folder rename with link update; view refresh after another note changes; NFD folder on disk found; settings search finds Manabi settings; `emulateMobile(true)` form layout; IME via CDP `Input.imeSetComposition` + Enter does not submit
  3. Implement: `test/live/*.test.ts`; `test/live/screenshots.test.ts` captures every mockup screen/state in real Obsidian (desktop + `emulateMobile`, light + dark) into `test/live/screenshots/` for a side-by-side review with `mockups/index.html` (ADR-15)
  4. Validate: live suite green on Obsidian 1.15.0 (minimum = latest at release time; decision 2026-11-12)
  5. Success: screenshots match the approved mockups (user review) `[ref: SDD/ADR-15]`; also fulfils the deferred T5.7 manual smoke (every mockup screen and state of v4.2, desktop + `emulateMobile`, light + dark) and the deferred T6.4/T6.5 live checks (run the dev syntax-node command on a note with frontmatter, code, links, math, comments, tags, embeds on 1.15.0 and latest; record verified names in `docs/ai/memory/tools.md` and `EXCLUDED_NODE_PATTERNS`; hover/click in Live Preview and Reading view, native vs fallback events); differences are fixed or the mockup is updated and re-approved; `[ref: PRD/AC-2.2]` `[ref: PRD/AC-10.1]` `[ref: PRD/AC-10.4]` `[ref: PRD/AC-17.5]`; secondary coverage for `[ref: PRD/AC-18.1]` `[ref: PRD/AC-18.3]`

- [ ] **T7.4 Performance benchmark** `[activity: optimize-performance]` `[parallel: true]`

  1. Prime: `[ref: SDD/Quality Requirements/Performance]`
  2. Test: generated 20k-note vault (`test/helpers/makeVault.ts`, first fixed to tag vocab as `manabi/vocab/<type>` via `vocabTag`, with a test that every generated note classifies): index slices ≤ 16 ms, total < 1.5 s desktop; burst of 500 changes → one event, one render per affected view; side panel < 100 ms; linker viewport ≤ 4 ms; live smoke on 5k notes with no main-thread frame > 50 ms
  3. Implement: `test/perf/*.test.ts` (run by `npm run test:perf`) and a live perf smoke
  4. Validate: benchmarks run as indicators (`npm run test:perf`, misses are warnings; `test:perf:strict` only on a quiet machine on request); results recorded in `docs/ai/memory/tools.md`; a repeated miss on a quiet machine is raised with the user, never a blocking gate
  5. Success: budgets measured and recorded; misses are warnings `[ref: SDD/Quality Requirements]`

- [ ] **T7.5 Manual device checklist** `[activity: test-strategy]` `[parallel: true]`

  1. Prime: `[ref: SDD/ADR-14]`; `test/manual/results.md`
  2. Test: checklist rows for IME (iOS kana + romaji keyboards, Android Gboard, macOS, Windows MS-IME), on-screen keyboard layout and 44 px targets, every feature smoke on one iOS and one Android device; timed rows on a mid-range phone (index build < 5 s for 20k notes, linker viewport ≤ 8 ms); KPI timing: 10 vocab notes with kanji, ≤ 30 s each including review
  3. Implement: complete `test/manual/results.md` with procedure, device, Obsidian version, result per row
  4. Validate: every manual row recorded for this release
  5. Success: `[ref: PRD/AC-18.1]` `[ref: PRD/AC-18.3]` `[ref: PRD/AC-18.4]`

- [ ] **T7.6 Release gates and documentation** `[activity: validate]`

  1. Prime: `[ref: SDD/Quality Requirements/Test gates]`; `[ref: PRD/Success Metrics]`; Obsidian community submission rules
  2. Test: traceability strict by default (113/113); coverage thresholds; Stryker core ≥ 85 %, kinds ≥ 80 %; bundle scan; developer scorecard ≥ 90 with no failures
  3. Implement: flip `TRACEABILITY_STRICT` default; strict mode also fails on AC ids in tests that do not exist in requirements.md and on manual ACs with any unrecorded device row; manual ACs (18.1, 18.3, 18.4) count only through recorded rows in `test/manual/results.md`, not through automated test titles (follow-ups from T1.5 and the Phase 1 check); CI job for coverage + guard + traceability; README (features, works-well-with, privacy, schema overview, migration note for Templater vaults), `docs/configuration.md` from the settings definitions; update `docs/ai/memory/*`
  4. Validate: `npm run build`, `npm test`, `npm run test:coverage`, `npm run lint` all green; live suite green
  5. Success: release go/no-go criteria met `[ref: SDD/Quality Requirements]` `[ref: PRD/Success Metrics]`

- [ ] **T7.7 Phase Validation** `[activity: validate]`

  - Run the full suite (unit, integration, live), lint, typecheck, build. Verify every SDD component exists at its mapped path and every AC is traced. Commit; ask before any outward step (repo visibility, release, obsidian-releases PR).
