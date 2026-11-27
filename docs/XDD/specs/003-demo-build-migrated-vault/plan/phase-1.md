---
title: "Phase 1: Copy step and content scan"
status: in_progress
version: "1.0"
phase: 1
---

# Phase 1: Copy step and content scan

## Phase Context

**GATE**: Read all referenced files before starting this phase.

**Specification References**:
- `[ref: SDD/Components; lines: 179-207]`
- `[ref: SDD/Internal API Changes; lines: 232-302]`
- `[ref: SDD/Implementation Examples; lines: 303-349]`
- `[ref: SDD/Complex Logic; lines: 391-397]`, `[ref: SDD/Implementation Gotchas; lines: 537-547]`
- `scripts/demo-vault/config.ts` (`settingsFindings`, `keyWords`, token rules), `scripts/demo-vault/cleanup.ts` (`cleanBody`, `CleanContext`), `scripts/demo-vault/build.ts` (`parseNote`), `src/services/TemplateCatalogue.ts` (`AUTO_KEYS`, `placeholdersFor`), `src/kinds/registry.ts` (`classify`), `src/core/schema.ts` (tag helpers, `LINKER_INCLUDE_TAG`), `src/adapters/SrSettings.ts` (`reviewRoot`)

**Key Decisions**:
- ADR-1 (copy step), ADR-2 (yamlPort), ADR-3 (strict check from the plugin's definitions), ADR-4 (removals first, findings collected), ADR-5 (shared string rules)

**Dependencies**:
- None. The build still converts in this phase; nothing here is wired into `buildDemoVault` yet. T1.1 and T1.2 run in parallel; T1.3 needs T1.2 (it calls `cleanBody` with SR comment removal) and uses T1.1 only through Phase 2.

---

## Tasks

Delivers the new pure building blocks: the shared secret/path/e-mail rules, SR comment removal in the body cleanup, and `copyNote` with its strict check.

- [x] **T1.1 Shared text rules (`scan.ts`)** `[activity: backend-service]` `[parallel: true]`

  1. Prime: `settingsFindings` and its rules in `config.ts:405-484` `[ref: SDD/Internal API Changes; lines: 232-302]`
  2. Test: `test/scripts/demo-vault/scan.test.ts` — DB-5.1 `textFindings` finds an e-mail address, an absolute POSIX and Windows path, a `file://` link, `sk-…`/GitHub/Slack/JWT token shapes, a long letter-digit run; finds nothing in Japanese text with readings, romaji, `https://` links to web pages, `[[wikilinks]]`, Manabi code blocks (`manabi-vocab`), hex inside `…Hash` keys is not its concern; existing `config.test.ts` settings-scan tests unchanged (same findings)
  3. Implement: `scripts/demo-vault/scan.ts` with `textFindings(text)` and the string rules moved from `config.ts` (absolute paths matched anywhere via lookbehind, one finding per kind quoting the match, URLs skipped by the long-run rule but token shapes still checked, UNC needs a word char, linear-time anchors); `settingsFindings` keeps its key-word rule and `…Hash` hex exemption, shares these semantics and calls `textFindings` for string values
  4. Validate: `npm test` (config and guards tests green), lint, typecheck
  5. Success: one set of rules for JSON and notes `[ref: PRD/DB-5.1]`; `[ref: SDD/ADR-5]`

- [x] **T1.2 SR comments removed from note bodies** `[activity: backend-service]` `[parallel: true]`

  1. Prime: `cleanBody` pipeline and `mapOutsideFences` in `cleanup.ts` `[ref: SDD/Components; lines: 179-207]`
  2. Test: `test/scripts/demo-vault/cleanup.test.ts` — DB-3.6 `<!--SR:!2026-11-20,3,250-->` at the end of a card line is removed and the line kept (`いく:=:weg gehen`); several SR comments on one line; a multi-card SR comment (`<!--SR:!d,i,e!d,i,e-->`); SR comments inside fenced code untouched; the removal is counted (`review-data-removed`); existing cleanup tests unchanged
  3. Implement: SR comment removal step in `cleanBody`; change kind `review-data-removed` in `report.ts`
  4. Validate: cleanup tests, lint, typecheck
  5. Success: no review history in note bodies `[ref: PRD/DB-3.6]`

- [x] **T1.3 `copyNote` and the strict check (`copy.ts`)** `[activity: backend-service]`

  1. Prime: SDD traced example (MSA1C02, `Particle - か`, `mood: tired`) `[ref: SDD/Implementation Examples; lines: 303-349]`; `AUTO_KEYS` entries with `*` and with a space `[ref: SDD/Complex Logic; lines: 391-397]`; gotchas `[ref: SDD/Implementation Gotchas; lines: 537-547]`
  2. Test: `test/scripts/demo-vault/copy.test.ts`, with in-memory notes in Manabi format and `demoSettings()`:
     - DB-2.1 a vocab note: properties keep values and order, body with `## Flashcard`, `manabi-vocab` block, `ankikaado`, `fukushuu/vocab/verb`, `linker-include` unchanged; output frontmatter is `yamlPort` style
     - DB-1.4 `manabi/demo` removed from `tags` (also inline in the body)
     - DB-3.1 `banner`, `banner-height`, `banner-display`, `banner-x`, `banner-y` removed (book, chapter), counted `property-removed`
     - DB-3.6 `sr-due`, `sr-interval`, `sr-ease` removed, counted `review-data-removed`
     - DB-3.5 `manabi/collection/particles` (property and inline) removed when no collection with that code is in the `DemoIndex`; kept when it is; same for book, chapter and `fukushuu/chapter/<code>`; counted `stale-tag-removed`
     - DB-4.1 a property outside the kind's allowed set (`mood`) → findings naming note and property; `forms_*` and `banner*` prefixes match; `"linker-include tag"` is no property; copyBookProperties allowed on chapter/exercise
     - DB-4.2 a tag outside Manabi's (`private/diary`, `review` when the review root is `fukushuu`) → finding naming note and tag
     - DB-4.3 a note `classify` does not recognise → finding; an old-format note (`BookCode`, `nihongo/vocab`) is refused by DB-4.1/4.2
     - DB-2.2 one example per kind (vocab, kanji, grammar, collection, book, chapter, exercise, note) copies by the same rules and reports its kind
     - all findings of a note are returned together (Rule 4)
  3. Implement: `scripts/demo-vault/copy.ts` — `DEMO_TAG`, `NO_PLUGINS` (re-exported until Phase 2 moves it), `demoIndex`, `allowedProperties`, `isManabiTag`, `copyNote` (strip properties → strip demo and stale tags from `tags` → classify → `cleanBody` with `resolves` from `DemoIndex.names`, `mapTag` removing stale and demo inline tags and collecting the kept ones → strict check on properties plus property and kept inline tags → `yamlPort` stringify; keeps the blank lines between frontmatter and body; an inline stale tag counts once as `stale-tag-removed`, the demo tag from the body as `tag-removed`)
  4. Validate: unit tests, lint, typecheck; no write or fs access in `copy.ts`
  5. Success: the SDD walkthrough holds `[ref: PRD/DB-1.4, DB-2.1, DB-2.2, DB-3.1, DB-3.5, DB-3.6, DB-4.1, DB-4.2, DB-4.3]`; `[ref: SDD/ADR-2, ADR-3, ADR-4]`

- [ ] **T1.4 Phase Validation** `[activity: validate]`

  - `npm run build && npm test && npm run lint && npm run typecheck`. The golden demo build is unchanged (the build still converts). Verify `copy.ts` against the SDD interfaces and walkthrough.
