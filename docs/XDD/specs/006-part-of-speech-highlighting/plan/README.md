---
title: "Word type colours: colour automatically linked words by the vocab note's word type"
status: approved
version: "1.0"
---

# Implementation Plan

## Validation Checklist

### CRITICAL GATES (Must Pass)

- [x] All `[NEEDS CLARIFICATION: ...]` markers have been addressed
- [x] All specification file paths are correct and exist
- [x] Each phase follows TDD: Prime → Test → Implement → Validate
- [x] Every task has verifiable success criteria
- [x] A developer could follow this plan independently

### QUALITY CHECKS (Should Pass)

- [x] Context priming section is complete
- [x] All implementation phases are defined with linked phase files
- [x] Dependencies between phases are clear (no circular dependencies)
- [x] Parallel work is properly tagged with `[parallel: true]`
- [x] Activity hints provided for specialist selection `[activity: type]`
- [x] Every phase references relevant SDD sections
- [x] Every test references PRD acceptance criteria
- [x] Integration & E2E tests defined in final phase
- [x] Project commands match actual project setup

---

## Output Schema

### PLAN Status Report

| Field | Type | Required | Description |
|-------|------|----------|-------------|
| specId | string | Yes | Spec identifier (NNN-name format) |
| title | string | Yes | Feature title |
| status | enum: `DRAFT`, `IN_REVIEW`, `COMPLETE` | Yes | Document readiness |
| phases | PhaseStatus[] | Yes | Status of each implementation phase |
| totalTasks | number | Yes | Total tasks across all phases |
| parallelTasks | number | Yes | Tasks marked `[parallel: true]` |
| specReferences | number | Yes | Count of `[ref: ...]` specification links |
| clarificationsRemaining | number | Yes | Count of `[NEEDS CLARIFICATION]` markers |

### PhaseStatus

| Field | Type | Required | Description |
|-------|------|----------|-------------|
| phase | number | Yes | Phase number |
| name | string | Yes | Phase name |
| status | enum: `COMPLETE`, `NEEDS_CLARIFICATION`, `IN_PROGRESS` | Yes | Current state |
| tasks | number | Yes | Task count in this phase |
| file | string | Yes | Path to phase file (phase-N.md) |
| detail | string | No | What needs clarification or what's in progress |

---

## Specification Compliance Guidelines

### How to Ensure Specification Adherence

1. **Before Each Phase**: Complete the Pre-Implementation Specification Gate
2. **During Implementation**: Reference specific SDD sections in each task
3. **After Each Task**: Run Specification Compliance checks
4. **Phase Completion**: Verify all specification requirements are met

### Deviation Protocol

When implementation requires changes from the specification:
1. Document the deviation with clear rationale
2. Obtain approval before proceeding
3. Update SDD when the deviation improves the design
4. Record all deviations in this plan for traceability

## Metadata Reference

- `[parallel: true]` - Tasks that can run concurrently
- `[component: component-name]` - For multi-component features
- `[ref: document/section; lines: 1, 2-3]` - Links to specifications, patterns, or interfaces and (if applicable) line(s)
- `[activity: type]` - Activity hint for specialist agent selection
- `[model: routine|hard|frontier]` - Overrides the spec's model tier for this task

### Success Criteria

**Validate** = Process verification ("did we follow TDD?")
**Success** = Outcome verification ("does it work correctly?")

```markdown
# Single-line format
- Success: [Criterion] `[ref: PRD/AC-X.Y]`

# Multi-line format
- Success:
  - [ ] [Criterion 1] `[ref: PRD/AC-X.Y]`
  - [ ] [Criterion 2] `[ref: SDD/Section]`
```

Reference convention in this plan: `SDD/SDD-n` are the numbered EARS criteria in solution.md (Acceptance Criteria, lines 696-729); each names the PRD criteria it covers (`PRD/AC-x.y`).

---

## Context Priming

*GATE: Read all files in this section before starting any implementation.*

**Specification**:

- `docs/XDD/specs/006-part-of-speech-highlighting/requirements.md` - Product Requirements (F1–F6, 29 ACs)
- `docs/XDD/specs/006-part-of-speech-highlighting/solution.md` - Solution Design (ADR-1..6, SDD-1..19)
- `docs/XDD/specs/005-linker-ambiguous-targets/solution.md` - Link DOM, strip, menu, display refresh this spec extends
- `docs/XDD/specs/001-manabi-core/mockups/index.html` - Visual contract to extend (screens `linker`, `settings`)
- `docs/live-testing.md`, `docs/ai/memory/tools.md` - Live tests, perf-test rules

**Key Design Decisions**:

- **ADR-1**: Word type resolved at render time via `LinkerConfig.wordTypeOf(path)`; trie, `Match` and `LinkTarget` unchanged.
- **ADR-2**: Colour per link: `data-mnb-word-type` + `--mnb-word-type-color` (custom colour, `setCssProps`); settings in `LinkerDisplay` through `refreshDisplay`; no body-level state.
- **ADR-3**: Default colour = theme variable mixed 50 % with `--text-normal`, fallback `--link-color`.
- **ADR-4**: `patchGeneration` publishes only when a vocab note's strict word type changes.
- **ADR-5**: Strict word type: exactly one `<root>/vocab/<type>` tag, else untyped.
- **ADR-6**: `aria-description` carries the agreed word type (aria-label as in spec 005); no `title`; live check for an Obsidian tooltip.

**Implementation Context**:

```bash
# Testing
npm test                    # vitest unit tests
npm run test:live           # live tests incl. mockup screenshots (after npm run build)
npm run test:perf           # warn-only perf budgets — ONLY on the user's go, never a gate

# Quality
npm run lint                # eslint src/ + stylelint styles.css
npm run build               # tsc --noEmit + esbuild production (type check)

# Optional PR-readiness gate
npm run test:mutation:core
```

---

## Implementation Phases

Each phase is defined in a separate file. Tasks follow red-green-refactor: **Prime** (understand context), **Test** (red), **Implement** (green), **Validate** (refactor + verify).

> **Tracking Principle**: Track logical units that produce verifiable outcomes. The TDD cycle is the method, not separate tracked items.

- [x] [Phase 1: Mockup states and approval](phase-1.md)
- [x] [Phase 2: Word type rules and settings model](phase-2.md)
- [x] [Phase 3: Linker, link rendering, strip and styles](phase-3.md)
- [x] [Phase 4: Settings section, command and redraw wiring](phase-4.md)
- [x] [Phase 5: Live integration and docs](phase-5.md)

Dependencies: Phase 1 gates the visible parts of Phases 3 and 4 (T3.4, T3.5, T4.2 must match the approved mockup). Phase 2 can start in parallel with Phase 1 (no UI). Phase 3 needs Phase 2. Phase 4 needs T2.2 and Phase 1; it can run in parallel with Phase 3 except T4.1, which needs T3.1. Phase 5 needs Phases 3 and 4.

---

## Plan Verification

| Criterion | Status |
|-----------|--------|
| A developer can follow this plan without additional clarification | ✅ |
| Every task produces a verifiable deliverable | ✅ |
| All PRD acceptance criteria map to specific tasks | ✅ |
| All SDD components have implementation tasks | ✅ |
| Dependencies are explicit with no circular references | ✅ |
| Parallel opportunities are marked with `[parallel: true]` | ✅ |
| Each task has specification references `[ref: ...]` | ✅ |
| Project commands in Context Priming are accurate | ✅ |
| All phase files exist and are linked from this manifest as `[Phase N: Title](phase-N.md)` | ✅ |

### AC → task map

| SDD AC | PRD ACs | Task |
|---|---|---|
| SDD-1 | AC-1.1, 1.4 | T3.2, T3.3 (unit), T5.1 (live) |
| SDD-2 | AC-1.2, 1.3 | T2.1, T3.2 |
| SDD-3 | AC-1.5 | T3.5, T5.2 |
| SDD-4 | AC-1.6 | T3.5, T5.2 |
| SDD-5 | AC-1.7, 1.8 | T3.3, T5.1 |
| SDD-6 | AC-2.1, 2.2, 2.3 | T2.1, T3.2 |
| SDD-7 | AC-2.4 | T3.4 |
| SDD-8 | AC-3.1 | T2.2 |
| SDD-9 | AC-3.2 | T3.5, T5.2 (contrast) |
| SDD-10 | AC-3.3, 3.5 | T4.2 |
| SDD-11 | AC-3.4, 3.6, 3.7 | T3.1, T4.1, T4.2 |
| SDD-12 | AC-3.8 | T4.2 |
| SDD-13 | AC-4.1, 4.2, 4.3 | T3.1, T3.3, T5.1 |
| SDD-14 | AC-5.1, 5.2 | T3.2 |
| SDD-15 | AC-5.3 | T3.2, T5.1 (tooltip check) |
| SDD-16 | AC-6.1 | T4.1 |
| SDD-17 | AC-6.2, 6.3 | T3.5, T5.1 (cssclasses in both views) |
| SDD-18 | edge case | T2.1 |
| SDD-19 | edge case | T2.2 |
