---
title: "Phase 1: Mockup states and approval"
status: in_progress
version: "1.0"
phase: 1
---

# Phase 1: Mockup states and approval

## Phase Context

**GATE**: Read all referenced files before starting this phase.

**Specification References**:
- `[ref: SDD/User Interface & UX; lines: 598-635]` (wireframe, strip states, page layout)
- `[ref: SDD/Runtime View; lines: 515-552]` (flows to show)
- `[ref: PRD/Detailed Feature Specifications; lines: 183-]` (business rules, edge cases)
- Code: `docs/XDD/specs/001-manabi-core/mockups/index.html` (`SCREENS` registry :796-827, `linker(s)` :705-718, `settings(s)` :720-, `a.al` style :238), `test/live/screenScenarios.ts`, `test/live-unit/mockups.test.ts`, `test/live/mockups.ts`

**Key Decisions**:
- Extend the 001 mockup, no separate 005 mockup (decision 2026-12-03).
- Mockups are approved before UI implementation (user rule; spec 001 ADR-15).

**Dependencies**:
- None. Phase 2 may run in parallel.

---

## Tasks

Delivers clickable mockup states for every new visible behaviour, approved by the user, so Phases 3 and 4 have a visual contract.

- [x] **T1.1 Linker and settings mockup states** `[activity: frontend-ui]`

  1. Prime: the `linker` and `settings` screens and their render functions; how states map to screenshot scenarios or `UNREACHABLE` `[ref: SDD/User Interface & UX; lines: 598-635]`
  2. Test: `test/live-unit/mockups.test.ts` fails first for each new state until it has a scenario in `test/live/screenScenarios.ts` or an `UNREACHABLE` entry with a reason
  3. Implement: new `linker` states — `ambiguous` (double underline next to a dotted single-target link), `strip` (strip above the word, entries "1 さん · vocab", "2 山 · kanji"), `strip-preview` (preview of entry 2 beside the strip), `strip-below` (word at the top edge), `menu` (right-click menu), `numbered` (`さん[1|2]`), `own-note` (in `さん.md`, さん links to 山 without marker); new `settings` state `linking-page` (main page entry with display value; page with toggle, warning, excluded folders, target order list with drag handles, numbered targets toggle) and `linking-page-off` (dependent options disabled); AC refs on every state; mark `strip`/`strip-preview`/`menu` states that need pointer simulation as scenarios or `UNREACHABLE` with reason
  4. Validate: open the mockup locally, click through every state; `npm test` (live-unit) green
  5. Success: every visible behaviour of F2–F6 has a mockup state `[ref: PRD/F2–F6]`; registry test green `[ref: SDD/Implementation Gotchas; lines: 746-757]`

- [ ] **T1.2 Mockup review and approval** `[activity: validate]`

  1. Prime: T1.1 output
  2. Test: n/a (review gate)
  3. Implement: publish the mockup as the private claude.ai artifact used for 001 (update), walk the user through the states, apply requested changes; log approval in the spec README Decisions Log
  4. Validate: user approval recorded with date
  5. Success: approved mockup is the contract for Phases 3 and 4 `[ref: SDD/Constraints CON-6]`
