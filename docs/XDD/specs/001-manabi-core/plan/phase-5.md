---
title: "Phase 5: User interface"
status: completed
version: "1.0"
phase: 5
---

# Phase 5: User interface

## Phase Context

**GATE**: Read all referenced files before starting this phase.

**Specification References**:
- `[ref: SDD/User Interface & UX]` wireframe, state diagram, first run, interaction rules
- `[ref: SDD/Internal API Changes]` code blocks and commands tables
- `[ref: SDD/ADR-2]`, `[ref: SDD/ADR-9]`, `[ref: SDD/ADR-10]`
- `[ref: SDD/Implementation Gotchas]` (`navigation = false`, deferred leaves, stale `ctx.frontmatter`, render-child unloads)
- `[ref: SDD/System-Wide Patterns]` security (no innerHTML), accessibility

**Key Decisions**:
- ADR-2: vanilla DOM via `createEl`; no framework.
- ADR-9: drafts in view state, debounced `requestSaveLayout`, leaf detached on Create/Cancel.
- ADR-10: settings only through `getSettingDefinitions()`; HeaderSection as render item.

**Dependencies**:
- Phase 4. Phases 5 and 6 run sequentially (5, then 6) by decision 2026-11-11.
- **Gate:** UI mockups (`docs/XDD/specs/001-manabi-core/mockups/index.html`) approved by the user and logged in the spec README (ADR-15). Each task implements the mockup screens named in its Prime step; any visual deviation is first made in the mockup and re-approved.

---

## Tasks

Delivers every user-facing surface: the form tab, modals, entry points, in-note views, home and side panel, and settings. Tests use the fake app and jsdom; live layout checks follow in Phase 7.

- [x] **T5.1 FormView, widgets and input guard** `[activity: frontend-ui]`

  1. Prime: `[ref: mockups/index.html: New vocab, Edit vocab, New kanji, Grammar · collection · note, Book · chapter · exercise, Example sentence]`; `[ref: SDD/User Interface & UX]`; `[ref: SDD/ADR-9]`; `[ref: SDD/Runtime View/Primary Flow]`
  2. Test: opens in `getLeaf('tab')` with `navigation = false`; all fields of the spec rendered, title focused; Enter in the title moves focus to the visible reading field; kana assist on reading fields when enabled; "Loading index…" while the index builds and no "no duplicate" claim; widgets for text, textarea, segmented (arrow keys), combobox, multi, toggle, readonly; Esc/Cancel writes nothing and closes; Create disabled with field errors; sanitised save-name preview; duplicate banner with Open existing / Create anyway; locked context chip; translation spinner and "automatic" badge; IME sequences from `test/helpers/ime.ts` never submit; plain Enter in a single-line field (`keyAction` → `next`) moves focus to the next field and never submits, textarea Enter inserts a newline; Mod+Enter or the visible "Create ⌘↵" button submits from any field; field-local Enter actions (tag picker "new tag" row) take precedence; Tab order = DOM order; mobile: advanced group collapsed, sticky action bar, ≥ 44 px targets class; draft saved and restored, invalid draft shows "This form can no longer be restored"; write failure keeps input; after Create the note opens per `openAfterCreate` (tab / split / none); Cancel disabled while submitting; double activation creates once; edit mode reuses an existing tab for the same file and shows conflict choices, the sanitised new file name when the title changes, `path-blocked`/`write-failed` keeping the form open, and "Properties saved; flashcard line not updated." after a card miss; a failed `open` shows a Notice and no form; the view owns the form flags `locked`, `touched`, `needsDupAck` and `plannedPath` (SDD Interaction Design: State; not in the core store); kanji companion meanings are prefetched by the form while the user types (Translate per single character, in the background, results stored in the request's companion values; Create never waits for them) — AC-4.4 prefetch half; the form store gets window-bound timers (`activeWindow.setTimeout`) as its `schedule`, tests a deterministic fake `Schedule`
  3. Implement: `src/ui/forms/FormView.ts`, `render.ts`, `input-guard.ts`; `styles.css` (`mnb-` classes, `.is-mobile` rules, callout CSS)
  4. Validate: jsdom integration tests; stylelint
  5. Success: `[ref: PRD/AC-2.1]` `[ref: PRD/AC-2.2]` `[ref: PRD/AC-2.3]` `[ref: PRD/AC-2.4]` `[ref: PRD/AC-2.5]` `[ref: PRD/AC-2.7]` `[ref: PRD/AC-2.9]` `[ref: PRD/AC-3.2]` `[ref: PRD/AC-3.1]` `[ref: PRD/AC-4.3]` `[ref: PRD/AC-4.4]` `[ref: PRD/AC-18.1]` `[ref: PRD/AC-18.2]` `[ref: PRD/AC-18.3]`

- [x] **T5.2 Modals** `[activity: frontend-ui]` `[parallel: true]`

  1. Prime: `[ref: mockups/index.html: Dialogs, Notices]`; `[ref: SDD/User Interface & UX]` (first run); `[ref: PRD/Feature 1, 16]`
  2. Test: type picker lists kinds with pre-selection; folder fields use an `AbstractInputSuggest` folder suggester (existing folders + new path); init preview offers Back / Cancel / Create; template-update dialog lists every pending template (selectable) with a scrollable diff; setup modal offers Initialize / Choose folder names first / Not now, the folder-names step validates segments and continues to the preview; init preview groups create / keep / conflict; report shows counts and next steps; template diff modal renders unified diff (text nodes only); rollback report lists leftover files with Open links (keep-forms and Overwrite/Reload are inline banners in the form, T5.1; no `Confirm.ts`, decision 2026-11-11)
  3. Implement: `src/ui/modals/TypePicker.ts`, `SetupModal.ts`, `InitPreview.ts`, `InitReport.ts`, `TemplateDiff.ts`, `RollbackReport.ts`
  4. Validate: jsdom tests
  5. Success: setup dialog `[ref: PRD/AC-1.1]`; preview before writing `[ref: PRD/AC-1.4]`; report counts `[ref: PRD/AC-1.5]`; view differences `[ref: PRD/AC-16.3]`

- [x] **T5.3 Commands, ribbon and menus** `[activity: frontend-ui]` `[parallel: true]`

  1. Prime: `[ref: SDD/Internal API Changes]` (commands table); `[ref: PRD/Feature 2, 19, 21, 22]`
  2. Test: one command per kind + `new-any`, none with hotkeys, ids/names without plugin name or "command"; `edit-vocab` available only on vocab notes; `add-example-sentence` opens the sentence form with the selection as the Japanese line and its confirm replaces the selection; `edit-vocab` checkCallback is true only when `index.state === "ready"` and the active file is an indexed vocab note (`NoteEditor.open` throws otherwise); selection commands (kanji variant only for exactly one kanji); `insert-placeholder` only in the template folder and inserts at the cursor; folder context menu "New Manabi note here" with role pre-selection; ribbon icon toggled by setting
  3. Implement: `src/ui/commands.ts`
  4. Validate: mock integration tests (`executeCommandById`, `checkCallback`)
  5. Success: `[ref: PRD/AC-2.10]` `[ref: PRD/AC-2.11]` `[ref: PRD/AC-12.1]` `[ref: PRD/AC-19.1]` `[ref: PRD/AC-19.2]` `[ref: PRD/AC-21.1]` `[ref: PRD/AC-22.1]`

- [x] **T5.4 In-note views** `[activity: frontend-ui]` `[parallel: true]`

  1. Prime: `[ref: mockups/index.html: Vocab note, Chapter note, Book note]`; `[ref: SDD/Internal API Changes]` (code blocks table); `[ref: SDD/Implementation Gotchas]`; `[ref: PRD/Feature 13]`
  2. Test: each `manabi-*` block renders from the index; re-renders only on affected index changes, unsubscribes on unload; empty states with action buttons; missing reference named, rest shown; render error contained in the block; exact code matching; actions block per host kind; vocab card shows existing romaji even when romaji is disabled and has an Edit button; links are `a.internal-link[data-href]` built with `createEl`; lists capped at 100 + "Show more"; hostile titles render as text; "Loading index…" until the index is ready
  3. Implement: `src/ui/views/*.ts`, `shared.ts`
  4. Validate: jsdom tests with fake index events
  5. Success: `[ref: PRD/AC-13.1]` `[ref: PRD/AC-13.2]` `[ref: PRD/AC-13.3]` `[ref: PRD/AC-13.4]` `[ref: PRD/AC-13.5]` `[ref: PRD/AC-13.6]` `[ref: PRD/AC-7.7]` `[ref: PRD/AC-11.1]`

- [x] **T5.5 Home view and side panel** `[activity: frontend-ui]` `[parallel: true]`

  1. Prime: `[ref: mockups/index.html: Home, Side panel]`; `[ref: PRD/Feature 14]`; `[ref: SDD/Implementation Gotchas]` (`active-leaf-change` on the panel itself)
  2. Test: home shows counts, recent notes, last chapter, "Loading index…" while building; welcome with "Create your first vocab" / "Add a book" when no Manabi note exists and hidden afterwards; "Initialize vault" while not initialised; side panel via `ensureSideLeaf`, `navigation = false`, actions for the active Manabi note first (from `file-open` / `getActiveFile()`), then place (book › chapter › note) and neighbours (previous/next, related kanji/collections), then "Continue with" and a collapsed recent list, no counts; home welcome links to the guide (add the guide URL to `BUNDLE_URL_ALLOWLIST` in `test/helpers/staticGuards.ts`)
  3. Implement: `src/ui/views/Home.ts`, `src/ui/SidePanelView.ts`
  4. Validate: jsdom tests
  5. Success: `[ref: PRD/AC-14.1]` `[ref: PRD/AC-14.2]` `[ref: PRD/AC-14.3]` `[ref: PRD/AC-14.4]`

- [x] **T5.6 Declarative settings** `[activity: frontend-ui]` `[parallel: true]`

  1. Prime: `[ref: mockups/index.html: Settings]`; `[ref: SDD/ADR-10]`; `[ref: SDD/Data Storage Changes]` (`Settings`); `src/settings/*` (scaffold to move)
  2. Test: definitions cover every setting incl. tag root (existing notes keep the old root; takes effect after a reload, the setting says so); hints "apply to new notes only" on language/translation; two translation toggles ("English suggestions", "Native-language suggestions"); translation settings disabled with explanation and a link to the Translate plugin page when Translate is missing (verify the URL; add it to `BUNDLE_URL_ALLOWLIST`); every folder role editable with the folder suggester; linker auto state explained when Virtual Linker is enabled, user can still turn it on and then sees the double-linking warning; excluded folders list; templates list with status chips and Open/Restore; folder change triggers rename offer; dotted keys persisted via overridden get/setControlValue; HeaderSection rendered as first item; no `display()`; sentence-case lint passes (`--max-warnings 0`); kana-assist toggle whose description says that ん before a vowel is typed `nn`; one source of truth for the template folder (decided 2026-11-11: `folders.templates` is the single setting, a legacy `templateFolder` is folded in by `migrate`, and `VaultIndexService` snapshots it with `tagRoot` at construction; `FolderRoles`, `Initializer.saveFolderNames` and `kinds/registry` (`classifier`, `isIndexExcluded`) read it); Flashcards section per mockup v4.1 (approved 2026-11-11): flashcard line toggle, direction, follow-SR toggle, read-only "Lines are written as …" line showing the separators and tag in use, flashcard tag; while Spaced Repetition is missing or disabled, the follow-SR toggle is disabled with "Available when Spaced Repetition is enabled.", the flashcard line text says Manabi only writes the line and reviewing is done by Spaced Repetition, and an info banner says there is no flashcard review yet, the lines still work once the plugin is installed, with a link to https://community.obsidian.md/plugins/obsidian-spaced-repetition (verify the URL; add it to `BUNDLE_URL_ALLOWLIST`); default separators stay `:::` / `:=:`; icons accept text, emoji or a one-line image embed, and a missing embedded file warns; Notes and Display groups per mockup v4.1/v4.2; settings sections from a newer `schemaVersion` shown read-only
  3. Implement: move `src/settings/` to `src/ui/settings/` and `test/settings/HeaderSection.test.ts` + `test/settings/SettingsTab.test.ts` to `test/ui/settings/` (fix imports); rewrite `SettingsTab.ts`; remove `exampleSetting`; extend the minimal declarative tab created in T1.1 (deviation: `--max-warnings 0` required `display()` to go early; suppressing obsidianmd rules is blocked)
  4. Validate: mock tests with the definitions renderer; lint (`prefer-setting-definitions`, `ui/sentence-case`)
  5. Success: `[ref: PRD/AC-17.1]` `[ref: PRD/AC-17.2]` `[ref: PRD/AC-17.3]` `[ref: PRD/AC-17.4]` `[ref: PRD/AC-17.6]` `[ref: PRD/AC-15.7]` `[ref: PRD/AC-10.5]` `[ref: PRD/AC-20.1]`

- [x] **T5.8 Drift fixes** `[activity: frontend-ui]` (added 2026-11-11 after the Phase 5 drift check)

  1. Prime: README Decisions Log row "Phase 5 drift check"; `[ref: PRD/AC-5.4]` `[ref: PRD/AC-10.5]` `[ref: PRD/AC-17.2]` `[ref: PRD/AC-2.9]`
  2. Test: folder menu passes the clicked folder as prefill to kinds with a folder field (note in a notes sub-folder gets the sub-folder and tag); bundled `book.md` has a `manabi-collection` block and existing vaults are offered the update; AC-10.5 settings tests carry the id; `openAfterCreate` split vs tab distinguished; kanji reading rows chosen by FieldDef `widget: "reading-rows"`; English and suggestion toggles show the full new-notes hint; kinds flag `copyBanner` renamed `copyBookProperties`
  3. Implement: `src/ui/commands.ts`, `src/assets/templates/book.md`, `src/core/types.ts`, `src/kinds/*`, `src/ui/forms/render.ts`, `src/ui/settings/definitions/languages.ts`
  4. Validate: typecheck, test, lint
  5. Success: drift findings D-F1, D-F2, D-F3, D-F5, D-F9, A-W8 closed

- [x] **T5.7 Phase Validation** `[activity: validate]` (2026-11-11: 3184 tests, UI coverage 96–100 % lines, guard test green, build green; the manual smoke is deferred to Phase 7 by user decision, because `main.ts` wiring is T7.1 — T7.x live screenshots cover every mockup screen and state)

  - Run all Phase 5 tests; UI coverage ≥ 60 % lines; guard test (no innerHTML) green; manual smoke in `test/Manabi-Test` via `npm run dev`, walking every mockup screen and state on desktop and with `emulateMobile`, light and dark; differences are fixed or the mockup is updated and re-approved. Commit.
