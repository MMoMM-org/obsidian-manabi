---
title: "Phase 4: Demo vault, docs and final validation"
status: in_progress
version: "1.0"
phase: 4
---

# Phase 4: Demo vault, docs and final validation

## Phase Context

**GATE**: Read all referenced files before starting this phase.

**Specification References**:
- `[ref: SDD/Components; lines: 220-246]` (demo convert / config / build)
- `[ref: SDD/Implementation Gotchas; lines: 579-585]` (rebase after PR #17)
- `scripts/demo-vault/convert.ts` (`render`, `cardTag`), `scripts/demo-vault/config.ts` (`adaptSpacedRepetition`, `DemoFacts`), `scripts/demo-vault/build.ts`, `scripts/README.md`

**Key Decisions**:
- ADR-1 (the demo calls the same rule)

**Dependencies**:
- Phases 1–3. Rebase on `main` after PR #17 (Notebook Navigator) is merged: both touch `scripts/demo-vault/config.ts`.

---

## Tasks

Makes note review work in the demo vault and closes the feature with docs and end-to-end checks.

- [x] **T4.1 Demo vault review tags** `[activity: backend-service]`

  1. Prime: demo convert render and SR adaptation `[ref: SDD/Components]`
  2. Test: `test/scripts/demo-vault/convert.test.ts`, `config.test.ts`, golden `build.test.ts` — RV-4.1 vocab/kanji/grammar/note demo notes carry kind and chapter review tags, others none; RV-4.2 `tagsToReview` = `["#fukushuu"]` from `DemoFacts.reviewTag`; deterministic rebuild; `migration.test.ts` export list unchanged
  3. Implement: `convert.ts` appends `reviewTags(…)` with `demoSettings()`; `DemoFacts.reviewTag`; `adaptSpacedRepetition` sets `tagsToReview`; `build.ts` passes it; regenerate `test/fixtures/demo/expected`; `npm run demo:build` → `manabi-demo/`
  4. Validate: `npm test`; review the `manabi-demo/` diff (only tags and SR data.json)
  5. Success: `[ref: PRD/RV-4.1, RV-4.2]`

- [x] **T4.2 User documentation** `[activity: documentation]` `[parallel: true]`

  1. Prime: README feature list, `scripts/README.md` SR adaptation, `docs/ai/memory/domain.md`
  2. Test: doc tests pass (`test/docs/*`)
  3. Implement: README (note review with Spaced Repetition, the command, chapter decks: add `#fukushuu/chapter/<code>` to SR's "Tags to review"); `scripts/README.md` adaptation line; domain memory entry (review tag rule); reference #16
  4. Validate: `npm test`
  5. Success: a learner can set up a chapter deck from the README alone `[ref: PRD/Secondary User Journeys]`

- [ ] **T4.3 Final integration and validation** `[activity: validate]`

  - Full run: `npm run build && npm test && npm run lint && npm run typecheck`, `npm run demo:build` clean diff on rebuild.
  - Host (user's machine, real Obsidian with Spaced Repetition 1.15.4): `npm run demo:open`; create a vocab note from a chapter; after "Review a note" or a status bar click it appears as "New" in `#fukushuu`; with `#fukushuu/chapter/<code>` added to SR's "Tags to review" only that chapter's notes form the second deck; "Toggle review tag" removes and re-adds without touching `sr-*`.
  - `npm run test:live` on the host for the settings search term.
  - Every RV criterion has a passing test named `RV-N.k` (grep) — spec 001 traceability still strict and green.
