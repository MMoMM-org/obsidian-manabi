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
- `[ref: SDD/User Interface & UX; lines: 604-634]` (settings wireframe, disabled states, mockup states)
- `[ref: SDD/Implementation Examples; lines: 437-497]` (traced walkthrough rows = linker states; CSS layering)
- `[ref: PRD/Detailed Feature Specifications; lines: 205-233]` (rules and edge cases)
- Code: `docs/XDD/specs/001-manabi-core/mockups/index.html` (`SCREENS` registry, `linker(s)` and `settings(s)` render functions, `a.al` / `a.al.amb` styles), `test/live/screenScenarios.ts`, `test/live-unit/mockups.test.ts`, `test/live/mockups.ts`

**Key Decisions**:
- Extend the 001 mockup, no separate 006 mockup (as in spec 005).
- Mockups are approved before UI implementation (user rule; spec 001 ADR-15).
- Default colours in the mockup use the ADR-3 formula (theme colour mixed 60 % with the text colour), in light and dark.

**Dependencies**:
- None. Phase 2 may run in parallel.

---

## Tasks

Delivers clickable mockup states for every new visible behaviour, approved by the user, so Phases 3 and 4 have a visual contract.

- [ ] **T1.1 Linker and settings mockup states** `[activity: frontend-ui]`

  1. Prime: the `linker` and `settings` screens and their render functions; how states map to screenshot scenarios or `UNREACHABLE` `[ref: SDD/User Interface & UX; lines: 604-634]`
  2. Test: `test/live-unit/mockups.test.ts` fails first for each new state until it has a scenario in `test/live/screenScenarios.ts` or an `UNREACHABLE` entry with a reason
  3. Implement: new `linker` states — `word-types` (a sentence with a verb, noun, adjective, adverb, an "other" word and a kanji-only link; dotted underlines in the word colours), `word-types-ambiguous` (one ambiguous word whose vocab targets agree → coloured, double underline; one that disagrees → link colour), `word-types-strip` (strip entries "1 さん · vocab · noun", "2 山 · kanji"), `word-types-hover` (hover variant), `word-types-plain` (note with `manabi-plain`: links in link colour), `word-types-off` (main toggle off); new `settings` states `linking-page-word-types` (section below "Numbered targets": main toggle, description, legend in colours, per type toggle + colour + reset, cssclasses tip), `linking-page-word-types-off` (main toggle off: per-type rows disabled) and the existing linking-off state showing the section disabled; AC refs on every state
  4. Validate: open the mockup locally, click through every state in light and dark; `npm test` (live-unit) green
  5. Success: every visible behaviour of F1–F3, F5 (strip text) and F6 has a mockup state `[ref: PRD/F1–F3, F6]`; registry test green `[ref: SDD/Implementation Gotchas; lines: 728-738]`

- [ ] **T1.2 Mockup review and approval** `[activity: validate]`

  1. Prime: T1.1 output
  2. Test: n/a (review gate)
  3. Implement: publish the mockup as the private claude.ai artifact used for 001 (update), walk the user through the states, apply requested changes; log approval in the spec README Decisions Log
  4. Validate: user approval recorded with date
  5. Success: approved mockup is the contract for T3.4, T3.5 and T4.2 `[ref: SDD/Constraints CON-2]`
