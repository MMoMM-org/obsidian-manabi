---
title: "Phase 3: Demo examples, second run and final validation"
status: in_progress
version: "1.0"
phase: 3
---

# Phase 3: Demo examples, second run and final validation

## Phase Context

**GATE**: Read all referenced files before starting this phase.

**Specification References**:
- `[ref: SDD/Known Technical Issues; lines: 760-768]` (demo gaps, handoff of 2026-11-28)
- `[ref: SDD/Acceptance Criteria; lines: 717-757]`
- `[ref: SDD/Quality Requirements; lines: 705-716]`
- `_outbox/manabi-privat/2026-11-28-demo-showcase-notes.md` (the requested notes)
- `scripts/README.md` (demo build), spec 003 (`npm run demo:build`)

**Key Decisions**:
- Gaps in the demo are filled with real notes in the private vault (spec README, 2026-11-28); notes reach `manabi-demo/` only via `npm run demo:build`

**Dependencies**:
- Phase 2; the manabi-privat session has pushed the requested notes (the maintainer confirms). T3.1 before T3.2.

---

## Tasks

Completes the pictures with the new demo notes and checks the whole set on a second run.

- [x] **T3.1 Rebuild the demo with the example notes; take the missing shots** `[activity: validate]`

  - Run `npm run demo:build` (default source); review the `manabi-demo/` diff (the new kanji, exercise, adjective, kanji-titled vocab, grammar pattern and JLPT, chapter tags, the fixed romaji of `いらっしゃる`); build twice, no diff; commit. Adjust scenes to the new paths; ask the maintainer for `--only` the shots that failed for missing content (and those whose content changed). Review them as in T1.4, commit, empty T2.6's exception set, update the pages that waited for them (`note-kinds.md` and others).
  - Success: every `DOC_SHOTS` entry has its PNG and every image check is on `[ref: PRD/UD-2.3, UD-4.6]`

- [ ] **T3.2 Second full run and final validation** `[activity: validate]`

  - Ask the maintainer for a full run. Compare with the committed PNGs: only time labels may differ (UD-4.4); a difference beyond that is a scene defect to fix. Do not commit pictures that changed only in time labels. Run `npm test`, lint, typecheck, `npm run build`. Check `manabi-demo/` is unchanged by the runs (UD-4.1) and no Obsidian or temp vault remains (UD-5.5). Final review of every page against the PRD (UD-1.1 … UD-8.1) and the code; record in the spec README that the README images are checked in Obsidian's plugin browser after the merge to `main` (UD-1.2, CON-4).
  - Success: all PRD criteria met; suite green `[ref: PRD/UD-4.1, UD-4.4, UD-5.5]` `[ref: SDD/Acceptance Criteria]`
