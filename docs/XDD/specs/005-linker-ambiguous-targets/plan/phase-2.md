---
title: "Phase 2: Ranked targets, own-note fallback and settings model"
status: in_progress
version: "1.0"
phase: 2
---

# Phase 2: Ranked targets, own-note fallback and settings model

## Phase Context

**GATE**: Read all referenced files before starting this phase.

**Specification References**:
- `[ref: SDD/Internal API Changes; lines: 333-384]`
- `[ref: SDD/Application Data Models; lines: 385-400]`
- `[ref: SDD/Data Storage Changes; lines: 322-332]`
- `[ref: SDD/Implementation Examples; lines: 418-514]` (sole-owner code, traced walkthroughs, test example)
- `[ref: SDD/Complex Logic; lines: 562-577]`
- `[ref: SDD/ADR-1, ADR-5; lines: 644-675]`
- Code: `src/core/linker/{trie,exclude}.ts`, `src/services/Linker.ts`, `src/composition.ts` (:139-164), `src/core/settings.ts`, `test/core/linker/{trie,exclude}.test.ts`, `test/services/Linker.test.ts`, `test/core/settings.test.ts`, `test/perf/linker.test.ts`

**Key Decisions**:
- ADR-1: kind per owner, sole-owner code in the `owners` slot, ranking at insert, `Match.targets`, own-note filter.
- ADR-5: `kindOrder` (rebuild) and `numberedTargets` (redraw only), no schema bump.

**Dependencies**:
- None (may start in parallel with Phase 1). T2.1 and T2.3 run in parallel; T2.2 needs T2.1; T2.4 needs T2.1 and T2.3; T2.5 needs T2.1.

---

## Tasks

Delivers ranked target lists per match, the own-note fallback, and the settings model — no visible change yet beyond the corrected own-note links.

- [x] **T2.1 Kind-aware ranking and target lists in the trie** `[activity: domain-modeling]` `[parallel: true]`

  1. Prime: `[ref: SDD/Example: Ranking with the sole-owner code; lines: 420-452]` `[ref: SDD/Complex Logic; lines: 562-577]`; current `outranks`, `setOwners`, `ownersOf`, `addOwner`, `scan`
  2. Test: title owner beats alias owner whatever the kind; equal status ranks by kind order (default vocab, grammar, kanji; custom order via `new LinkTrie({ kindOrder })`); equal status and kind ranks by path; a note owning a key as title and alias is listed once as title; the さん walkthrough table (insert, add, remove, custom order) produces the listed primaries; sole-owner code round-trips kind and title flag; `scan` returns `targets` ranked with kinds and `target === targets[0].path`; patch tests (remove, re-add, rename) keep ranking; existing trie tests stay green with kinds added to fixtures
  3. Implement: `LinkKind`, `LINK_KIND_IDS`, `LinkTarget`, `Owner.kind`, kind-aware `outranks`, `LinkTrieOptions`, `setNote(path, terms, kind)`, `NoteTerms.kind`, `buildTrie(notes, options)`, sole-owner code, `Match.targets`; update `Linker.setTarget` to pass `summary.kind` and fixtures/helpers (`trieOf` in `test/services/linker-cm6.harness.ts`, perf generator) to the new signatures
  4. Validate: `npm test`, `npm run build`, `npm run lint`
  5. Success: ranking rules `[ref: SDD/AC-1.1, AC-1.2, AC-1.3, AC-1.5]` `[ref: PRD/F1]`

- [x] **T2.2 Own-note fallback in linkMatches** `[activity: domain-modeling]`

  1. Prime: `[ref: SDD/Example: Own-note fallback; lines: 453-477]`; `test/core/linker/exclude.test.ts` (`linked()` helper); `test/services/linker-cm6.test.ts:69` (own-path case)
  2. Test: the four walkthrough rows (fallback to next owner; ambiguous after removal; longest-match own note drops and no shorter retry; foreign note unchanged); `ownPath: null` keeps all targets; Live Preview and Reading view tests show the fallback link in the own note
  3. Implement: filter `ctx.ownPath` from `match.targets`, drop only when empty, `target = targets[0].path`
  4. Validate: `npm test`, build, lint
  5. Success: `[ref: SDD/AC-3.1, AC-3.2, AC-3.3, AC-3.4]` `[ref: PRD/F3]`

- [ ] **T2.3 Settings model: kindOrder and numberedTargets** `[activity: domain-modeling]` `[parallel: true]`

  1. Prime: `[ref: SDD/Data Storage Changes; lines: 322-332]`; `readSettings`, `section`, `listOf`, defaults in `src/core/settings.ts`
  2. Test: defaults `kindOrder = ["vocab","grammar","kanji"]`, `numberedTargets = false`; data saved without the keys keeps `enabled` and `excludedFolders` and gets defaults; `kindOrder` with a missing, duplicate or unknown kind falls back to the default; a valid permutation is kept; `numberedTargets` non-boolean falls back; `writeSetting` round-trips both keys; `schemaVersion` unchanged
  3. Implement: `Settings.linker` type, defaults, a permutation reader for `kindOrder`
  4. Validate: `npm test`, build, lint
  5. Success: `[ref: SDD/AC-4.3]` `[ref: PRD/F4.3]`

- [ ] **T2.4 Linker: kind order on rebuild, display options without rebuild** `[activity: backend-service]`

  1. Prime: `[ref: SDD/Internal API Changes; lines: 333-384]` (`LinkerDisplay`, `LinkerConfig.display`, `refreshDisplay`); `[ref: SDD/Runtime View, Settings change; lines: 544-552]`; `Linker.generation`, `publish`; `composition.ts` `linkerKey`/`settingsChanged`
  2. Test: `generation()` builds the trie with `settings.linker.kindOrder`; changing `kindOrder` triggers `reconfigure()` and the swapped trie ranks by the new order; changing `numberedTargets` does not rebuild (`rebuildCount` unchanged) but publishes a snapshot with the new `display` and increments `version`; unchanged settings do neither; external changes still reconfigure
  3. Implement: `LinkerConfig.display`, `Linker.refreshDisplay()`, `linkerKey` = enabled, excludedFolders, kindOrder, folders; `displayKey` = numberedTargets → `refreshDisplay()`
  4. Validate: `npm test`, build, lint
  5. Success: live re-ranking without restart `[ref: SDD/AC-1.4]` `[ref: PRD/F1.4]`; numbered toggle redraw-only `[ref: SDD/AC-6.3]`

- [ ] **T2.5 Perf scenario with shared keys** `[activity: performance]` `[parallel: true]`

  1. Prime: `test/perf/linker.test.ts` (generator :26-57, budgets), `test/perf/budget.ts`, `docs/ai/memory/tools.md` (rules, baseline) `[ref: SDD/Quality Requirements; lines: 676-683]`
  2. Test: add a generator variant where 10 % of keys are owned by 2–3 notes of mixed kinds; budgets unchanged (heap < 20 MB at 100k keys, viewport ≤ 4 ms, patch < 5 ms) via `expectBudget` (warn-only)
  3. Implement: generator option + the extra test cases; no production code
  4. Validate: `npm test` unaffected; ask the user before running `npm run test:perf` (never unannounced); record results in `docs/ai/memory/tools.md`
  5. Success: performance of ranked targets measured against spec 001 budgets `[ref: SDD/Quality Requirements]` `[ref: PRD/Success Metrics Quality]`

- [ ] **T2.6 Phase Validation** `[activity: validate]`

  - Run `npm test`, `npm run lint`, `npm run build`. Verify ranking and fallback against the SDD walkthroughs and SDD/AC-1.x, AC-3.x, AC-4.3, AC-6.3. Single-target link output unchanged (existing renderer tests green).
