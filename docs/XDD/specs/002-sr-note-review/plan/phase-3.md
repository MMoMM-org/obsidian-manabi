---
title: "Phase 3: Reviews settings group"
status: completed
version: "1.0"
phase: 3
---

# Phase 3: Reviews settings group

## Phase Context

**GATE**: Read all referenced files before starting this phase. **The mockup state `settings:reviews` (T1.4) must be approved by the user.**

**Specification References**:
- `[ref: SDD/User Interface & UX; lines: 488-506]`
- `src/ui/settings/definitions/flashcards.ts`, `src/ui/settings/SettingsTab.ts` (`RESTRUCTURING_KEYS`, `getControlValue`), `src/ui/settings/context.ts` (`helpItem`, `bannerItem`)
- `docs/configuration.md`, `test/docs/configuration.test.ts`

**Key Decisions**:
- ADR-2 (settings shape), ADR-3 (one follow switch: Flashcards description changes), ADR-4 (collision reason shown)

**Dependencies**:
- Phase 1 (T1.2, T1.3, approved T1.4). Independent of Phase 2.

---

## Tasks

Lets the learner switch reviews and kinds, see the root in use, and set Manabi's own review tag.

- [x] **T3.1 Reviews group in the settings tab** `[activity: frontend-ui]`

  1. Prime: approved mockup; flashcards group code and tests (`test/ui/settings/SettingsTab.linking.test.ts`)
  2. Test: `test/ui/settings/SettingsTab.reviews.test.ts` — controls `reviews.enabled`, `reviews.kinds.{vocab,kanji,grammar,note}`, `reviews.tag` declared; kind toggles disabled while reviews off; RV-2.2 with SR followed: tag field disabled, help line names SR's root "(from Spaced Repetition)"; RV-2.3 follow off / SR missing / no SR entry: Manabi's root "(Manabi's settings)"; collision reason shown; RV-2.4 invalid tag rejected with the message, value kept; Flashcards' "Follow Spaced Repetition" description mentions the review tag; read-only mode disables the group
  3. Implement: `src/ui/settings/definitions/reviews.ts`; group after Flashcards; `reviews.enabled` in `RESTRUCTURING_KEYS`; Flashcards description text
  4. Validate: dom tests; lint (sentence case); typecheck; matches the mockup
  5. Success: `[ref: PRD/RV-2.2, RV-2.3, RV-2.4]`; mockup match `[ref: SDD/CON-6]`

- [x] **T3.2 Configuration docs and settings search** `[activity: documentation]` `[parallel: true]`

  1. Prime: `docs/configuration.md` Flashcards table; `test/live/settingsSearch.test.ts`
  2. Test: `test/docs/configuration.test.ts` passes with the new keys; live search term "note review" added to `settingsSearch.test.ts` (runs on the host)
  3. Implement: "## Reviews" table (name | key | default | description) incl. the four kind leaves; Follow Spaced Repetition row updated
  4. Validate: `npm test`
  5. Success: every new key documented; `[ref: PRD/RV-2.6]`

- [x] **T3.3 Phase Validation** `[activity: validate]`

  - Run all tests, lint, typecheck. Compare the tab with the approved mockup (screenshot run on the host optional: `MANABI_LIVE_SCREENSHOTS=1`, state `settings:reviews`).
