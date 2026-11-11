# Context Memory

## Current focus (2026-11-11)
- Phase 5 (UI) and Phase 6 (linker) complete on `feat/001-manabi-core`; next: Phase 7, starting with T7.1 wiring (list in plan/phase-7.md T7.1 and the Open items below).
- Spec `docs/XDD/specs/001-manabi-core/`: research.md complete, requirements.md (PRD) approved; solution.md (SDD) complete, 15 ADRs confirmed.
  Implementation on branch `feat/001-manabi-core` (pushed, no PR yet): **Phase 1 complete** (2026-11-07), **Phase 2 (Pure core) complete** (2026-11-08). **Phase 3 (Note kinds) complete** (2026-11-08; T3.2–T3.5 recovered after a session crash). Follow-ups done: AC-8.1 translation suggestions wired in vocab/kanji/sentence, `kun_readings` plain hiragana, kinds helpers deduplicated (`textValue`, `nameKey`, `Values`, `PREVIEW_FIELD`, core `tagKey`). **Phase 4 (services/adapters) complete** (2026-11-11). Next: Phases 5/6 via `/implement 001`. Mode used: Agent Team, model tier hard (Opus implementers). UI mockups v3 approved (ADR-15).
- Decisions so far: README.md Decisions Log in the spec directory. Read it before proposing anything that might contradict it.

## Roadmap (approved plan, phases)
1. manabi-privat mirror — done (separate repo `../manabi-privat`, `sync.sh pull|push`).
2. This repo scaffolded from the Kouzou obsidian-plugin blueprint — done; spec in progress.
3. Plugin implementation (this spec).
4. One-off migration of the author's vault — a script in manabi-privat, **not** part of the plugin.
5. `demo-vault/` built by `scripts/build-demo-vault` from notes tagged `kinko/demo` in the mirror (no PDFs, no book covers).
6. Publish — ask the user before each outward step (making the repo public, the release, the obsidian-releases PR). Re-check that plugin id `manabi` is still free.

## Open items
- T5.6 done: `folders.templates` is the only template folder setting; the index snapshots `tagRoot` and the template folder (reload needed, the settings say so). T7.1 should reuse the services `ManabiPlugin.createSettingsTabDeps()` builds and wire `onCheckUpdates` (T5.2 dialog).
- Before T7.4: `test/helpers/makeVault.ts` tags vocab `manabi/vocab`, which classify rejects (only ~13k of 20k notes get a kind); fix in T7.4.
- T7.1 wiring: `Initializer.checkFirstRun`, `onSetup`/`onInitialize` (= `new SetupModal(app, deps, { start: "intro" | "preview" }).open()`, T5.2; `onCheckUpdates` already wired in `main.ts`), `VaultIndexService` `propWhitelist` + registry from `KIND_FACTORIES`.
- T7.1 wiring (T5.5): `ViewDeps.home: HomeServices` — `initState()` reads `data.initState`, `initialize()` calls `initializer.onInitialize`, and `onInitStateChange(cb)` **must fire** after `Initializer.markDone` and after the first-run dismissal (else the home banner stays). Register `SIDE_PANEL_VIEW_TYPE` with `new SidePanelView(leaf, { app, index, settings, actions, newNote })` (`newNote` = T5.2 type picker); T5.3's `open-side-panel` calls `openSidePanel(workspace)`.
- T7.1 wiring (T5.3, `src/ui/commands.ts`; `main.ts` untouched in T5.3): build one `FormServices` and `CommandDeps = { forms, templates, folders: FolderRoles, initialize, checkTemplateUpdates }`; `registerView(FORM_VIEW_TYPE, leaf => new FormView(leaf, forms))` and `SIDE_PANEL_VIEW_TYPE`; `registerCommands(this, deps)`, `registerMenus(this, deps)`; `const ribbon = registerRibbon(this, deps)` and call `ribbon.sync()` after every `saveSettings()` and in `onExternalSettingsChange`; `addExampleSentence = createAddExampleSentence(forms)` goes into `createFormActions(forms, addExampleSentence)` (code blocks and side panel); `initialize` = `new SetupModal(app, setupDeps, { start: "preview" }).open()`; `checkTemplateUpdates` = the existing `onCheckUpdates`; side panel `newNote` = `() => openTypePicker(deps)`.
- T7.1 follow-up: `Initializer.checkFirstRun` sets `initState = "dismissed"` before `await save()`; when wiring it, catch a rejected save and decide whether to restore the state (as `markDone` does).
- T7.1 wiring (Phase 6 linker): `const linker = new Linker({ index, shim, settings: () => this.settings })`; `this.addChild(linker)`; `registerLivePreviewLinker(this, linker)` (`services/linker-cm6`); `registerReadingLinker(this, linker)` (`services/linker-reading`); `if (__MANABI_DEV__) registerSyntaxNodeDump(this)` (keep the `if`: it drops the module from production); call `linker.reconfigure()` after every linker/folders settings save and in `onExternalSettingsChange` (a Virtual Linker toggle at runtime is only picked up on `reconfigure()`).
- Guide link (home welcome) = bare repo URL `https://github.com/MMoMM-org/obsidian-manabi` (already allowlisted); unverifiable while the repo is private — check at publish.
- tcs-git-helpers hooks are not active (`core.hooksPath` unset; vendored bundle v2.2.12 is outdated) → run `/tcs-git-helpers:git-setup`.
- GitHub repo `MMoMM-org/obsidian-manabi` is **private** until phase 6.
- Branches: `chore/scaffold-from-blueprint` → PR to main first; `docs/spec-001-manabi-core` is stacked on it.
- Lint warning `prefer-setting-definitions`: resolved by the SDD decision (minAppVersion 1.13, declarative settings only).

## Source vault access
- `../manabi-privat` is mounted **read-only** into this repo's Docker container (same path,
  via `extraVolumes` in `claude-docker/claude-docker-obsidian-manabi.json`). Use `vault/` there for fixtures and the demo-vault build.
- The Translate plugin folder in that mirror is masked by an empty volume in the container (it holds a DeepL key).
  On the host it is not masked — never read or copy it.
- Changes to the mirror happen only in the manabi-privat session; sync with the live vault is a manual host step.

## Never
- Copy `manabi-privat/vault/.obsidian/plugins/translate/data.json` anywhere: it holds a live DeepL key.
- Ship book cover banners or the textbook PDFs from the mirror.
