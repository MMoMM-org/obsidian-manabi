---
title: "Phase 3: Note kinds"
status: completed
version: "1.0"
phase: 3
---

# Phase 3: Note kinds

## Phase Context

**GATE**: Read all referenced files before starting this phase.

**Specification References**:
- `[ref: SDD/Internal API Changes]` `NoteKind`, `FormSpec`, `FieldDef`, `Output`, `DupKey`
- `[ref: SDD/Data Storage Changes]` per-kind tags and properties, classification
- `[ref: SDD/Implementation Examples/Chapter numbering]`
- `[ref: PRD/Feature 3–6, 11, 12]`

**Key Decisions**:
- ADR-1: kinds are data; special cases only through `dynamicFields`, `companions`, `afterCreate`, `onChange`.
- ADR-11: one `Output` mapping per field drives create, edit prefill, placeholders and aliases.

**Dependencies**:
- Phase 2 (`core/schema`, `kana`, `codes`, `romaji`, `form/store`).

**Test conventions** (all form-store tests in T3.1–T3.6): `createFormStore` takes an injected `schedule`; tests pass a deterministic fake `Schedule` (manual clock), never real timers. The view injects window-bound timers (`activeWindow`) in T5.1.

---

## Tasks

Delivers the eight note kinds and the sentence form as declarative definitions, unit-tested through the form store without Obsidian.

- [x] **T3.1 Kind types, registry and context** `[activity: domain-modeling]`

  1. Prime: `[ref: SDD/Internal API Changes]`; `[ref: SDD/Data Storage Changes]` (classification rules)
  2. Test: `classify` picks the kind from kind tags under the configured root only; context tags (`R/book/<code>`) never classify; template-folder paths and `*.new.md` return null; context inheritance adds `R/book/<code>` and `R/chapter/<code>`; banner copy takes every key matching `copyBookProperties`; shared title/description/translation fields honour language settings
  3. Implement: `src/kinds/types.ts` (`NoteKind`, `FormSpec` only; field types from `core/types.ts`), `registry.ts`, `shared.ts`, `context.ts`
  4. Validate: unit tests
  5. Success: context pre-fill and tags `[ref: PRD/AC-2.7]`; banner copy `[ref: PRD/AC-6.7]`; hidden disabled translation fields `[ref: PRD/AC-8.5]`; romaji fields hidden when disabled `[ref: PRD/AC-7.6]`

- [x] **T3.2 Vocab kind** `[activity: domain-modeling]`

  1. Prime: `[ref: PRD/Feature 3]`; `[ref: PRD/Detailed Feature Specifications]` (business rules 1–7); `[ref: SDD/Data Storage Changes]` (vocab row)
  2. Test: type segmented with remembered last type; reading visible + required iff title has kanji, `reading = title` for kana titles; kana-assist derivation on the reading field when enabled; reading becomes a contributed alias when it differs from the title; advanced group = description, flashcard toggle + preview; romaji derived from reading/title, and a `toRomaji` `{ok:false}` result (`kanji`, `empty`, `unsupported`) leaves romaji empty without an error (one shared romaji derivation in `kinds/shared.ts`, reused by T3.6); verb class options with display labels and Unknown omitting the property; adjective class i/na; per-kanji companion toggles only for kanji without a kanji note; description = native if preferred or English disabled; flashcard front/back; `linker-include` + card tag; edit mode shows 6 verb / 9 adjective `multi` fields with labels (English expression + Japanese form name/pattern), none otherwise; comma variants contributed to aliases; `kanji_form` contributes aliases; type change swaps kind tag and returns the keep-forms prompt
  3. Implement: `src/kinds/vocab.ts`
  4. Validate: unit tests through the form store with a fake `IndexReader`
  5. Success: `[ref: PRD/AC-3.1]` `[ref: PRD/AC-3.2]` `[ref: PRD/AC-3.3]` `[ref: PRD/AC-3.4]` `[ref: PRD/AC-3.5]` `[ref: PRD/AC-3.6]` `[ref: PRD/AC-3.7]` `[ref: PRD/AC-11.2]` `[ref: PRD/AC-11.3]` `[ref: PRD/AC-11.5]`

- [x] **T3.3 Kanji kind** `[activity: domain-modeling]` `[parallel: true]`

  1. Prime: `[ref: PRD/Feature 4]`; `[ref: SDD/Data Storage Changes]` (kanji row)
  2. Test: "Enter exactly one kanji" unless exactly one kanji character; advanced group = strokes, JLPT, flashcard; on/kun readings as rows with optional example word and meaning (katakana/hiragana validated), `reading_rows` placeholder value, optional strokes and JLPT; duplicate key `char`; flashcard front/back; companion request shape with `meaning_en`/`meaning_native` pre-fill from a Translate suggestion for the single character (else empty)
  3. Implement: `src/kinds/kanji.ts`
  4. Validate: unit tests
  5. Success: `[ref: PRD/AC-4.1]` `[ref: PRD/AC-4.2]` (fields; readings placement in T4.4)

- [x] **T3.4 Grammar, collection and own-note kinds** `[activity: domain-modeling]` `[parallel: true]`

  1. Prime: `[ref: PRD/Feature 5]`
  2. Test: grammar fields `pattern`, `jlpt`, kind tag `R/grammar`; collection code suggested, pattern + uniqueness errors at the field; own-note sub-tag combobox suggests existing `R/note/<sub>` and accepts new; sub-folder of the notes folder adds `R/note/<subfolder slug>`; `exercise` rejected as sub-tag
  3. Implement: `src/kinds/grammar.ts`, `collection.ts`, `note.ts`
  4. Validate: unit tests
  5. Success: `[ref: PRD/AC-5.1]` `[ref: PRD/AC-5.2]` `[ref: PRD/AC-5.3]` `[ref: PRD/AC-5.4]`

- [x] **T3.5 Book, chapter and exercise kinds** `[activity: domain-modeling]` `[parallel: true]`

  1. Prime: `[ref: PRD/Feature 6]`; `[ref: SDD/Implementation Examples/Chapter numbering]`
  2. Test: book fields with family/level comboboxes, type Study/Work/Utility, live code proposal and manual-code errors; title/folder preview from pattern; chapter requires book context, number default, duplicate number warning (severity warning), title `<CODE>C<NN> - <title>`, `afterCreate` patch for `next_chapter` (skipped for handsoff book); exercise chapter options limited to the chosen book, book + chapter tags
  3. Implement: `src/kinds/book.ts`, `chapter.ts`, `exercise.ts`
  4. Validate: unit tests with the gensv1 / msa1 / mwa1 traces
  5. Success: `[ref: PRD/AC-6.1]` `[ref: PRD/AC-6.2]` `[ref: PRD/AC-6.3]` `[ref: PRD/AC-6.4]` `[ref: PRD/AC-6.5]` `[ref: PRD/AC-6.6]`

- [x] **T3.6 Example-sentence form spec** `[activity: domain-modeling]` `[parallel: true]`

  1. Prime: `[ref: PRD/Feature 12]`; `[ref: SDD/Directory Map]` (`kinds/sentence-form.ts`)
  2. Test: fields Japanese, optional kana reading, native, English (suggested), romaji (derived from the reading only, via the shared romaji derivation from T3.2); kanji sentence without reading, or any other `{ok:false}` romaji result, leaves romaji empty without an error; "Insert reading line" only offered when a reading exists; output lines via `core/sentence`
  3. Implement: `src/kinds/sentence-form.ts`
  4. Validate: unit tests
  5. Success: sentence form fields `[ref: PRD/AC-12.1]`; kanji sentences not romanised `[ref: PRD/AC-12.3]`

- [x] **T3.7 Phase Validation** `[activity: validate]`

  - Run all Phase 3 tests; `kinds/**` coverage ≥ 90 / 85; Stryker ≥ 80 %. Verify every property and tag name comes from `core/schema.ts`. Commit.
