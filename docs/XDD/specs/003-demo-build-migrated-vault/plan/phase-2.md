---
title: "Phase 2: The build copies, guards check the selection"
status: completed
version: "1.0"
phase: 2
---

# Phase 2: The build copies, guards check the selection

## Phase Context

**GATE**: Read all referenced files before starting this phase.

**Specification References**:
- `[ref: SDD/Primary Flow; lines: 352-380]`
- `[ref: SDD/Error Handling; lines: 381-390]`
- `[ref: SDD/Directory Map; lines: 208-231]`
- `[ref: SDD/Architecture Decisions; lines: 424-487]` (ADR-1, ADR-4, ADR-5, ADR-7)
- `scripts/demo-vault/build.ts` (`buildDemoVault`, `unlinkMissing`, `BuildResult`), `scripts/build-demo-vault.ts`, `scripts/demo-vault/guards.ts`, `scripts/demo-vault/report.ts`, `test/scripts/demo-vault/build.test.ts`, `test/fixtures/demo/`

**Key Decisions**:
- ADR-1 (one build path), ADR-4 (one throw with all findings), ADR-5 (selection guard, note scan), ADR-7 (fixture)

**Dependencies**:
- Phase 1 (T1.1–T1.3). T2.1 → T2.2 → T2.3, sequential (all touch `build.ts`).

---

## Tasks

Switches the build from conversion to copy, removes the old code, and makes the guards check the selection and the note content.

- [x] **T2.1 `buildDemoVault` copies `manabi/demo` notes; fixture in Manabi format** `[activity: backend-service]`

  1. Prime: primary flow and error handling `[ref: SDD/Primary Flow; lines: 352-380]`, `[ref: SDD/Error Handling; lines: 381-390]`; the golden test and how the expected tree is regenerated (`scripts/README.md`)
  2. Test: `test/scripts/demo-vault/build.test.ts`:
     - rewrite `test/fixtures/demo/vault` in Manabi format with `manabi/demo` (one note per kind the demo has, a collection, a book with a cover banner, a chapter, a personal note) plus decoys: a note without the tag, a `kinko/demo` note, a tagged support note, a PDF link, a cover image, a stale collection tag, an SR comment, a dangling link, a link to a repo documentation note; keep the `.obsidian` decoys (translate, hidden.md, unused image)
     - DB-1.1 selected notes written at their paths; DB-1.2 untagged and `kinko/demo` notes not written, links to them become text; DB-1.3 tagged support note excluded and counted
     - DB-3.2 / 3.3 / 3.4 golden: dangling and unselected links → text, embeds removed, PDF link removed, cover not copied, used image copied
     - DB-2.2 `result.kinds` per Manabi kind (via the copied note's kind); DB-3.7 the report counts each removal kind
     - DB-4.x / ADR-4 a source vault with two refused notes throws one error naming both and writes nothing
     - DB-8.1 two builds, also with reversed note and image order, give byte-identical `files`, `copies` and `assets`
     - regenerate `test/fixtures/demo/expected`; the golden test compares every byte
  3. Implement: `buildDemoVault` selects by `manabi/demo` (frontmatter tags), builds the `DemoIndex` (selected + documentation note names), calls `copyNote`, collects findings, throws once; `BuildResult.kinds: Record<KindId, number>`; `build-demo-vault.ts` prints notes per Manabi kind
  4. Validate: `npm test`; review the `test/fixtures/demo/expected` diff by hand (only removals listed in the PRD)
  5. Success: `[ref: PRD/DB-1.1, DB-1.2, DB-1.3, DB-2.2, DB-3.2, DB-3.3, DB-3.4, DB-3.7, DB-7.3, DB-8.1]`

- [x] **T2.2 Old conversion removed** `[activity: backend-service]`

  1. Prime: inventory of format-only code (research report, Decisions Log) `[ref: SDD/Directory Map; lines: 208-231]`
  2. Test: existing tests that covered only the old format are deleted with the code (`convert.test.ts`, `legacy.test.ts`, `migration.test.ts`, the old-tag and Dataview / Meta Bind / `=this` / boilerplate cases in `cleanup.test.ts`); a test asserts that `scripts/demo-vault/` has no `legacy.ts` / `convert.ts` and that `cleanBody`'s context has no `keepFileLinks` / `keepUnresolvedLinks` / `props` (type-level via `tsc`); every remaining test green
  3. Implement: delete `legacy.ts`, `convert.ts`; `NO_PLUGINS` and `DEMO_TAG` live in `copy.ts`; `cleanup.ts` without the old-format removers and tag conversion (`mapTag` returns the tag or null); `report.ts` without conversion-only change kinds; `config.ts` without `AdaptContext.keepReviewState`; `DemoFacts.reviewTag` as the build sets it
  4. Validate: `npm test`, lint, typecheck; `rg "kinko|legacy|convertNote|mapNote|keepBannerProps|keepFileLinks|keepUnresolvedLinks|keepReviewState" scripts test` finds only intended mentions
  5. Success: one build path `[ref: PRD/DB-7.1]`; `[ref: SDD/ADR-1]`

- [x] **T2.3 Guards: selection and note content** `[activity: backend-service]`

  1. Prime: `vaultProblems` and its callers, the committed-vault guard test `[ref: SDD/Architecture Decisions; lines: 424-487]` (ADR-5 trade-off)
  2. Test: `test/scripts/demo-vault/guards.test.ts`:
     - DB-1.5 an `.md` that is neither in the selected set nor repo-provided (home, templates, documentation notes, README, notices) → problem naming it
     - DB-5.1 a note with an e-mail / absolute path / `file://` link / token shape outside code → problem naming note and finding; the same inside a code block or inline code → no problem
     - `FORBIDDEN_TEXT`: `manabi/demo` and `kinko/` are refused; `banner:` still refused
     - the committed `manabi-demo/` guard test passes with the selected set derived from its notes
  3. Implement: `vaultProblems(files, templates, copies, assets, notes)`; note scan with `textFindings`; `FORBIDDEN_TEXT` update; `buildDemoVault` passes the selected paths
  4. Validate: `npm test`, lint, typecheck
  5. Success: `[ref: PRD/DB-1.5, DB-5.1]`; `[ref: SDD/ADR-5]`

- [x] **T2.4 Phase Validation** `[activity: validate]`

  - `npm run build && npm test && npm run lint && npm run typecheck`. Golden fixture regenerated and reviewed. Verify the build against the SDD runtime view and error handling.
