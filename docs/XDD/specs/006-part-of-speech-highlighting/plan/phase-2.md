---
title: "Phase 2: Word type rules and settings model"
status: in_progress
version: "1.0"
phase: 2
---

# Phase 2: Word type rules and settings model

## Phase Context

**GATE**: Read all referenced files before starting this phase.

**Specification References**:
- `[ref: SDD/Internal API Changes; lines: 352-397]` (`wordType.ts` functions, `TypedTarget`)
- `[ref: SDD/Data Storage Changes; lines: 337-350]` (`linker.wordTypes` shape, read rules)
- `[ref: SDD/Implementation Examples; lines: 437-470]` (agreement rule, traced walkthrough)
- `[ref: PRD/Detailed Feature Specifications; lines: 205-233]` (business rules 1–4, edge cases)
- Code: `src/core/schema.ts` (`VOCAB_TYPES`, `vocabTag`), `src/ui/views/shared.ts` (`vocabTypeOf`, `tagKey` matching), `src/core/linker/trie.ts` (`LinkTarget`), `src/core/settings.ts` (`Settings.linker`, defaults, `readSettings`, `section()`)

**Key Decisions**:
- ADR-5: strict word type (exactly one type tag), new helper in core; `vocabTypeOf` unchanged.
- `TypedTarget.wordType` carries the full `VocabType` (incl. "other") so the strip can show it; only verb/noun/adjective/adverb are colourable.
- Settings: optional `linker.wordTypes`, defaults on; no schema bump, no migration step.

**Dependencies**:
- None (pure core). Runs in parallel with Phase 1.

---

## Tasks

Establishes the pure word type rules and the stored settings shape that every later phase uses.

- [ ] **T2.1 Word type rules** `[activity: domain-modeling]` `[parallel: true]`

  1. Prime: `[ref: SDD/Internal API Changes; lines: 352-370]`; `[ref: SDD/Implementation Examples; lines: 437-470]`; tag key matching in `vocabTypeOf`
  2. Test: `test/core/linker/wordType.test.ts` — `strictVocabType`: one type tag → type; none → null; two different type tags → null; key-matching like `vocabTypeOf` (case/normalisation); other root → null. `typedTargets`: vocab → `wordTypeOf(path)`; kanji/grammar → null without calling the resolver. `isColourable`: only verb/noun/adjective/adverb. `agreedWordType`: every row of the traced walkthrough (single verb; two nouns + kanji; noun + adverb; kanji only; other only; empty list). `colouredWordType`: main off → null; agreed type disabled → null; verb disabled with verb + noun targets → null (disabled type still counts)
  3. Implement: `src/core/linker/wordType.ts` with `WordType`, `WORD_TYPES`, `strictVocabType`, `TypedTarget`, `typedTargets`, `isColourable`, `agreedWordType`, `colouredWordType`; `WordTypeDisplay` type exported from here or from `Linker.ts` per SDD (keep core free of Obsidian imports)
  4. Validate: unit tests pass with 100 % branch coverage of `wordType.ts`; lint clean; build type-checks
  5. Success: rules 1–4 and edge cases hold `[ref: PRD/AC-1.2, 1.3, 2.1–2.3]` `[ref: SDD/SDD-2, SDD-6, SDD-18]`

- [ ] **T2.2 Settings model for word type colours** `[activity: domain-modeling]` `[parallel: true]`

  1. Prime: `[ref: SDD/Data Storage Changes; lines: 337-350]`; `Settings.linker`, defaults, `readSettings`
  2. Test: `test/core/settings.test.ts` — defaults contain `linker.wordTypes` (enabled, four types enabled, colours null); stored data without `wordTypes` reads as defaults; partial `wordTypes` merges per field; non-boolean `enabled` → default; colour `"#AA3300"` kept, `"red"` / `"#abc"` / number → null; unknown keys ignored; existing linker fields unchanged
  3. Implement: extend `Settings.linker` type, `DEFAULT_SETTINGS`, and `readSettings` (`linker: section({ …, wordTypes: section({ verb: section({ color: hexOrNull }), … }) })`)
  4. Validate: unit tests pass; lint clean; build type-checks (all `Settings` literals in tests compile)
  5. Success: feature on by default after update `[ref: PRD/AC-3.1]`; invalid stored values never break loading `[ref: SDD/SDD-8, SDD-19]`

- [ ] **T2.3 Phase Validation** `[activity: validate]`

  - Run all Phase 2 tests, `npm run lint`, `npm run build`. Verify against SDD Internal API Changes and Data Storage Changes.
