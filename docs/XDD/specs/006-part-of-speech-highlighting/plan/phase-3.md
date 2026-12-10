---
title: "Phase 3: Linker, link rendering, strip and styles"
status: completed
version: "1.0"
phase: 3
---

# Phase 3: Linker, link rendering, strip and styles

## Phase Context

**GATE**: Read all referenced files before starting this phase.

**Specification References**:
- `[ref: SDD/Internal API Changes; lines: 353-406]` (Linker, autoLink, strip changes)
- `[ref: SDD/Runtime View; lines: 529-591]` (render flow, word type change flow, error handling)
- `[ref: SDD/Implementation Examples; lines: 443-528]` (CSS layering, test examples)
- `[ref: SDD/Implementation Gotchas; lines: 736-747]` (specificity, `var()` failure, `color-mix`, widget equality, `refreshDisplay`, `patchGeneration`)
- Code: `src/services/Linker.ts`, `src/services/autoLink.ts`, `src/services/linker-cm6.ts`, `src/services/linker-reading.ts`, `src/services/linker-targets.ts`, `styles.css` (automatic links section)

**Key Decisions**:
- ADR-1 (resolver in `LinkerConfig`), ADR-2 (attribute + per-link custom property), ADR-3 (CSS defaults), ADR-4 (publish only on word type change), ADR-6 (accessible name).

**Dependencies**:
- Phase 2 (T2.1, T2.2). T3.4 and T3.5 must match the mockup approved in T1.2.

---

## Tasks

Makes automatic links carry and show their word type in both views, keeps them current, and shows the type in the strip and menu.

- [x] **T3.1 Linker: word type display, resolver and publish** `[activity: backend-api]`

  1. Prime: `LinkerDisplay`, `LinkerConfig`, `display()`, `refreshDisplay()`, `publish()`, `patchGeneration`, `generation()` `[ref: SDD/Internal API Changes; lines: 353-406]`
  2. Test: `test/services/Linker.test.ts` — config carries `wordTypeOf` that returns the strict type of an indexed vocab note and null for unknown paths, kanji/grammar notes and notes without a type; display carries `wordTypes` from settings; `refreshDisplay` publishes when a word type setting (enabled, type enabled, colour) changes and not when nothing changed; an index change where a vocab note's type tag changes publishes; changes to its type from none / to none publish; a change of only other tags (review tag) does not publish; the tag root comes from settings `tagRoot`
  3. Implement: `LinkerSettings` adds `tagRoot`; `LinkerDisplay.wordTypes`; `LinkerConfig.wordTypeOf` bound to the live index and tag root; value comparison of the display in `refreshDisplay`; the display is built from `settings.linker.wordTypes` with `satisfies WordTypeDisplay` so the settings type and the display type cannot drift apart (Phase 2 drift check); generation keeps the tag root; `patchGeneration` treats a strict word type change of a vocab note as touched without trie changes
  4. Validate: unit tests pass; existing Linker tests unchanged and green; lint; build
  5. Success: word type edits and settings changes reach the views through one publish `[ref: PRD/AC-3.4, 4.1–4.3]` `[ref: SDD/SDD-11, SDD-13]`

- [x] **T3.2 Link DOM: attribute, custom colour, accessible name** `[activity: frontend-ui]`

  1. Prime: `createAutoLink`, `targetsOf`, spec 005 DOM `[ref: SDD/Internal API Changes; lines: 353-406]`; `[ref: SDD/Test Examples; lines: 499-519]`
  2. Test: `test/services/autoLink.test.ts` — single vocab verb: `data-mnb-word-type="verb"`, `aria-label` "食べます, verb"; ambiguous agreeing nouns + kanji: attribute noun, label "さん, noun, 3 targets", class `mnb-ambiguous` kept; ambiguous disagreeing: no attribute, label "上, 2 targets"; kanji only: no attribute, no label on single link; custom colour → `--mnb-word-type-color` set via `setCssProps`; null colour → property absent; main toggle off or type off → no attribute but `aria-label` still names the type; no `title` attribute anywhere; numbered targets wrapper unchanged; `targetsOf` returns typed targets
  3. Implement: `createAutoLink(text, TypedTarget[], display)` per SDD; WeakMap holds typed targets
  4. Validate: unit tests pass; spec 005 autoLink tests green; lint; build
  5. Success: coloured state and accessible name per rules `[ref: PRD/AC-1.1–1.3, 2.1–2.3, 5.1, 5.2]` `[ref: SDD/SDD-1, SDD-2, SDD-6, SDD-14, SDD-15]`

- [x] **T3.3 Renderers: typed targets in Live Preview and Reading view** `[activity: frontend-ui]`

  1. Prime: `buildDecorations`, `AutoLinkWidget` (`eq`, `toDOM`), `linkTextNode`, `linkReadingSection` `[ref: SDD/Runtime View; lines: 529-591]`
  2. Test: `test/services/linker-cm6*.test.ts` — widget for a conjugated form of a vocab verb carries the verb attribute; `eq` is false when a target's word type or the word type display (enabled, type enabled, colour) differs and true otherwise; a published word type change redraws the widget; `test/services/linker-reading.test.ts` — Reading section links carry attributes; excluded folders / linking off produce no links and no attributes
  3. Implement: both renderers map `match.targets` through `typedTargets(…, config.wordTypeOf)` before `createAutoLink`; widget stores typed targets and compares `wordType` and the word type display
  4. Validate: unit tests pass; spec 005 renderer tests green; lint; build
  5. Success: colours in both views, conjugated forms included, nothing outside automatic links `[ref: PRD/AC-1.4, 1.7, 1.8, 4.1]` `[ref: SDD/SDD-1, SDD-5, SDD-13]`

- [x] **T3.4 Strip and menu show the word type** `[activity: frontend-ui]` `[parallel: true]`

  1. Prime: strip entry and `menuTitleOf` in `linker-targets.ts`; approved mockup state `word-types-strip`
  2. Test: `test/services/linker-targets.test.ts` — vocab entry with type: "1 さん · vocab · noun"; vocab "other": "… · vocab · other"; vocab without type, kanji, grammar: unchanged text; menu titles follow the same rule
  3. Implement: entry/menu text from `TypedTarget.wordType`; the cursor command "Show all targets of the link at the cursor" passes typed targets too (Phase 3 drift check)
  4. Validate: unit tests pass; lint; build; matches mockup
  5. Success: every vocab entry names its type `[ref: PRD/AC-2.4]` `[ref: SDD/SDD-7]`

- [x] **T3.5 Word type styles** `[activity: frontend-ui]` `[parallel: true]`

  1. Prime: `styles.css` automatic links section; `[ref: SDD/Implementation Examples; lines: 443-528]`; gotchas on specificity, `var()` and `color-mix`
  2. Test: `test/styles/wordTypeStyles.test.ts` reads `styles.css` as text (theme variables and fallbacks, fallback line before `color-mix`, rule order base → word type → hover → `manabi-plain`, underline unchanged, legend); stylelint passes; computed colours are verified live in T5.2 (contrast, hover, fallback)
  3. Implement: per-type theme variables with `var(--x, var(--link-color))` fallbacks; `a.mnb-auto-link[data-mnb-word-type]` colour with `--link-color` fallback line before the `color-mix` line; hover variant; `.manabi-plain` overrides; legend rule for the settings section
  4. Validate: `npm run lint` (stylelint) clean; visual check against the approved mockup in the test vault (light and dark)
  5. Success: underline shape unchanged and coloured, hover variant, opt-out by cssclass, theme fallbacks `[ref: PRD/AC-1.5, 1.6, 3.2, 6.2, 6.3]` `[ref: SDD/SDD-3, SDD-4, SDD-9, SDD-17]`

- [x] **T3.6 Phase Validation** `[activity: validate]`

  - Run all Phase 3 tests, `npm run lint`, `npm run build`. Verify against SDD Runtime View, ADR-1..4 and ADR-6, and the approved mockup states.
