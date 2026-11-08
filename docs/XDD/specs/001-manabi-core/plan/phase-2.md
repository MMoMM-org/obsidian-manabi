---
title: "Phase 2: Pure core"
status: in_progress
version: "1.0"
phase: 2
---

# Phase 2: Pure core

## Phase Context

**GATE**: Read all referenced files before starting this phase.

**Specification References**:
- `[ref: SDD/Directory Map]` `src/core/**`
- `[ref: SDD/Data Storage Changes]` schema, `ManabiData`, `Settings`, defaults, migrate
- `[ref: SDD/Internal API Changes]` `FormState`, `Value`, `Provenance`, `VaultIndex`, `NoteSummary`
- `[ref: SDD/Application Data Models]` `CreatePlan`, `IndexChange`
- `[ref: SDD/Implementation Examples]` romaji, frontmatter generation, chapter numbering, longest-match linking
- `[ref: SDD/Complex Logic]` template status table
- `[ref: SDD/System-Wide Patterns]` unicode and filename rules

**Key Decisions**:
- ADR-3: `nk(s)` = NFC + trim + Latin lowercase; no NFKC, no kana folding.
- ADR-5: own `{{x}}` / `{{#if}}` engine, own-property lookups, structured YAML (Yaml port injected).
- ADR-8: canonical hash = NFC, LF, no BOM, one trailing newline stripped; SHA-256.
- ADR-11: tag root and snake_case property names live only in `core/schema.ts`.
- ADR-12: Revised-Hepburn post-processing on top of wanakana.

**Dependencies**:
- Phase 1 complete (runner, `.md` imports, guards).

---

## Tasks

Delivers every domain rule as pure, fast-tested TypeScript with no Obsidian dependency. Tasks T2.2–T2.10 touch disjoint files and may run in parallel once T2.1 exists (they import `types`/`text`/`schema`).

- [x] **T2.1 Text, kana and schema primitives** `[activity: domain-modeling]`

  1. Prime: `[ref: SDD/System-Wide Patterns]` (unicode, filename sanitiser); `[ref: SDD/Data Storage Changes]` (tags, properties, classification names)
  2. Test: shared types compile from `core/types.ts` without any `kinds/` import; `nk()` folds NFD が and Latin case, keeps ｶﾀｶﾅ distinct; sanitiser removes `\ / : * ? " < > | # ^ [ ]`, control chars, leading dot, trailing dot/space, reserved names, caps 200 UTF-16 units without splitting surrogates, rejects empty; numbered suffix ` 2`, ` 3`; `hasKanji('食べる')`, `isKanaOnly('たべる')`, `isSingleKanji('食')`, `uniqueKanji('食べ物')` = [食, 物]; tag builders under a custom root; tag-root validation (one segment, no spaces/`#`/`/`); slug rule (NFC, lowercase, whitespace → `-`, forbidden characters removed)
  3. Implement: `src/core/types.ts` (shared and supporting types per SDD), `src/core/text.ts`, `src/core/kana.ts`, `src/core/schema.ts`
  4. Validate: unit tests (node), mutation-friendly table tests
  5. Success: sanitised save name is computable for the form `[ref: PRD/AC-2.5]`; NFC comparisons on both sides `[ref: PRD/AC-18.5]`; suffix format for "Create anyway" `[ref: PRD/AC-2.6]`

- [x] **T2.2 Settings model and migration** `[activity: domain-modeling]` `[parallel: true]`

  1. Prime: `[ref: SDD/Data Storage Changes]` (`ManabiData`, `Settings`, default folders, migrate rules)
  2. Test: defaults contain every setting listed in the SDD incl. `tagRoot = "manabi"` and the Japanese folder names (NFC); `migrate(undefined)` = defaults; nested partial data keeps nested defaults; unknown keys dropped; newer `schemaVersion` returned untouched with a warning flag; `romaji.kanaAssist` defaults to false; home role = vault root
  3. Implement: `src/core/settings.ts`; delete `src/types/index.ts` and `test/example.test.ts` (scaffold), update imports
  4. Validate: unit tests
  5. Success: settings shape for the settings tab `[ref: PRD/AC-17.1]`; Japanese default folder names `[ref: PRD/AC-17.4]`

- [x] **T2.3 Romaji** `[activity: domain-modeling]` `[parallel: true]`

  1. Prime: `[ref: SDD/Implementation Examples/Romaji]`; `[ref: SDD/ADR-12]`; `[ref: research.md/§6.2 Romaji golden table]`
  2. Test: golden table (≥ 30 rows) in doubled and macron style incl. とうきょう, コーヒー, きって, がっこう, こんや → kon'ya, ほんい → hon'i, ほんの → honno, ティ, ファイル, ヴァイオリン → vaiorin, あっ → a', づ → zu, こんにちは → konnichiwa; sentence mode turns whole-token は/へ/を into wa/e/o while はな stays hana; kanji input returns `{ok:false, reason:"kanji"}`; fast-check properties: output has no kana, hiragana and katakana give equal output, macron = doubled with vowel substitution only, no kana dropped, はな/かな never get an apostrophe; kana assist converts Latin input to kana (`taberu` → たべる) and leaves kana unchanged
  3. Implement: `src/core/romaji.ts` (named wanakana imports, no `bind`; ん handled before romanising, never by a regex over Latin output)
  4. Validate: unit + property tests; mutation score ≥ 90 %
  5. Success: doubled default `[ref: PRD/AC-7.1]`; macron style `[ref: PRD/AC-7.2]`; っ/ん/extensions correct, nothing dropped `[ref: PRD/AC-7.3]`; particles in sentences `[ref: PRD/AC-7.4]`; never from kanji `[ref: PRD/AC-12.3]`

- [x] **T2.4 Codes and numbering** `[activity: domain-modeling]` `[parallel: true]`

  1. Prime: `[ref: SDD/Implementation Examples/Chapter numbering]` (traces gensv1, msa1, mwa1, book code rules)
  2. Test: book code Genki/Study/"Vol 1" → `GenSV1`; collision suffix A…Z, AA; manual code pattern `^[A-Za-z0-9]{2,16}$`; chapter default = max + 1, else stored `next_chapter` (string "3" coerced); next after creating n = max(existing ∪ {n}) + 1; `ChapterCode` = code + `C` + 2-digit pad; collection code suggestion from title matches `^[a-z0-9-]+$`; book folder pattern `{family}/{level}` rendering with per-segment sanitising; `..`, empty and absolute segments rejected
  3. Implement: `src/core/codes.ts`
  4. Validate: unit tests with the SDD traces
  5. Success: unique book code without loops `[ref: PRD/AC-6.2]`; chapter numbering rule `[ref: PRD/AC-6.4]`; collection code format `[ref: PRD/AC-5.2]`; title/folder preview data `[ref: PRD/AC-6.3]`

- [x] **T2.5 Aliases, flashcard line, example sentence** `[activity: domain-modeling]` `[parallel: true]`

  1. Prime: `[ref: SDD/ADR-7]` (SR comment); `[ref: PRD/Feature 9]`; `[ref: PRD/Feature 12]`
  2. Test: `aliases' = (aliases − oldContributed) ∪ newContributed`, NFC-deduplicated, hand-written aliases kept, stable order, reading contributed when it differs from the title; card line built as `<front><sep><back>` with `:::` / `:=:` per direction; replace keeps `<!--SR:!2026-01-01,4,270-->` byte for byte; not-found / ambiguous returns a no-change result (never a second line); sentence lines in configured order with icons and empty-field omission
  3. Implement: `src/core/aliases.ts`, `src/core/flashcard.ts`, `src/core/sentence.ts`
  4. Validate: unit tests; mutation ≥ 90 % for aliases and flashcard
  5. Success: alias maintenance `[ref: PRD/AC-10.8]`; exactly one card line `[ref: PRD/AC-9.1]`; review data kept `[ref: PRD/AC-9.4]`; sentence line order and icons `[ref: PRD/AC-12.2]`

- [x] **T2.6 Template engine, help header, hash, status, diff** `[activity: domain-modeling]` `[parallel: true]`

  1. Prime: `[ref: SDD/Implementation Examples/Frontmatter generation]`; `[ref: SDD/Complex Logic]` (status table); `[ref: SDD/ADR-5]`, `[ref: SDD/ADR-8]`
  2. Test: engine takes a plain list of system keys and placeholder definitions as parameters (no `kinds/` import); known placeholders substituted; unknown `{{x}}` left as written and reported; `{{constructor}}` / `{{__proto__}}` unknown; `{{#if x}}` sections; leaf substitution keeps arrays typed; frontmatter parse error surfaces as `TemplateError`; property type rules (lists, numbers, enums, code patterns, `[[…]]` links) reported as `template-property`; system keys injected and deduplicated; help comment generated per kind and stripped; ≥ 50 hostile strings round-trip (with `yaml` as the test Yaml port; `stringifyYaml` itself pinned in T4.4); canonical hash ignores CRLF/BOM/one trailing newline/NFD but not trailing spaces; status decision for every row of the SDD table incl. missing manifest entry = modified; skipped hash suppresses offer; line diff output
  3. Implement: `src/core/template/engine.ts`, `header.ts`, `hash.ts` (crypto.subtle + pure fallback, known-answer test), `status.ts`, `diff.ts`; `src/core/yaml.ts` port
  4. Validate: unit tests; mutation ≥ 90 % for engine
  5. Success: help header stripped `[ref: PRD/AC-15.2]`; unknown placeholder kept + reported `[ref: PRD/AC-15.3]`; invalid frontmatter detected before writing `[ref: PRD/AC-15.4]`; system keys re-added `[ref: PRD/AC-15.5]`; update/modified/skip decisions `[ref: PRD/AC-16.2]` `[ref: PRD/AC-16.3]` `[ref: PRD/AC-16.4]`

- [x] **T2.7 Form store and submit guard** `[activity: domain-modeling]` `[parallel: true]`

  1. Prime: `[ref: SDD/Internal API Changes]` (`FormState`, `FieldDef`, `Derivation` in `core/types.ts`); `[ref: SDD/User Interface & UX]` (state diagram, field flags); `[ref: SDD/ADR-9]`
  2. Test: provenance `empty → auto → user`; clearing a user field returns it to `empty` and re-enables auto-fill; sync derivations run on deps change and never overwrite `user`; async derivation results apply only with current token and source ≠ user (reverse-order resolution test); visibility/required/errors derived; `canSubmit` false while composing or invalid; draft serialise/restore with version check; `shouldSubmit()` for Chromium (`isComposing`), Safari/iOS (Enter after `compositionend`, one-tick flag), Android (`keyCode 229`), Mod+Enter, plain Enter in single-line field
  3. Implement: `src/core/form/store.ts`, `src/core/form/submit-guard.ts`
  4. Validate: unit tests (node)
  5. Success: title required `[ref: PRD/AC-2.4]`; edited romaji never replaced `[ref: PRD/AC-7.5]`; late suggestions discarded `[ref: PRD/AC-8.2]`; IME Enter never submits (logic) `[ref: PRD/AC-18.1]`; Mod+Enter / Esc decisions `[ref: PRD/AC-18.2]`

- [x] **T2.8 IndexStore** `[activity: data-architecture]` `[parallel: true]`

  1. Prime: `[ref: SDD/Internal API Changes]` (`VaultIndex`, `NoteSummary`); `[ref: SDD/ADR-3]`; `[ref: SDD/Application Data Models]` (`IndexChange`)
  2. Test: upsert/remove maintain byPath, byKind, byTag (exact), byName (title + aliases, `nk`), code maps, chaptersOf sorted; diff reports dirty bits and ignores mtime-only changes; subscriber filter matches old or new state; `msa1` never matches `msa1c`, `manabi/collection/time` never matches `…/timezone`; NFD and NFC paths map to one key; summary whitelist only
  3. Implement: `src/core/index/store.ts` (classification injected as a function, implemented in T3.1)
  4. Validate: unit tests; synthetic 20k-note benchmark in `test/perf` asserts < 5 ms per incremental update and ≤ 400 B average summary size (heap delta)
  5. Success: exact matching for views `[ref: PRD/AC-13.5]`; duplicate lookup by title/alias `[ref: PRD/AC-2.6]`; incremental budget `[ref: SDD/Quality Requirements]`

- [x] **T2.9 Linker trie and exclusion** `[activity: domain-modeling]` `[parallel: true]`

  1. Prime: `[ref: SDD/Implementation Examples/Longest-match linking]`; `[ref: SDD/ADR-4]`
  2. Test: trace `食べ物を食べた` → [食べ物, 食べ]; patch add/remove per note without rebuild; equal keys resolve exact title > alias > path order; exclusion of ranges for syntax-node names (substring match), cursor lines, frontmatter range, own note; 100k-key build memory and scan time within budget
  3. Implement: `src/core/linker/trie.ts`, `src/core/linker/exclude.ts`
  4. Validate: unit tests; benchmark
  5. Success: longest match inside words `[ref: PRD/AC-10.2]`; excluded contexts `[ref: PRD/AC-10.3]`

- [x] **T2.10 Create plan and overview** `[activity: domain-modeling]` `[parallel: true]`

  1. Prime: `[ref: SDD/Application Data Models]` (`CreatePlan`); `[ref: SDD/Complex Logic]` (NoteCreator steps 2 and 4); `[ref: PRD/Feature 14]`
  2. Test: plan orders folders parent→child, companions before primary; missing-folder computation; overview counts per kind, recent ≤ 10 newest first, last chapter = chapter tag of most recently modified study note, empty-vault flag
  3. Implement: `src/core/plan.ts`, `src/core/overview.ts`
  4. Validate: unit tests
  5. Success: home/side-panel data `[ref: PRD/AC-14.1]`; creation order for rollback `[ref: SDD/ADR-6]`

- [x] **T2.11 Phase Validation** `[activity: validate]`

  - Run all Phase 2 tests; coverage `core/**` ≥ 95 % lines / 90 % branches; Stryker on `core/**` ≥ 85 %. Stryker has one global break threshold (80, set in T1.2) and no `--thresholds.*` CLI flag: enforce the core 85 % gate with `stryker.core.config.mjs` (`npm run test:mutation:core`) and the 90 % gate for the 5 modules (romaji, codes, aliases, flashcard, template engine) with `stryker.modules.config.mjs` (`npm run test:mutation:modules`); both spread the base `stryker.config.mjs`. Lint confirms no `obsidian` import in `src/core`. Prove the coverage thresholds bite: one deliberate-failure check once the first `src/core` file exists. Commit.
