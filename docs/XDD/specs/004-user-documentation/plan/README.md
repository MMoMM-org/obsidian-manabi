---
title: "User documentation with screenshots from the demo vault"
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

---

## Context Priming

*GATE: Read all files in this section before starting any implementation.*

**Specification**:

- `docs/XDD/specs/004-user-documentation/requirements.md` - Product Requirements (UD-1.1 … UD-8.1)
- `docs/XDD/specs/004-user-documentation/solution.md` - Solution Design (ADR-1 … ADR-9)
- `docs/live-testing.md` - the live harness (launch, isolation, mockup screenshots, Harness API)

**Key Design Decisions**:

- **ADR-1**: Standalone vite-node script `scripts/docs-screenshots.ts`, runner in `test/live/docShots.ts`, registry `DOC_SHOTS` in `test/live/docScenes.ts`
- **ADR-2**: One viewport 1200 × 800 at scale 1; README shots are the whole viewport, the others a clip
- **ADR-4**: Docs checks in `npm test` (`test/docs/user-docs.test.ts`)
- **ADR-5/6/7**: CDP clip measured in the captured window; vault copy `<tmp>/<random>/Manabi demo` with the demo's file times; clean state before every shot
- **ADR-8/9**: README images absolute on `main`; a failed shot keeps the old image, diagnosis under `test/live/output/docs-shots/failed/`

**Implementation Context**:

```bash
npm test                     # unit tests incl. test/live-unit and the docs checks
npm run lint                 # eslint (src/) + stylelint
npx tsc --noEmit -p tsconfig.test.json   # typecheck incl. test/ and scripts/
npm run build                # plugin build (also what the screenshot command installs)
# On the Mac only (the maintainer, CON-1):
npm run build && OBSIDIAN_EXPECT_VERSION=1.15.0 npm run docs:screenshots [-- --only a,b]
```

Obsidian does not run in the container. Tasks that need a run end with a request to the maintainer; Claude reads
`docs/images/*.png` and `test/live/output/docs-shots/` afterwards.

---

## Implementation Phases

Each phase is defined in a separate file. Tasks follow red-green-refactor: **Prime** (understand context), **Test** (red), **Implement** (green), **Validate** (refactor + verify).

> **Tracking Principle**: Track logical units that produce verifiable outcomes. The TDD cycle is the method, not separate tracked items.

- [x] [Phase 1: Screenshot command](phase-1.md)
- [ ] [Phase 2: Docs pages and docs check](phase-2.md)
- [ ] [Phase 3: Demo examples, second run and final validation](phase-3.md)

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

### PRD coverage

| PRD | Task |
|---|---|
| UD-1.1, UD-1.3, UD-1.4 | T2.2 |
| UD-1.2 | T2.1 (check), T2.2 |
| UD-2.1 | T2.6 |
| UD-2.2 | T2.3 |
| UD-2.3, UD-3.3, UD-3.5, UD-3.6 | T2.4 |
| UD-2.4 | T2.5 |
| UD-2.5 | T2.5 |
| UD-2.6, UD-2.7 | T2.1 (check), T2.2–T2.6 |
| UD-3.1, UD-3.2 | T2.1 (check), enabled in T2.6 |
| UD-3.4 | T2.3, T2.4 |
| UD-4.1, UD-4.3 | T1.1, T1.4 |
| UD-4.2 | T1.2, T1.3 |
| UD-4.4 | T1.2 (clean state), T3.2 (second run) |
| UD-4.5, UD-4.6, UD-4.7, UD-8.1 | T2.1 (check), enabled in T2.6 |
| UD-5.1–UD-5.4 | T1.3 |
| UD-5.5 | T1.1, T1.3 |
| UD-5.6 | T1.3 |
| UD-6.1 | T2.2 |
| UD-7.1, UD-7.2, UD-7.3 | T2.6 |
