---
title: "Phase 5: Live integration and docs"
status: in_progress
version: "1.0"
phase: 5
---

# Phase 5: Live integration and docs

## Phase Context

**GATE**: Read all referenced files before starting this phase.

**Specification References**:
- `[ref: SDD/Quality Requirements; lines: 683-689]` (contrast, reliability, bundle)
- `[ref: SDD/Risks and Technical Debt; lines: 725-747]` (tooltip, contrast values, cssclasses in Live Preview)
- `[ref: SDD/Acceptance Criteria; lines: 690-724]`
- Code: `test/live/linker.test.ts`, `test/live/linker.targets.test.ts`, `test/live/screenshots.test.ts`, `test/live/screenScenarios.ts`, `docs/live-testing.md`, `docs/configuration.md`, `README.md`

**Key Decisions**:
- ADR-3 contrast figures are confirmed by measuring computed colours live.
- ADR-6: the first host run showed a tooltip for `aria-label` on Mod-hover; resolved by the user's decision to carry the word type in `aria-description` (Decisions Log). T5.1 verifies live that no tooltip appears.
- Perf tests are warn-only and run only on the user's go (never part of this phase's gate).

**Dependencies**:
- Phases 3 and 4.

---

## Tasks

Proves the feature end to end in a real Obsidian and documents it.

- [x] **T5.1 Live behaviour tests** `[activity: validate]`

  1. Prime: existing live linker tests and helpers; test vault notes
  2. Test: `test/live/linker.test.ts` / `linker.targets.test.ts` — in Live Preview and Reading view: verb/noun/adjective/adverb links carry their attribute, conjugated form coloured, kanji-only and "other" uncoloured, German/romaji text untouched; ambiguous agreeing/disagreeing cases; changing a vocab note's type in the form recolours an open note without reload (Reading view within the debounce); `manabi-plain` in `cssclasses` removes colours in both views and adding/removing it updates; hovering a coloured single-target link shows the page preview and no Obsidian tooltip (ADR-6); command toggles colours in open views; the colour picker of a type with a null colour opens on the theme colour, not black (Phase 4 drift check: the probe needs the row in the document); dragging the picker saves once
  3. Implement: live tests and test-vault fixtures (vocab notes with types, a note with `manabi-plain`)
  4. Validate: `npm run build && npm run test:live` green
  5. Success: PRD Features 1, 2, 4, 5 and 6 verified in a real Obsidian `[ref: SDD/SDD-1, SDD-5, SDD-13, SDD-15, SDD-17]`

- [x] **T5.2 Screenshots and contrast check** `[activity: validate]` `[parallel: true]`

  1. Prime: screenshot scenarios for the T1.1 states; `test/live/mockups.ts` coverage
  2. Test: screenshot scenarios for every new mockup state (desktop light/dark); a live contrast check reads computed colours of each default word type colour and its background in a note and inside a callout, light and dark default theme, and asserts ≥ 4.5:1; a check that a theme without `--color-*` variables yields the link colour mixed 50 % with the text colour (Phase 5 drift check); scenarios are also captured on the emulated phone, hover excluded
  3. Implement: scenarios in `test/live/screenScenarios.ts`, screenshots in `test/live/screenshots/`, contrast helper
  4. Validate: `npm run test:live` green; screenshots match the approved mockup; mockup coverage test green
  5. Success: visual contract met; default colours readable `[ref: PRD/AC-1.5, 1.6, 3.2]` `[ref: SDD/SDD-3, SDD-4, SDD-9]`

- [x] **T5.3 User documentation** `[activity: documentation]` `[parallel: true]`

  1. Prime: `docs/configuration.md` Linking section, `README.md` feature list
  2. Test: n/a (docs); links and anchors resolve
  3. Implement: `docs/configuration.md` — "Word type colours" settings, how the word type is taken from the vocab note, several-targets rule, command, `manabi-plain`, CSS hooks (`data-mnb-word-type`, `--mnb-word-type-color`) for snippets; `README.md` feature line; reference issue #48 as the planned follow-up for words without vocab notes
  4. Validate: markdown lint (if configured) clean; read-through against the PRD
  5. Success: users can find, configure and switch off the feature `[ref: PRD/Feature 3, Feature 6]`

- [ ] **T5.4 Phase Validation** `[activity: validate]`

  - Run `npm test`, `npm run lint`, `npm run build`, `npm run test:live`. Walk the AC → task map in plan/README.md and tick every SDD criterion with evidence. Bundle growth < 5 KB (compare `build/main.js` size with the 258 KB baseline). Offer — do not start — a perf run (`npm run test:perf`) to the user.
