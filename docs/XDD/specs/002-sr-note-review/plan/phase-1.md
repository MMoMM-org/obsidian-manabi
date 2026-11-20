---
title: "Phase 1: Core rule, settings, review root and mockup"
status: in_progress
version: "1.0"
phase: 1
---

# Phase 1: Core rule, settings, review root and mockup

## Phase Context

**GATE**: Read all referenced files before starting this phase.

**Specification References**:
- `[ref: SDD/Application Data Models; lines: 326-350]`
- `[ref: SDD/Data Storage Changes; lines: 287-314]`
- `[ref: SDD/Implementation Examples; lines: 366-411]`
- `[ref: SDD/User Interface & UX; lines: 488-506]`
- `src/core/schema.ts` (tag builders, `validateTagRoot`), `src/core/settings.ts` (`readSection`), `src/adapters/SrSettings.ts`

**Key Decisions**:
- ADR-1 (one rule), ADR-2 (settings shape), ADR-3 (one follow switch), ADR-4 (root ≠ tag root)

**Dependencies**:
- None. T1.1, T1.2 and T1.4 run in parallel; T1.3 needs T1.1 and T1.2.

---

## Tasks

Establishes the review-tag rule, the stored settings, the effective review root, and the settings mockup for approval.

- [x] **T1.1 Review tag rule** `[activity: domain-modeling]` `[parallel: true]`

  1. Prime: SDD walkthrough and data models `[ref: SDD/Implementation Examples; lines: 368-411]`; `chapterTag`, `tagKey`, `validateTagRoot` in `src/core/schema.ts` / `src/core/text.ts`
  2. Test: `test/core/review.test.ts` — RV-1.1 full kind tag path for vocab, kanji, grammar, note (with and without sub); RV-1.6 one chapter tag per chapter, book tags ignored, none without chapters; RV-1.3 [] for collection, book, chapter, exercise; RV-1.4 no review tag starts with `<tagRoot>/`; dedup by `tagKey`; kind tag prefix needs a segment boundary (`manabi/vocabx` is not vocab); nested root `study/review`; `reviewTagsIn` finds root and sub-tags only (not `fukushuuX`); RV-2.4 `validateReviewTag` reasons empty, whitespace, hash, slash-edge, tag-root, and accepts `study/review`
  3. Implement: `src/core/review.ts` — `REVIEW_KINDS`, `reviewTags`, `reviewTagsIn`, `validateReviewTag`
  4. Validate: unit tests, lint, typecheck; no Obsidian import in core
  5. Success: walkthrough examples hold `[ref: PRD/RV-1.1, RV-1.3, RV-1.4, RV-1.6, RV-2.4]`

- [x] **T1.2 Reviews settings section** `[activity: domain-modeling]` `[parallel: true]`

  1. Prime: `readSettings` / `section` / `readSection` in `src/core/settings.ts` `[ref: SDD/Data Storage Changes; lines: 287-314]`
  2. Test: `test/core/settings.test.ts` — RV-2.1 defaults (enabled, `fukushuu`, all four kinds); stored data without `reviews` gets defaults; partial `kinds` merged per key; wrong types fall back per key; unknown keys dropped; `schemaVersion` unchanged; `settingPath` leaves `reviews.kinds.vocab` … resolve
  3. Implement: `Settings.reviews`, default, nested section reader for `kinds`
  4. Validate: unit tests incl. existing migration tests; typecheck
  5. Success: `defaultData().settings.reviews` as specified `[ref: PRD/RV-2.1]`; `[ref: SDD/ADR-2]`

- [ ] **T1.3 Effective review root** `[activity: backend-integration]`

  1. Prime: `readSrSettings`, `firstTag`, `cardFormat` `[ref: SDD/Application Data Models; lines: 340-350]`; SR `tagsToReview` facts `[ref: SDD/Implementation Gotchas]`
  2. Test: `test/adapters/SrSettings.test.ts` — `readSrSettings` reads `reviewTag` from `tagsToReview[0]` (strips `#`, ignores empty/`#`); `reviewRoot`: followed + SR entry → source sr (RV-2.2); follow off, SR missing, SR without entry → Manabi's tag (RV-2.3, RV-1.5); SR entry equal to `tagRoot` → Manabi's tag with reason `sr-collides` (ADR-4); invalid SR entry (spaces) → Manabi's tag
  3. Implement: extend `SrSettings` and add `reviewRoot(settings, shim)`
  4. Validate: unit tests with the fake SR plugin (`makeApp({ plugins })`); typecheck
  5. Success: all root branches covered `[ref: PRD/RV-1.5, RV-2.2, RV-2.3]`; `[ref: SDD/ADR-3, ADR-4]`

- [ ] **T1.4 Settings mockup state `settings:reviews`** `[activity: frontend-ui]` `[parallel: true]`

  1. Prime: `settings(s)` render and SCREENS in `docs/XDD/specs/001-manabi-core/mockups/index.html`; `test/live/mockups.ts` parser rules; `test/live/screenScenarios.ts` `[ref: SDD/User Interface & UX; lines: 488-506]`
  2. Test: `test/live-unit/mockups.test.ts` passes with the new state (scenario or unreachable reason for `settings:reviews`)
  3. Implement: Reviews group after Flashcards in `settings(s)` (rows per SDD table, SR followed vs. Manabi states), state `["reviews", "Reviews", ["AC-17.1"]]` (mockup ids stay spec-001 AC ids; the RV ids go in the notes line), scenario `settings:reviews` (`settingsAt(ui, /note review/i)`)
  4. Validate: open the mockup; mockup unit tests pass
  5. Success: **user approves the mockup** before T3.1 starts `[ref: SDD/CON-6]`

- [ ] **T1.5 Phase Validation** `[activity: validate]`

  - Run all Phase 1 tests, lint and typecheck. Verify against SDD data models and the walkthrough. Mockup approval recorded in the spec README Decisions Log.
