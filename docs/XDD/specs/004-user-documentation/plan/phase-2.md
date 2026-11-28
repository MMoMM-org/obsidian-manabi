---
title: "Phase 2: Docs pages and docs check"
status: in_progress
version: "1.0"
phase: 2
---

# Phase 2: Docs pages and docs check

## Phase Context

**GATE**: Read all referenced files before starting this phase.

**Specification References**:
- `[ref: PRD/Feature Requirements]` (UD-1 … UD-3, UD-6, UD-7)
- `[ref: SDD/User Interface & UX; lines: 597-624]` (information architecture, screenshot set, accessibility)
- `[ref: SDD/ADR-4, ADR-8; lines: 635-704]`
- `[ref: SDD/Test Examples as Interface Documentation; lines: 498-514]`
- `[ref: SDD/Known Technical Issues; lines: 760-768]` (issue #26)
- Code to document: `src/ui/commands.ts`, `src/ui/SidePanelView.ts`, `src/ui/views/*`, `src/ui/forms/*`, `src/kinds/*`, `src/core/{flashcard,review,init}.ts`, `src/ui/settings/SettingsTab.ts` and `definitions/`, `src/ui/modals/*`, `src/assets/templates/*`
- Current docs: `README.md`, `docs/configuration.md`; checks: `test/docs/configuration.test.ts`, `test/helpers/pluginEnv.ts`
- The feature inventory of 2026-11-28 (spec README context; re-verify each claim against the code)

**Key Decisions**:
- ADR-4 docs checks; ADR-8 README image addresses absolute on `main`, README links to pages absolute, pages relative; "personal note"; developer sections to `docs/development.md`; chapters from the book note or the side panel (#26)

**Dependencies**:
- Phase 1 (T1.4: the PNGs). T2.1 first (the checks guard every page). T2.2–T2.5 run in parallel (separate files); T2.6 last (index, Should pages, enables the full checks).

---

## Tasks

Delivers the README overview, the guide pages and the docs check, with the screenshots of Phase 1.

- [x] **T2.1 Docs check** `[activity: testing]`

  1. Prime: `test/docs/configuration.test.ts` (style), `test/helpers/pluginEnv.ts` (`loadPlugin`, `app.commands.commands`), `DOC_SHOTS` (`test/live/docScenes.ts`), `test/live/png.ts` (dimensions) `[ref: SDD/ADR-4]` `[ref: SDD/Acceptance Criteria — Docs check; lines: 717-757]`
  2. Test: helper functions tested on small Markdown fixtures: link and anchor extraction with GitHub's heading slugs (relative links only, anchors in the same and other pages), image extraction with alt text, README address pattern; then the real-docs assertions active now: every relative link and anchor in `README.md` and `docs/*.md` resolves (UD-2.7); every referenced image exists, has alt text, is ≤ 500 KB (UD-4.5, UD-4.7); README images use `https://raw.githubusercontent.com/MMoMM-org/obsidian-manabi/main/docs/images/<name>.png` (UD-1.2). Prepared but switched on by T2.6 (with a named flag in the file, not a skip): registry ↔ references ↔ files (UD-4.6), README shots 1200 × 800 (UD-8.1), every registered command name (dev-only excepted) in the docs and no "own note" (UD-3.1, UD-3.2)
  3. Implement: `test/docs/user-docs.test.ts`
  4. Validate: `npm test` green with the current docs (the active checks pass on today's README and configuration page, or the task fixes what they find)
  5. Success: drift in links, images and addresses fails the suite `[ref: PRD/UD-1.2, UD-2.7, UD-4.5, UD-4.7]`

- [x] **T2.2 README overview and developer docs** `[activity: documentation]` `[parallel: true]`

  1. Prime: `README.md` (all sections), `scripts/README.md` and `docs/ai/memory/*.md` references to README sections, Obsidian's developer policies (network disclosure) `[ref: PRD/Feature 1, Feature 6]` `[ref: SDD/User Interface & UX]`
  2. Test: T2.1's checks; review: no developer section left in the README; every moved section present in `docs/development.md` with its content; links to the moved sections updated
  3. Implement: `README.md`: tagline, the 3 README shots with captions, features linking to the guide pages (absolute `github.com/…/blob/main/docs/…`), Works well with, Privacy (every network use: Translate, web images as icons, none by Manabi itself), Installation, Documentation, License; `docs/development.md`: Development, Test vault, Demo vault, Release gates; the note review, schema and Templater sections leave the README (to T2.4, T2.5, T2.6)
  4. Validate: `npm test`
  5. Success: `[ref: PRD/UD-1.1, UD-1.3, UD-1.4, UD-6.1]`

- [x] **T2.3 Getting started** `[activity: documentation]` `[parallel: true]`

  1. Prime: setup modal and first-run notice (`SetupModal.ts`, `Initializer.ts`), type picker, ribbon, folder menu, forms (`FormView.ts`, keyboard rules), book and chapter creation (`manabi-actions`, side panel; #26), views (`manabi-chapters`, `manabi-chapter-notes`, `manabi-home`), side panel `[ref: PRD/UD-2.2, UD-2.6, UD-3.4]`
  2. Test: T2.1's checks; review against the code: every step works as written in the demo vault's state
  3. Implement: `docs/getting-started.md`: install, initialize the vault, first vocab note, a book and a chapter (from the book note), a note in the chapter, the views and the side panel, with the shots `setup-preview`, `type-picker`, `form-new-vocab`, `note-book`, `form-new-chapter`, `note-chapter`, `side-panel`; opening sentence and "Next" links
  4. Validate: `npm test`
  5. Success: a new user gets from install to a chapter with notes `[ref: PRD/UD-2.2, UD-3.4]`

- [x] **T2.4 Note kinds** `[activity: documentation]` `[parallel: true]`

  1. Prime: `src/kinds/*.ts` (fields, tags, folders, file names, duplicate checks, context), `src/core/schema.ts`, `src/assets/templates/*.md`, `src/ui/views/*`, edit rules (`FormView.ts`, `session.ts`), the linker (`src/services/Linker.ts`, `src/core/linker/*`), the README schema table (to be corrected) `[ref: PRD/UD-2.3, UD-3.3, UD-3.5, UD-3.6]`
  2. Test: T2.1's checks; review every table row against the kind definitions
  3. Implement: `docs/note-kinds.md`: classification by tag (including inline tags), one section per kind (purpose, how to create, form fields, properties and tags, views, screenshot), the corrected properties and tags table, editing (vocab only; what an edit changes), handsoff, automatic links with their limits (best effort, longest match without word boundaries, the どう in 食堂 (しょくどう) example, what to do: own Obsidian links, the longer word's note, excluded folders, off; `src/core/linker/trie.ts` `scan`, `src/core/linker/exclude.ts`); shots `note-vocab`, `note-kanji`, `form-new-kanji`, `note-grammar`, `note-collection`, `note-personal`, `note-book`, `note-chapter`, `note-exercise` (a shot that Phase 1 could not take yet is referenced in Phase 3)
  4. Validate: `npm test`
  5. Success: `[ref: PRD/UD-2.3, UD-3.3, UD-3.5, UD-3.6]`

- [x] **T2.5 Flashcards and review; Settings** `[activity: documentation]` `[parallel: true]`

  1. Prime: `src/core/flashcard.ts`, `src/core/review.ts`, `src/adapters/SrSettings.ts`, `src/services/ReviewTagToggle.ts`, spec 002, the README "Note review" section; `src/ui/settings/SettingsTab.ts` (order) and `definitions/*` (banners, format lines), `docs/configuration.md` `[ref: PRD/UD-2.4, UD-2.5]`
  2. Test: T2.1's checks; `test/docs/configuration.test.ts` stays green; review the section order against `SettingsTab.ts`
  3. Implement: `docs/flashcards-and-review.md` (card line format and direction, which kinds, what an edit keeps, following Spaced Repetition, review tags and their root, the toggle command; shots `flashcard-line`, `review-tags`); `docs/configuration.md` as the Settings page: tab order, the banners and format lines, one shot per section (`settings-*`)
  4. Validate: `npm test`
  5. Success: `[ref: PRD/UD-2.4, UD-2.5]`

- [ ] **T2.6 Index, templates and migration pages; full checks on** `[activity: documentation]`

  1. Prime: the pages of T2.2–T2.5; `TemplateDiff.ts`, `PlaceholderPicker.ts`, template commands; the README "Coming from a Templater vault" section; `PROP` (`src/core/schema.ts`), the demo's Another Quick Switcher settings (`manabi-demo/.obsidian/plugins/obsidian-another-quick-switcher/data.json`, `hotkeys.json`) and the handoff `../manabi-privat/obsidian-manabi/2026-11-28-quick-switcher-guide.md` `[ref: PRD/UD-2.1, UD-7.1, UD-7.2, UD-7.3]`
  2. Test: switch on T2.1's prepared checks (UD-3.1, UD-3.2, UD-4.6, UD-8.1); they pass, or the pages are completed until they do (shots still missing from Phase 1 are listed in the flag's exception set with the reason, emptied in Phase 3)
  3. Implement: `docs/README.md` (index by Start here, Guides, Reference, For developers), `docs/templates.md` (shot `template-updates`), `docs/migrating-from-templater.md`, `docs/another-quick-switcher.md` (shot `quick-switcher-romaji`; linked from the README's Works well with); "Next" links across pages
  4. Validate: `npm test`, lint, typecheck
  5. Success: `[ref: PRD/UD-2.1, UD-2.6, UD-3.1, UD-3.2, UD-4.6, UD-7.1, UD-7.2, UD-7.3]`

- [ ] **T2.7 Phase Validation** `[activity: validate]`

  - Run all tests, lint, typecheck. Review the pages against the code once more (names, steps, claims) and against PRD Feature 1–3, 6, 7. Note any README shot choice that differs from the SDD's proposal in the spec README.
