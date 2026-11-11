---
title: "Manabi core — Japanese study notes plugin v1"
status: draft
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

---

## Context Priming

*GATE: Read all files in this section before starting any implementation.*

**Specification**:

- `docs/XDD/specs/001-manabi-core/requirements.md` - Product Requirements (22 features, 113 ACs; AC-N.k = Feature N, bullet k)
- `docs/XDD/specs/001-manabi-core/solution.md` - Solution Design (15 ADRs, schema, interfaces, EARS criteria)
- `docs/XDD/specs/001-manabi-core/research.md` - Source-vault inventory, platform and integration findings
- `docs/XDD/specs/001-manabi-core/README.md` - Decisions Log (binding)
- `src/CLAUDE.md`, `test/CLAUDE.md` - TDD and mock conventions

**Key Design Decisions**:

- **ADR-1**: Declarative NoteKind/FormSpec definitions interpreted by generic services over a pure-TS core (`src/core` never imports `obsidian`).
- **ADR-3**: Plugin-owned VaultIndex is the single read model; notes are identified by kind tags under the tag root; matching keys = NFC + Latin lowercase.
- **ADR-5/6**: Frontmatter only via parseYaml → leaf substitution → stringifyYaml; multi-file creation via plan → preflight → ordered write (companions first) → trash rollback.
- **ADR-11**: Tags under configurable root (default `manabi`), snake_case properties; file name = title as typed.
- **ADR-15**: Clickable mockups (`mockups/index.html`) are the visual contract; Phase 5 starts only after user approval; Phase 7 compares live screenshots with them.
- **ADR-14**: Behavioural fake vault for service/UI tests, never mock core/kinds/index; CDP live harness; traceability test per AC.

**Implementation Context**:

```bash
# Testing
npm test                    # vitest: unit (node) + mock integration (jsdom)
npm run test:mutation       # Stryker (Node 22+)
npm run test:mutation:core  # Stryker on src/core/** only, break 85
npm run test:mutation:modules # Stryker on the 90 % modules (romaji, codes, aliases, flashcard, template/engine), break 90
npm run test:perf           # performance indicators (--mode perf); test:perf:strict fails on a miss
npm run test:coverage       # with per-glob thresholds
npm run test:live           # live Obsidian via CDP (Phase 7)

# Quality
npm run lint                # eslint obsidianmd + stylelint
npm run typecheck           # tsc for src and tests

# Full validation
npm run build               # tsc + esbuild production (build/)
```

---

## Implementation Phases

Each phase is defined in a separate file. Tasks follow red-green-refactor: **Prime** (understand context), **Test** (red), **Implement** (green), **Validate** (refactor + verify).

> **Tracking Principle**: Track logical units that produce verifiable outcomes. The TDD cycle is the method, not separate tracked items.

Dependencies: 1 → 2 → 3 → 4 → 5 → 6 → 7. Phases 5 and 6 run sequentially (5, then 6) by decision 2026-11-11.

- [x] [Phase 1: Foundation and tooling](phase-1.md)
- [x] [Phase 2: Pure core](phase-2.md)
- [x] [Phase 3: Note kinds](phase-3.md)
- [x] [Phase 4: Services and adapters](phase-4.md)
- [x] [Phase 5: User interface](phase-5.md)
- [x] [Phase 6: Automatic linker](phase-6.md)
- [ ] [Phase 7: Integration and release validation](phase-7.md)

---

## Plan Verification

Before this plan is ready for implementation, verify:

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
