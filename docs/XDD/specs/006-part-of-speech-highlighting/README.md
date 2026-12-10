# Specification: 006-part-of-speech-highlighting

## Status

| Field | Value |
|-------|-------|
| **Created** | 2026-12-09 |
| **Current Phase** | Implemented |
| **Decomposition tier** | Incremental |
| **Model tier** | hard |
| **Last Updated** | 2026-12-10 |

## Documents

| Document | Status | Notes |
|----------|--------|-------|
| requirements.md | completed | Approved v1.0, 6 features, 29 ACs |
| solution.md | completed | Approved v1.0, ADR-1..6, 19 system ACs |
| plan/ | completed | Approved: 5 phases, 18 tasks; Phase 1 (mockup approval) gates the UI tasks |

**Status values**: `pending` | `in_progress` | `completed` | `skipped`

**Decomposition tier**: `Direct` (no plan) | `Incremental` (phase plan). Set by the classifier at the decomposition step and confirmed by the user; leave the placeholder until then. Read back by `spec.py --read`, which treats anything it does not recognise as absent.

**Model tier**: `routine` | `hard` | `frontier`. The classifier recommends it at the decomposition step and the user confirms it; leave the placeholder until then. `spec.py --read` treats anything it does not recognise as absent.

## Decisions Log

| Date | Decision | Rationale |
|------|----------|-----------|
| 2026-12-09 | Spec created: part-of-speech highlighting inside Manabi instead of the third-party "Multilanguage Part-of-Speech Highlighter" plugin | That plugin tags the whole vault in one language (mixed German/romaji/Japanese notes get mis-tagged), is editor-only and guesses; Manabi already knows each vocab note's `type` and matches all its forms through the linker |
| 2026-12-09 | Scope: phase 1 colours linker matches by the owning vocab note's `type`; phase 2 (optional, default off) adds ja-compromise as fallback tagger for Japanese-script runs without a vocab note, plus particles | User choice. Phase 2 is gated by an accuracy check on real vault text; if it fails, phase 2 is dropped |
| 2026-12-09 | Out of scope: prefilling new vocab notes via ja-compromise `deconjugate` / `verbClass` / `conjugate` | Separate feature |
| 2026-12-09 | Branch `feat/pos-highlighting` stacked on `feat/linker-ambiguous-targets` (PR #47 open) | Spec 006 builds on the spec 005 linker code (widgets, winning owner) |
| 2026-12-09 | Start with PRD; Standard research mode | User choice (recommended defaults) |
| 2026-12-09 | Phase 2 (ja-compromise fallback tagger) moved out of spec 006 into issue #48 for a later spec | Research: +230–322 KB on a 258 KB `main.js` even when off, and a load-time lookbehind regex would stop the whole plugin on iOS < 16.4. Decide once colouring from own data is in use |
| 2026-12-09 | Ambiguous links: colour only when all vocab targets share one type; otherwise neutral link colour, strip shows each target's type | User choice (recommended) over "winning owner's type": a colour that is wrong for some targets misleads |
| 2026-12-09 | Word type colours on by default | User choice over the recommended "off by default" |
| 2026-12-09 | Default palette from theme variables: verb `--color-blue`, noun `--color-orange`, adjective `--color-purple`, adverb `--color-cyan`, other uncoloured; overridable per type with a colour picker | User choice (recommended); follows light/dark themes, colour-blind safe (Okabe-Ito order, no red/green pair) |
| 2026-12-09 | Type source: the vocab tag `<root>/vocab/<type>` (there is no `type` property) | Research: `vocabTypeOf` in `src/ui/views/shared.ts` already reads it; the linker must also redraw on tag changes (today it only reacts to path/aliases/kind) |
| 2026-12-09 | Opt-out per note via `cssclasses: manabi-plain`; one colour for i- and na-adjectives | User choice (recommended) |
| 2026-12-09 | PRD approved (v1.0, 6 features, 29 ACs) | User approval after review; next phase SDD |
| 2026-12-09 | SDD ADR-1..6 confirmed; default colours = theme colour mixed 60 % with `--text-normal`; PRD AC-3.2 reworded to "derived from the theme's colours" | Plain theme colours miss 4.5:1 (light orange ≈ 3.0, light cyan ≈ 2.3, dark blue ≈ 4.2); the mix gives ≥ 4.8 |
| 2026-12-09 | SDD approved (v1.0, ADR-1..6, 19 system ACs) | User approval after review; next phase decomposition |
| 2026-12-09 | Decomposition tier: Incremental | Classifier recommended Incremental (change_type=feature, 5 Must-Have features, 29 PRD ACs; 1 new component wordType.ts; no parallel markers). Accepted. |
| 2026-12-09 | Model tier: hard | Classifier recommended hard (adr_count=6; no High risks; no new patterns). Accepted. |
| 2026-12-09 | PLAN written: 5 phases (mockup, rules + settings model, linker/rendering/styles, settings section + command, live + docs) | Mirrors spec 005's plan shape; perf run only on the user's go |
| 2026-12-09 | PLAN approved (5 phases, 18 tasks); spec Ready for implementation | User approval; branch pushed without PR while #47 is open (stacked) |
| 2026-12-09 | Implementation started: Standard mode; Phase 1 and Phase 2 in parallel | User choice (recommended); Phase 2 has no UI and does not depend on the mockup |
| 2026-12-09 | Suite baseline: `npm test` at ff198d5 — 184 files, 4557 tests, 0 failing | Suite gate reference for every phase |
| 2026-12-09 | Mockup states approved (T1.2): linker word-types/-ambiguous/-strip/-hover/-plain/-off, settings linking-page-word-types/-off, linking-page-off and -vlinker with the section disabled | User approval; artifact https://claude.ai/artifact/1PR32eiQgekezQ15bdM7D2 (version 1796823907-4294); contract for T3.4, T3.5, T4.2; light/dark checked by the user (no browser in the container) |
| 2026-12-09 | Phase 2 drift resolved by updating the spec: the same word type tagged twice counts once (ADR-5, SDD-18); `WordTypeDisplay` lives in `src/core/linker/wordType.ts`; T3.1 couples `Settings.linker.wordTypes` to it with `satisfies` | User choice (recommended); code unchanged |
| 2026-12-09 | Phases 1 and 2 complete; suite gate at 68510b3: 185 files, 4608 tests, 0 failing (no regression) | Phase validation |
| 2026-12-09 | T3.5 test plan: a text-level CSS test (`test/styles/wordTypeStyles.test.ts`) instead of stylelint only | tdd-guardian required a test written first; computed colours stay a live check in T5.2 |
| 2026-12-09 | Phase 3 complete; suite gate at cf2890b: 186 files, 4664 tests, 0 failing (no regression) | Phase validation; colours not yet seen in a real app (no browser in the container) — T5.2 |
| 2026-12-09 | Phase 3 drift resolved by updating the spec: `linkReadingSection(el, ReadingLinkConfig, ownPath)`, `sameWordTypeDisplay`, `kindLabelOf` and the typed cursor-command menu, CSS text test; plan line references refreshed | User choice (recommended); code unchanged |
| 2026-12-09 | Legend CSS gets scoped to a `mnb-word-type-legend` container in T4.2 | User choice (recommended); unscoped `span[data-mnb-word-type]` could match spans outside Manabi |
| 2026-12-09 | T4.2 colour save debounced (400 ms) instead of saving on the native `change` event | Obsidian typings have no `colorPickerEl`; code review found a save and redraw per `input` event while dragging |
| 2026-12-09 | Phase 4 drift: colour picker accessible name and the read-only guard of the toggle command fixed in code; render rows, probe and debounce written into the SDD; picker start colour checked live in T5.1 | User choice (recommended) |
| 2026-12-09 | Phase 4 complete; suite gate at d8ff97b: 187 files, 4711 tests, 0 failing (no regression) | Phase validation |
| 2026-12-09 | Phase 5 drift: theme fallback wording in PRD, SDD-9, ADR-3 and T5.2 changed to the link colour mixed 60 % with the text colour (code unchanged); live checks for underline colour/shape (SDD-3) and hover colour (SDD-4) added; docs name excluded folders; spec 006 AC id removed from a unit test title | User choice (recommended), before the host live run |
| 2026-12-09 | ADR-6 deviation: Obsidian shows a tooltip for aria-label on Mod-hover in Live Preview (host live run); word type moves to aria-description, aria-label back to spec 005 | User choice (recommended) |
| 2026-12-10 | Default word type colours mix the theme colour 50 % (was 60 %) with the text colour | Host live run: adverb 4.14:1 on a light callout; user choice (recommended), one rule for all types |
| 2026-12-10 | Settings colour picker reads the theme colour again each animation frame until the row is attached, at most 60 frames; the render item cancels a pending retry (b383c30) | Host live run: Obsidian 1.15.0 attaches a rendered row some frames later, so the first read found no computed colour |
| 2026-12-10 | Obsidian's `ColorComponent.setValue` fires `onChange`: a `showing` guard skips the save, so showing a colour never saves it (9feaa44) | Host live run found theme colours saved into the settings on opening the settings tab |
| 2026-12-10 | Linker `patchGeneration` applies removed → changed → added, so a note deleted and re-created at the same path stays linked (6cf0d8f) | Pre-existing spec 005 bug found by the screenshot run |
| 2026-12-10 | Bundle growth 5,249 B (263,388 vs 258,139 B) accepted over the < 5 KB target | User choice; the overrun comes from the live-run fixes |
| 2026-12-10 | Perf run skipped at T5.4 | User choice: word types add one attribute and a map lookup per link; recolour measured live at 153 ms in Live Preview and 623 ms in Reading view (incl. the 400 ms debounce) |
| 2026-12-10 | Implementation complete | Branch feat/pos-highlighting (stacked on #47, merged): word type colours in Live Preview and Reading view, Linking settings, toggle command, manabi-plain, aria-description; host live run 88/88, screenshots 173/173, 4760 unit tests; bundle 263,388 B; PR pending |

## Context

Phase 2 (tagger) lives in issue #48 with the full measurements; spec 006 covers colouring from own vocab notes only.

Quick check of ja-compromise 0.3.0 on textbook sentences (2026-12-09): Japanese-script text is tagged well (conjugated verbs as one term, particles with sub-types: case, topic, sentence-final, …); errors on unknown words (見 in 見に行きました tagged Noun); romaji is tagged Noun throughout and must be excluded. Bundle cost about 270 KB minified; the plugin review forbids dynamic `import()`, so the tagger ships to every user.

---
*This file is managed by the xdd-meta skill.*
