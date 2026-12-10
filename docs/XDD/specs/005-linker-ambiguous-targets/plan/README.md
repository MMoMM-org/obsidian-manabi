---
title: "Ambiguous automatic links: show every target, rank them, fall back in the own note"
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

Reference convention in this plan: `SDD/AC-n.m` are the numbered EARS criteria in solution.md (Acceptance Criteria, lines 684-731); each maps 1:1 to the PRD criterion of the same feature and position (`PRD/Fn`).

---

## Context Priming

*GATE: Read all files in this section before starting any implementation.*

**Specification**:

- `docs/XDD/specs/005-linker-ambiguous-targets/requirements.md` - Product Requirements (F1–F6, 30 ACs)
- `docs/XDD/specs/005-linker-ambiguous-targets/solution.md` - Solution Design (ADR-1..6, 33 ACs)
- `docs/XDD/specs/001-manabi-core/solution.md` - Linker baseline (ADR-4, Quality Requirements, ADR-15 mockups)
- `docs/XDD/specs/001-manabi-core/mockups/index.html` - Visual contract to extend
- `docs/ai/memory/tools.md` - Perf-test rules and linker baseline

**Key Design Decisions**:

- **ADR-1**: Ranking in the trie — owners carry kind; title > alias > kind order > path; sole-owner kind packed into the `owners` slot (no new node field); `Match.targets`; own-note fallback is a filter in `linkMatches`.
- **ADR-2**: Ambiguous words are not `internal-link`; Manabi opens the primary target and shows the strip. Single-target links stay native.
- **ADR-3**: Strip previews via hover source `manabi-targets` (`defaultMod: false`); numbered targets are native `internal-link`s.
- **ADR-4**: One floating strip per window; 300 ms grace incl. its popover; long-press (500 ms) on touch; right-click menu on desktop.
- **ADR-5**: `linker.kindOrder` + `linker.numberedTargets`, no schema bump; kindOrder rebuilds, numberedTargets only redraws; Linking settings `page`.

**Implementation Context**:

```bash
# Testing
npm test                    # vitest unit tests
npm run test:live           # CDP live tests incl. mockup screenshots (after npm run build)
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
- [x] [Phase 2: Ranked targets, own-note fallback and settings model](phase-2.md)
- [x] [Phase 3: Ambiguous link rendering and interaction](phase-3.md)
- [x] [Phase 4: Linking settings page](phase-4.md)
- [x] [Phase 5: Live integration, devices and docs](phase-5.md)

Dependencies: Phase 1 gates Phases 3 and 4 (UI must match the approved mockup). Phase 2 can start in parallel with Phase 1 (no UI). Phase 3 needs Phase 2. Phase 4 needs T2.3 and Phase 1; it can run in parallel with Phase 3. Phase 5 needs Phases 3 and 4.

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

| SDD AC | Task |
|---|---|
| AC-1.1, 1.2, 1.3, 1.5 | T2.1 |
| AC-1.4 | T2.4 |
| AC-2.1, 2.8 | T3.1 |
| AC-2.2–2.7, 2.9, 7.1–7.3 | T3.2 |
| AC-2.10 | T3.4, T3.5, T5.1 |
| AC-3.1–3.4 | T2.2 |
| AC-4.1–4.2, 4.4 | T4.1 |
| AC-4.3 | T2.3 |
| AC-5.1–5.4 | T3.3 |
| AC-6.1, 6.2 | T3.1 |
| AC-6.3 | T2.4 |
