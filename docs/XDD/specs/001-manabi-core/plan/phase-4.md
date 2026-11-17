---
title: "Phase 4: Services and adapters"
status: completed
version: "1.0"
phase: 4
---

# Phase 4: Services and adapters

## Phase Context

**GATE**: Read all referenced files before starting this phase.

**Specification References**:
- `[ref: SDD/Internal API Changes]` `NoteCreator`, `NoteEditor`, `TemplateStore`, `VaultIndex`, `TranslateAdapter`
- `[ref: SDD/Complex Logic]` NoteCreator algorithm, template status
- `[ref: SDD/Error Handling]`
- `[ref: SDD/Integration Points]`; `[ref: SDD/Implementation Gotchas]`
- `[ref: SDD/ADR-6]`, `[ref: SDD/ADR-7]`, `[ref: SDD/ADR-8]`, `[ref: SDD/ADR-13]`

**Key Decisions**:
- ADR-6: preflight right before writing; companions first, primary last; rollback via `fileManager.trashFile`.
- ADR-7: edits only inside `processFrontMatter` with managed-field baseline diff; `handsoff` checked twice; card line via `vault.process`.
- ADR-13: lazy plugin lookup per call; Translate timeout 8 s, never `detect()`.

**Dependencies**:
- Phases 2 and 3. All tests use the behavioural fake from T1.3.

---

## Tasks

Delivers the Obsidian-side services that read, create and edit notes and templates, and the adapters to optional plugins, all tested against the fake vault.

- [x] **T4.1 Plugin shim and adapters** `[activity: integration]` `[parallel: true]`

  1. Prime: `[ref: SDD/ADR-13]`; `[ref: SDD/Integration Points]`; research.md §3
  2. Test: shim returns null when `app.plugins` is absent or malformed and when a plugin is disabled; Translate: `canTranslate` as property or function, timeout → `{ok:false, reason:"timeout"}`, status ≥ 400 / throw / empty → error, `detect` never called; SR settings read with fallbacks `:::` / `:=:` / `ankikaado` (`#` stripped); `flashcards.followSr` default is `true` (README 2026-11-11); Virtual Linker detection by `enabledPlugins`
  3. Implement: `src/adapters/PluginShim.ts`, `TranslateAdapter.ts`, `SrSettings.ts`
  4. Validate: unit tests with fake plugin registry
  5. Success: suggestions when available `[ref: PRD/AC-8.1]`; missing/failing/slow never blocks `[ref: PRD/AC-8.3]`; SR separators and tag `[ref: PRD/AC-9.2]`; Virtual Linker detection `[ref: PRD/AC-10.6]`

- [x] **T4.2 VaultIndexService** `[activity: data-architecture]` `[parallel: true]`

  1. Prime: `[ref: SDD/ADR-3]`; `[ref: SDD/Implementation Gotchas]` (rename, resolved, create-on-load); `[ref: SDD/Quality Requirements/Performance]`
  2. Test: build starts after layout-ready and first `resolved`, in slices ≤ 8 ms with yields; null caches retried on `changed`; incremental `changed`/`deleted`/`rename`; never rebuild on `resolved`; 250 ms debounced merged diffs, nothing emitted when empty; `state` building → ready; `cancelled` on unload stops within one slice; 20k synthetic notes build within budget, no `vault.read`
  3. Implement: `src/services/VaultIndexService.ts` wiring `core/index/store` + `kinds/registry.classify`
  4. Validate: mock integration tests with fake timers; benchmark
  5. Success: views update after related changes `[ref: PRD/AC-13.1]`; performance budgets `[ref: SDD/Quality Requirements]`

- [x] **T4.3 FolderRoles** `[activity: integration]` `[parallel: true]`

  1. Prime: `[ref: SDD/Data Storage Changes]` (`FolderRole`, defaults); `[ref: PRD/Feature 20]`
  2. Test: role → folder path with book pattern; folder settings and pattern segments with `..`, empty or absolute parts rejected; NFC/NFD folder on disk matches NFC setting (all 9 encoding cases); segment-by-segment folder creation tolerating "exists"; rename offer only when old exists and new path free, executes `fileManager.renameFile`; role of a folder for the context-menu pre-selection
  3. Implement: `src/services/FolderRoles.ts`
  4. Validate: mock integration tests with generated NFD paths
  5. Success: encoding-independent names `[ref: PRD/AC-18.5]`; rename existing folder `[ref: PRD/AC-20.1]`; note placed in role folder `[ref: PRD/AC-2.9]`

- [x] **T4.4 TemplateStore and bundled templates** `[activity: integration]`

  1. Prime: `[ref: SDD/ADR-5]`, `[ref: SDD/ADR-8]`; `[ref: SDD/Complex Logic]` (status); `[ref: PRD/Feature 15, 16, 21]`; source vault templates (read-only) for layouts
  2. Test: vault template used when present, bundled default + restore notice otherwise; render produces valid frontmatter via `parseYaml`/`stringifyYaml`; property type violations abort with `template-property` (pin quoting of `no`, `null`, `~`, `1e3`, numeric titles; add quoting guard if needed); "Open template" / "Use default once" error path; Validate report per template; status list default / modified / update / missing; Update in place re-verifies inside `vault.process`; `.new.md`, diff, skip, restore; one notice per plugin version when updates exist and notices are on; placeholder catalogue per template; kanji template places readings before the first heading; SR card-pattern scan over every bundled template finds only the intended card line; render passes `BASE_PROPERTY_RULES` plus `pattern` rules built from core/codes (`BOOK_CODE_PATTERN` for `book_code`, `COLLECTION_CODE_PATTERN` for `collection_code`, a chapter-code pattern for `chapter_code`, added to core/codes); a rendered note with a bad `book_code` aborts with `template-property` and writes nothing
  3. Implement: `src/services/TemplateStore.ts`; `src/assets/templates/{vocab,kanji,grammar,collection,note,book,chapter,exercise,home}.md` using `manabi-*` blocks and callouts
  4. Validate: mock integration tests
  5. Success: `[ref: PRD/AC-15.1]` `[ref: PRD/AC-15.4]` `[ref: PRD/AC-15.6]` `[ref: PRD/AC-16.1]` `[ref: PRD/AC-16.2]` `[ref: PRD/AC-16.3]` `[ref: PRD/AC-16.4]` `[ref: PRD/AC-16.5]` `[ref: PRD/AC-9.3]` `[ref: PRD/AC-4.2]`; catalogue for Insert placeholder `[ref: PRD/AC-21.1]`

- [x] **T4.5 NoteCreator** `[activity: integration]`

  1. Prime: `[ref: SDD/Complex Logic]` (NoteCreator); `[ref: SDD/ADR-6]`; `[ref: SDD/Error Handling]`
  2. Test: happy path writes folders → companions → primary and applies patches; preflight collision aborts before the first write; "Create anyway" saves with ` 2`; fault injection at every write position of an 8-file plan leaves no artefacts (or reports leftovers); pre-existing items never touched; template error writes nothing; unknown-placeholder warnings returned; kanji companions created without dialogs with the meanings already in the request (prefetched by the form, T5.1; NoteCreator never calls Translate) and listed; `next_chapter` patched (a failing patch keeps the note and returns a warning; a vanished or `handsoff` target is skipped); `linker-include` and card line present; card line uses `cardFormat(settings, shim)` from T4.1 (SR separators and tag when `followSr`, else Manabi's) instead of the kinds' hard-coded separators and `settings.flashcards.tag`; no romaji generated when disabled and nothing backfilled
  3. Implement: `src/services/NoteCreator.ts`, consuming `buildCreatePlan` / `missingFolders` from `core/plan.ts` (no own plan type)
  4. Validate: mock integration tests with FakeVault `failNext`
  5. Success: `[ref: PRD/AC-2.6]` `[ref: PRD/AC-2.8]` `[ref: PRD/AC-2.9]` `[ref: PRD/AC-4.4]` `[ref: PRD/AC-6.4]` `[ref: PRD/AC-7.8]` `[ref: PRD/AC-9.1]` `[ref: PRD/AC-10.7]` `[ref: PRD/AC-15.3]` `[ref: PRD/AC-15.5]`

- [x] **T4.6 NoteEditor** `[activity: integration]`

  1. Prime: `[ref: SDD/ADR-7]`; `[ref: PRD/Feature 11, 12]`
  2. Test: open returns current values from the cache (romaji kept although disabled) or read-only for `handsoff`; save changes only managed frontmatter, body untouched unless card update ticked; card update preserves `<!--SR:…-->`, ambiguity → "not updated"; updated card line uses `cardFormat(settings, shim)` from T4.1; `replaceCardLine`'s `{ok:false, reason}` maps to ErrorCode `card-not-found` / `card-ambiguous`; managed-field change since open → conflict, Overwrite/Reload paths; `handsoff` added after open respected inside callback; aliases updated by contributed diff; a title change renames via `fileManager.renameFile` (collision → `path-blocked`, nothing written; failed rename → `write-failed`, card line not updated); order frontmatter → rename → card line; a cache pre-check runs before any write; sentence lines replace the selection or land on their own lines (the caller passes the selected text as the Japanese line)
  3. Implement: `src/services/NoteEditor.ts`
  4. Validate: mock integration tests
  5. Success: `[ref: PRD/AC-11.1]` `[ref: PRD/AC-11.4]` `[ref: PRD/AC-11.6]` `[ref: PRD/AC-10.8]` `[ref: PRD/AC-10.9]` `[ref: PRD/AC-9.4]` `[ref: PRD/AC-12.2]` `[ref: PRD/AC-7.7]`

- [x] **T4.7 Initializer** `[activity: integration]`

  1. Prime: `[ref: SDD/User Interface & UX]` (first run); `[ref: PRD/Feature 1]`
  2. Test: empty vault → setup-modal decision, non-empty → notice decision; folder names chosen in the setup step are saved before the preview; `dismissed` persisted when shown; `planInit` lists create / keep / conflict; apply creates only missing items, writes manifest hashes of exactly what it wrote, reports counts; re-run → nothing to do; 0 writes without user action
  3. Implement: `src/services/Initializer.ts`
  4. Validate: mock integration tests (write counter on FakeVault)
  5. Success: `[ref: PRD/AC-1.1]` `[ref: PRD/AC-1.2]` `[ref: PRD/AC-1.3]` `[ref: PRD/AC-1.4]` `[ref: PRD/AC-1.5]` `[ref: PRD/AC-1.6]` `[ref: PRD/AC-1.7]`

- [x] **T4.8 Phase Validation** `[activity: validate]`

  - Run all Phase 4 tests; services/adapters coverage ≥ 80 / 70; perf test (indicator, warns only): one incremental note update (index upsert + linker trie patch combined) < 5 ms `[ref: SDD/Quality Requirements/Performance]`; guard test confirms `app.plugins` only in PluginShim; register all eight kinds in `KIND_FACTORIES` (`src/kinds/registry.ts`) with a test that every schema kind id is registered and builds for default settings. Commit.
