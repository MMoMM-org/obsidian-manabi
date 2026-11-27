---
title: "Demo vault build from the migrated vault"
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

- `docs/XDD/specs/003-demo-build-migrated-vault/requirements.md` - Product Requirements (DB-1.1 … DB-8.1)
- `docs/XDD/specs/003-demo-build-migrated-vault/solution.md` - Solution Design (ADR-1 … ADR-7)
- `scripts/README.md` ("build-demo-vault"), `../manabi-privat/obsidian-manabi/2026-11-26-migration-done.md`

**Key Design Decisions**:

- **ADR-1**: `copy.ts` `copyNote` replaces the conversion; `legacy.ts` / `convert.ts` go; `cleanup.ts` keeps only format-agnostic body rules plus SR comment removal.
- **ADR-2**: Frontmatter parsed and re-serialised through `yamlPort`, keys in source order.
- **ADR-3**: Strict check from the plugin's definitions (`classify`, `AUTO_KEYS`, `placeholdersFor`, `copyBookProperties`; tags under tag root / review root, flashcard tag, `linker-include`) against `demoSettings()`.
- **ADR-4**: Removals (`banner*`, `sr-*`, `manabi/demo`, stale book/chapter/collection tags) before the check; all findings collected, one throw.
- **ADR-5**: `vaultProblems` gets the selected paths (selection guard) and scans every note with `textFindings` (`scan.ts`); `FORBIDDEN_TEXT` has `manabi/demo` and `kinko/`.
- **ADR-6**: Iconic and Supercharged Links removed; `NEVER_SHIP` list replaces `FORBIDDEN_ID`.
- **ADR-7**: Fixture rewritten in Manabi format with removal decoys; refusals as in-memory unit tests.

**Implementation Context**:

```bash
# Testing
npm test                    # vitest (traceability strict for spec 001)

# Quality
npm run lint                # eslint src/ + stylelint
npm run typecheck           # tsc (src + tests)

# Full validation
npm run build && npm test && npm run lint && npm run typecheck

# Demo vault
npm run vendor              # once (network): pinned Notebook Navigator
npm run demo:build          # ../manabi-privat/vault → manabi-demo/
npm run demo:build -- --vault test/fixtures/demo/vault --out test/fixtures/demo/expected --vendor test/fixtures/demo/vendor
```

Test titles name `DB-N.k`, never `AC-N.k` (CON-5). Never read `../manabi-privat/vault/.obsidian/plugins/translate/` (CON-2).

---

## Implementation Phases

Each phase is defined in a separate file. Tasks follow red-green-refactor: **Prime** (understand context), **Test** (red), **Implement** (green), **Validate** (refactor + verify).

> **Tracking Principle**: Track logical units that produce verifiable outcomes. The TDD cycle is the method, not separate tracked items.

- [x] [Phase 1: Copy step and content scan](phase-1.md)
- [ ] [Phase 2: The build copies, guards check the selection](phase-2.md)
- [ ] [Phase 3: Plugins, docs and the real rebuild](phase-3.md)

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

### AC → task map

| DB | Task |
|---|---|
| 5.1 (rules) | T1.1 |
| 3.6 (body) | T1.2 |
| 1.4, 2.1, 3.1, 3.5, 3.6 (properties), 4.1, 4.2, 4.3 | T1.3 |
| 1.1, 1.2, 1.3, 2.2, 3.2, 3.3, 3.4, 3.7, 7.3, 8.1 | T2.1 |
| 7.1 (code) | T2.2 |
| 1.5, 5.1 (enforcement) | T2.3 |
| 6.1, 6.2 | T3.1 |
| 6.3, 7.1 (docs) | T3.2 |
| 5.2, 7.2 | T3.3 |
