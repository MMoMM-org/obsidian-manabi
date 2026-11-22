---
title: "Phase 2: Create, edit and toggle command"
status: completed
version: "1.0"
phase: 2
---

# Phase 2: Create, edit and toggle command

## Phase Context

**GATE**: Read all referenced files before starting this phase.

**Specification References**:
- `[ref: SDD/Primary Flow; lines: 416-440]`
- `[ref: SDD/Complex Logic; lines: 451-458]`
- `[ref: SDD/Error Handling; lines: 441-450]`
- `[ref: SDD/Internal API Changes; lines: 315-325]`
- `src/services/NoteCreator.ts` (`render`), `src/services/NoteEditor.ts` (`writeFrontmatter` tag merge, `snapshot`, `alignCardTag`), `src/ui/commands.ts` (`activeVocab`, `whenSome`)

**Key Decisions**:
- ADR-1 (one rule), ADR-5 (toggle removes all under the root; edit re-aligns only existing review tags)

**Dependencies**:
- Phase 1 T1.1–T1.3. T2.1 and T2.2 run in parallel; T2.3 after T2.1 (shares the pass/root wiring).

---

## Tasks

Writes review tags on create, keeps them aligned on edit, and adds the toggle command.

- [x] **T2.1 Review tags on create** `[activity: backend-service]` `[parallel: true]`

  1. Prime: `NoteCreator.create`/`render`, how several `tags` SystemKeys merge `[ref: SDD/Primary Flow; lines: 416-440]`
  2. Test: `test/services/NoteCreator.test.ts` — RV-1.1/1.6 vocab from a chapter context gets `fukushuu/vocab/noun` + `fukushuu/chapter/<code>`; grammar, kanji (companion too), personal note with sub; RV-1.2 none when `reviews.enabled` false or the kind switched off; RV-1.3 chapter/book/collection/exercise none; RV-1.5 without SR still written; SR followed → SR's root; template with the exact tag already → not duplicated; RV-2.5 changing settings does not touch existing files (no writes besides the created note)
  3. Implement: compute `reviewRoot` in the pass; append the review `tags` SystemKey in `render` from the kind + context tags
  4. Validate: service tests on the fake vault; existing NoteCreator tests unchanged; typecheck
  5. Success: `[ref: PRD/RV-1.1, RV-1.2, RV-1.3, RV-1.5, RV-1.6, RV-2.5]`

- [x] **T2.2 Review tags follow edits** `[activity: backend-service]` `[parallel: true]`

  1. Prime: NoteEditor tag merge and conflict snapshot `[ref: SDD/Complex Logic; lines: 451-458]`
  2. Test: `test/services/NoteEditor.test.ts` — RV-5.1 vocab with `fukushuu/vocab/noun` changed to verb → `fukushuu/vocab/verb`, chapter review tags follow chapter tags; RV-5.2 a note without review tags gets none; review tags are ignored by the edit-conflict snapshot; a `handsoff` note is still refused
  3. Implement: `alignReviewTags` after `mergeTags` in the frontmatter write; exclude review tags from `snapshot`
  4. Validate: service tests; existing edit tests unchanged
  5. Success: `[ref: PRD/RV-5.1, RV-5.2]`; `[ref: SDD/ADR-5]`

- [x] **T2.3 Toggle review tag command** `[activity: backend-service]`

  1. Prime: command pattern (`checkCallback`, `whenSome`, `activeVocab`), handsoff check, `processFrontMatter` use in NoteEditor `[ref: SDD/Internal API Changes; lines: 315-325]`, `[ref: SDD/Error Handling]`
  2. Test: `test/services/ReviewTagToggle.test.ts` and `test/ui/commands.test.ts` — RV-3.1 add with notice naming the tags; RV-3.2 remove all under the root, `sr-due`/`sr-interval`/`sr-ease`, other tags and body unchanged; RV-3.3 not offered without an active note, for other kinds, before the index is ready; RV-3.4 not offered with reviews off, offered with only the kind off; RV-3.5 invalid YAML → unchanged + notice; handsoff → refused + notice; a note without a kind tag gets chapter tags only, or a notice when nothing can be added
  3. Implement: `src/services/ReviewTagToggle.ts`; command `toggle-review-tag` "Toggle review tag" in `src/ui/commands.ts`; wiring in `src/composition.ts` (main.ts unchanged)
  4. Validate: unit/dom tests; lint (sentence case); typecheck
  5. Success: `[ref: PRD/RV-3.1, RV-3.2, RV-3.3, RV-3.4, RV-3.5]`

- [x] **T2.4 Phase Validation** `[activity: validate]`

  - Run all tests (`npm test`), lint and typecheck. Verify create/edit/command against the SDD runtime view and error handling.
