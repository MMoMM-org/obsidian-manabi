---
title: "Word type colours: colour automatically linked words by the vocab note's word type"
status: approved
version: "1.0"
---

# Product Requirements Document

## Validation Checklist

### CRITICAL GATES (Must Pass)

- [x] All required sections are complete
- [x] No [NEEDS CLARIFICATION] markers remain
- [x] Problem statement is specific and measurable
- [x] Every feature has testable acceptance criteria (Gherkin format)
- [x] No contradictions between sections

### QUALITY CHECKS (Should Pass)

- [x] Problem is validated by evidence (not assumptions)
- [x] Context → Problem → Solution flow makes sense
- [x] Every persona has at least one user journey
- [x] All MoSCoW categories addressed (Must/Should/Could/Won't)
- [x] Every metric has corresponding tracking events
- [x] No feature redundancy (check for duplicates)
- [x] No technical implementation details included
- [x] A new team member could understand this PRD

---

## Output Schema

### PRD Status Report

| Field | Type | Required | Description |
|-------|------|----------|-------------|
| specId | string | Yes | Spec identifier (NNN-name format) |
| title | string | Yes | Feature title |
| status | enum: `DRAFT`, `IN_REVIEW`, `COMPLETE` | Yes | Document readiness |
| sections | SectionStatus[] | Yes | Status of each PRD section |
| clarificationsRemaining | number | Yes | Count of `[NEEDS CLARIFICATION]` markers |
| acceptanceCriteria | number | Yes | Total testable acceptance criteria defined |
| openQuestions | string[] | No | Unresolved items requiring stakeholder input |

### SectionStatus

| Field | Type | Required | Description |
|-------|------|----------|-------------|
| name | string | Yes | Section name |
| status | enum: `COMPLETE`, `NEEDS_CLARIFICATION`, `IN_PROGRESS` | Yes | Current state |
| detail | string | No | What clarification is needed or what's in progress |

---

## Product Overview

### Vision

While reading any note, a learner sees at a glance which of the linked Japanese words are verbs, nouns, adjectives or adverbs, taken from their own vocab notes, so sentence structure becomes visible without opening a single note.

### Problem Statement

Manabi already links every word that has a vocab note, including readings, kanji forms and conjugated forms (spec 001, Feature 10). All these links look the same: the reader cannot tell a verb from a noun without hovering or opening the note, although every vocab note already records its word type.

The only alternative today is a third-party part-of-speech plugin ("Multilanguage Part-of-Speech Highlighter", a fork of nl-syntax-highlighting). A code review (2026-12-09) showed that it does not fit Manabi notes:

- it analyses the whole vault in **one** language, so in notes that mix Japanese, German or English and romaji, two of the three are mis-tagged;
- its Japanese tagger is rule-based and guesses (e.g. 見 in 見に行きました is tagged as a noun); words the learner has classified are not used;
- it colours only in the editor, not in Reading view;
- it adds a second text analysis on every visible line on top of Manabi's linker.

Without a solution, learners either do without word type cues or install a plugin that colours their notes partly wrong.

### Value Proposition

- **Correct by construction:** the colour comes from the learner's own vocab note, not from a guess; conjugated forms (食べます, 食べて) carry the colour of their dictionary form because the linker already matches them.
- **Mixed-language safe:** only linked Japanese words are coloured; German, English and romaji text stays untouched.
- **Everywhere Manabi links:** Live Preview and Reading view, desktop and mobile.
- **No extra cost:** the words are already found by the linker; colouring adds no second analysis of the text.
- **Theme-friendly:** colours follow the user's theme in light and dark mode and can be changed per word type.

## User Personas

### Primary Persona: Reading learner

- **Demographics:** adult learner of Japanese, any age; uses Obsidian on desktop and often on a phone or tablet; reads textbook chapters, example sentences and own notes; not a developer.
- **Goals:** understand the structure of a Japanese sentence quickly (which word is the verb, which are nouns and adjectives) and connect it with the vocab already learned.
- **Pain Points:** all automatic links look the same; finding the verb in a long sentence means hovering word by word; part-of-speech plugins colour German and romaji text wrongly.

### Secondary Personas

#### Vault curator

- **Demographics:** the same learner in maintenance mode: adjusts settings, organizes notes, fixes vocab data; may use themes or CSS snippets.
- **Goals:** choose colours that suit the theme, switch colours off for notes where they distract (e.g. exam sheets, overviews), and correct a wrong word type so the colour changes everywhere.
- **Pain Points:** fixed colours that clash with the theme or have low contrast; no way to switch colours off for a single note; changes to a vocab note that do not show up until reload.

## User Journey Maps

### Primary User Journey: Read a note with word type colours

1. **Awareness:** after updating Manabi, linked Japanese words in the learner's notes are coloured; verbs stand out in blue.
2. **Consideration:** the learner compares with other tools they know (iA Writer, part-of-speech plugins, LingQ): those guess or colour learning status; here the colour matches their own vocab classification.
3. **Adoption:** the learner hovers or long-presses a coloured word and sees its word type in the target strip (ambiguous words) or reads it from the colour legend in the settings.
4. **Usage:** while reading a chapter, the learner spots verbs and adjectives by colour, follows links as before, and notices uncoloured links (kanji, grammar, words whose vocab notes disagree on the word type).
5. **Retention:** every new vocab note adds colour to existing notes without any extra step; the colours grow with the vocabulary.

### Secondary User Journeys

#### Adjust colours and scope (vault curator)

1. Opens Manabi settings → Linking page and finds the "Word type colours" section.
2. Turns a single word type off (e.g. nouns, because too many words are coloured) or picks another colour; the change shows in open notes without reload.
3. Resets a colour to the theme colour with one click.
4. Adds `manabi-plain` to the `cssclasses` of an exam sheet note; that note shows links without colours.
5. Toggles all colours off and on with a command (assignable to a hotkey) while reading.

#### Correct a word type (vault curator)

1. Notices a word coloured as a noun that is a verb.
2. Opens its vocab note via the link and changes the word type in Manabi's form.
3. Returns to the reading note; the word and all its forms now show the verb colour, without reload.

## Feature Requirements

### Must Have Features

#### Feature 1: Colour linked words by word type

- **User Story:** As a reading learner, I want automatically linked words coloured by the word type of their vocab note so that I can see sentence structure at a glance.
- **Acceptance Criteria (Gherkin Format):**
  - [ ] AC-1.1: Given word type colours are on and a word is automatically linked to exactly one vocab note of type verb, When the note is shown in Live Preview or Reading view, Then the word is shown in the verb colour; the same holds for noun, adjective and adverb with their colours.
  - [ ] AC-1.2: Given a word is linked to a vocab note of type "other" or without a word type, When it is shown, Then it keeps the normal link colour.
  - [ ] AC-1.3: Given a word is linked to a kanji or grammar note only, When it is shown, Then it keeps the normal link colour.
  - [ ] AC-1.4: Given a conjugated form, reading or kanji form of a vocab note is automatically linked (e.g. 食べます for 食べる), When it is shown, Then it gets the colour of that vocab note's word type.
  - [ ] AC-1.5: Given a word is coloured, When it is shown, Then its underline keeps its shape (dotted for one target, double for several targets) and takes the word's colour.
  - [ ] AC-1.6: Given the mouse is over a coloured word, When it hovers, Then the word stays recognisably in its word type colour (a hover variant of that colour, not the generic link hover colour).
  - [ ] AC-1.7: Given text that is not automatically linked (unlinked Japanese, German, English, romaji, hand-made links, code, frontmatter), When it is shown, Then it is not coloured by this feature.
  - [ ] AC-1.8: Given automatic linking is off (including its default "off" while the Virtual Linker plugin is enabled, spec 001 AC-10.6) or the note is in an excluded folder, When the note is shown, Then no word type colour is shown.

#### Feature 2: Words with several targets

- **User Story:** As a reading learner, I want a word with several targets coloured only when the colour is true for all of them so that the colour never misleads me.
- **Acceptance Criteria (Gherkin Format):**
  - [ ] AC-2.1: Given a word is linked to several vocab notes that all have the same word type, When it is shown, Then it is shown in that word type's colour.
  - [ ] AC-2.2: Given a word is linked to several vocab notes with different word types, When it is shown, Then it keeps the normal link colour.
  - [ ] AC-2.3: Given a word is linked to vocab notes of one word type and to kanji or grammar notes, When it is shown, Then it is shown in the vocab notes' word type colour (kanji and grammar notes have no word type and do not count).
  - [ ] AC-2.4: Given the target strip of a word with several targets is open, When it is shown, Then every vocab entry names its word type next to the kind (e.g. "vocab · verb").

#### Feature 3: Word type colour settings

- **User Story:** As a vault curator, I want to switch word type colours on and off, per word type and as a whole, and choose the colours so that they suit my theme and reading habits.
- **Acceptance Criteria (Gherkin Format):**
  - [ ] AC-3.1: Given a fresh install or an update from a version without this feature, When the user opens a note, Then word type colours are on for verb, noun, adjective and adverb.
  - [ ] AC-3.2: Given default settings, When the theme is light or dark, Then verbs use a colour derived from the theme's blue, nouns from its orange, adjectives from its purple and adverbs from its cyan (toned towards the text colour where needed for contrast), and each default colour meets WCAG contrast 4.5:1 against the note background in Obsidian's default light and dark themes.
  - [ ] AC-3.3: Given the Linking settings page, When the user opens it, Then a "Word type colours" section shows a main toggle and, per word type (verb, noun, adjective, adverb), a toggle, a colour picker and a reset button, plus a one-line legend written in the current colours.
  - [ ] AC-3.4: Given the user picks a colour for a word type, When the colour is chosen, Then open notes in Live Preview and Reading view show the new colour without reload, and the colour is kept across restarts.
  - [ ] AC-3.5: Given a word type has a custom colour, When the user clicks its reset button, Then the word type uses the theme colour again.
  - [ ] AC-3.6: Given the user turns off one word type, When notes are shown, Then words of that type keep the normal link colour while other types stay coloured.
  - [ ] AC-3.7: Given the user turns off the main toggle, When notes are shown, Then no word type colour is shown anywhere, and the per-type settings are disabled but keep their values.
  - [ ] AC-3.8: Given automatic linking is off, When the Linking page is shown, Then the word type colour settings are disabled, like the other options that depend on linking.

#### Feature 4: Stay current when vocab data changes

- **User Story:** As a vault curator, I want colours to follow changes to my vocab notes so that a corrected word type shows immediately.
- **Acceptance Criteria (Gherkin Format):**
  - [ ] AC-4.1: Given a note with a coloured word is open, When the word type of its vocab note is changed (through Manabi's form or by editing the note's tags), Then the word shows the new colour in open notes without reload.
  - [ ] AC-4.2: Given a vocab note gets its first word type or loses it, When the change is saved, Then linked words gain or lose the colour accordingly without reload.
  - [ ] AC-4.3: Given a word with several targets, When one target's word type changes so that the targets agree or disagree, Then the word gains or loses the colour according to Feature 2.

#### Feature 5: Accessible word type

- **User Story:** As a reading learner who cannot rely on colour (colour vision deficiency, screen reader), I want the word type available as text so that colour is not the only carrier of the information.
- **Acceptance Criteria (Gherkin Format):**
  - [ ] AC-5.1: Given a coloured word, When a screen reader reads it, Then its accessible description is the word type (e.g. "食べる", described as "verb").
  - [ ] AC-5.2: Given a word with several targets and agreeing word types, When a screen reader reads it, Then its accessible name gives the number of targets and its accessible description the word type (e.g. "さん, 2 targets", described as "noun").
  - [ ] AC-5.3: Given a coloured word on desktop, When the user hovers it, Then Obsidian's page preview behaves as before (no extra tooltip competes with it).

### Should Have Features

#### Feature 6: Toggle command and per-note opt-out

- **User Story:** As a reading learner, I want to switch colours off quickly, for the whole vault or for single notes, so that they do not distract when I do not need them.
- **Acceptance Criteria (Gherkin Format):**
  - [ ] AC-6.1: Given the command palette, When the user runs "Toggle word type colours", Then the main toggle flips, open notes update without reload, and the new state is kept across restarts.
  - [ ] AC-6.2: Given a note has `manabi-plain` in its `cssclasses` property, When it is shown, Then its automatic links have no word type colours while links, underlines and targets stay unchanged.
  - [ ] AC-6.3: Given `manabi-plain` is removed from a note's `cssclasses`, When the note is shown again, Then the colours return.

### Could Have Features

- **Legend in the target strip:** a small colour dot next to the word type in strip entries.
- **Colour in Manabi views:** word type colours in Manabi's own lists and tables of vocab notes (overviews, review lists).

### Won't Have (This Phase)

- **Guessing word types for words without a vocab note** (rule-based tagger such as ja-compromise), including particles: tracked in issue #48 as a later spec.
- **Separate colours for i- and na-adjectives** or verb classes: one colour per word type; the class stays in the vocab note.
- **Colours for kanji and grammar notes**, or new word types (particles, conjunctions, counters) in the vocab form.
- **Background tints or learning-status colours** (LingQ style): colour carries the word type only.
- **Colouring outside automatic links** (hand-made `[[links]]`, plain text).
- **Prefilling vocab notes** (word type, verb class, forms) from a tagger.
- **Telemetry:** Manabi collects no usage data.

## Detailed Feature Specifications

### Feature: Words with several targets (Feature 2) together with live updates (Feature 4)

**Description:** A linked word can have several targets (spec 005): vocab, kanji and grammar notes that share the term. Its colour depends on the word types of all its vocab targets and must change when any of them changes.

**User Flow:**
1. User opens a note with the word さん, which is linked to two vocab notes (both nouns) and one kanji note.
2. System shows さん in the noun colour with a double underline; the screen reader reads the name "さん, 3 targets" and the description "noun".
3. User opens one vocab note and changes its word type to "other".
4. System shows さん in the normal link colour in the open reading note; the strip lists "vocab · noun", "vocab · other" (or no type), "kanji".

**Business Rules:**
- Rule 1: Only vocab targets with a word type of verb, noun, adjective or adverb count as "typed". Kanji and grammar targets and vocab targets of type "other" or without type are "untyped".
- Rule 2: A word is coloured when it has at least one typed target and all typed targets share one word type and that word type is switched on.
- Rule 3: A word with typed targets of different word types is not coloured.
- Rule 4: Untyped targets never prevent colouring (Rule 2 looks at typed targets only).
- Rule 5: Word type colour never changes which note a click opens, the order of targets, or the underline shape.
- Rule 6: Changes to word types, the settings or `cssclasses` show in open notes without reload.

**Edge Cases:**
- A word's only vocab target is the note being viewed (own-note fallback, spec 005) → the colour follows the target that is actually linked; if the word is not linked, it is not coloured.
- A vocab note has two word type tags (hand-edited) → it is treated as without word type (untyped) until corrected.
- The same word type is switched off while words of mixed targets are shown → Rule 2 applies with the switched-off type counted as typed (so a word with a noun and a switched-off verb target is still not coloured).
- Colours in headings, tables and callouts → coloured like other text; contrast inside callouts is part of the contrast check.
- The cursor line in Live Preview → not linked while editing (spec 001), so not coloured; colour returns when the cursor leaves the line.
- A theme without the expected colour variables → the word type falls back to the link colour mixed 50 % with the text colour, never to invisible or unreadable text.
- Notes in Source mode → no automatic links, so no colours.

## Success Metrics

### Key Performance Indicators

Manabi collects no usage data (Won't Have: telemetry). Metrics come from the repository, the performance tests and the author's own vault.

- **Adoption:** colours are on by default; in the author's vault, a sample of 20 study notes shows coloured verbs, nouns, adjectives and adverbs wherever vocab notes with these types exist, and no coloured German, English or romaji text.
- **Engagement:** the author keeps colours on (main toggle) for the 3 months after release and does not install a third-party part-of-speech plugin.
- **Quality:** linker performance stays within spec 001 budgets (Live Preview update at most 4 ms desktop / 8 ms mobile per 50-line viewport) with colours on; no bug issues about wrong or missing colours in the first 3 months; all default colours pass the contrast check.
- **Business Impact:** fewer hover lookups to find the verb of a sentence in the author's study sessions; Manabi covers the use case that motivated the third-party plugin.

### Tracking Requirements

| Event | Properties | Purpose |
|-------|------------|---------|
| Vault sample check after release | notes checked, coloured words, wrongly coloured or uncoloured words, coloured non-Japanese text | Adoption KPI |
| Settings check (monthly, 3 months) | main toggle state, types switched off, custom colours | Engagement KPI |
| Performance test run (on request, never a gate) | viewport update time with colours on and off | Quality KPI |
| Contrast check of default colours | colour, theme (light/dark), background (note, callout), contrast ratio | Quality KPI |
| GitHub issue opened | label, feature (colour, several targets, settings, live update, accessibility, opt-out) | Quality KPI |

---

## Constraints and Assumptions

### Constraints

- Desktop and mobile Obsidian; minimum app version as in the manifest (1.15.0).
- Performance budgets of spec 001 apply unchanged; colouring must not add a second analysis of the note text.
- Behaviour of spec 005 stays: line shape marks the link kind (dotted/double), click and hover behaviour, target order, target strip.
- No file is changed by colouring (spec 001, AC-10.1).
- Existing settings keep working after an update; no manual migration step.
- UI changes (coloured links, strip entries with word type, settings section) are drawn in the clickable mockup of spec 001 (screens `linker` and `settings`) and approved before implementation; the live screenshot test covers the new states.
- Bundle size: no new runtime dependency.

### Assumptions

- Learners record the word type in most vocab notes; notes without it simply stay uncoloured.
- Obsidian's default themes and most community themes provide the colour variables blue, orange, purple and cyan.
- Most linked words have one target; words with several vocab targets of different types are rare.
- Users who dislike the colours find the main toggle or command quickly (the feature is on by default).

## Risks and Mitigations

| Risk | Impact | Likelihood | Mitigation |
|------|--------|------------|------------|
| On-by-default colours surprise or annoy existing users | Medium | Medium | Release note with screenshot; one command and one toggle switch them off; per-note opt-out |
| Low contrast in some themes or inside callouts | Medium | Medium | Theme variables plus contrast check of defaults in light/dark and callouts; per-type colour picker; fallback to link colour |
| Colours look noisy in dense notes | Low | Medium | Per-type toggles (e.g. nouns off); "other" uncoloured by default |
| Colour mistaken for learning status by users of LingQ/Migaku | Low | Low | Legend in settings; word type in the strip and accessible description |
| Word type changes not shown until reload | Medium | Low | Feature 4 acceptance criteria and tests |
| Performance regression in long notes | Medium | Low | Colour is decided per linked word from data the linker already holds; performance test on request |

## Open Questions

- [x] Ambiguous words: colour of the winning target or only when targets agree? → only when targets agree (decision 2026-12-09).
- [x] On or off by default? → on (decision 2026-12-09).
- [x] Theme colours or fixed colours? → theme colours, overridable (decision 2026-12-09).
- [x] i- and na-adjectives distinguished? → no, one colour (decision 2026-12-09).
- [x] Per-note opt-out? → `cssclasses: manabi-plain` (decision 2026-12-09).
- [x] Guessing tagger in this spec? → no, issue #48 (decision 2026-12-09).

---

## Supporting Research

### Competitive Analysis

- **iA Writer:** colours text by part of speech (adjectives, nouns, adverbs, verbs, conjunctions), each type on/off, one toggle shortcut; editor only; guessed by an English-centric tagger.
- **nl-syntax-highlighting / Multilanguage Part-of-Speech Highlighter (Obsidian):** text colour per part of speech with colour pickers and a toggle command; one language for the whole vault; editor only; tagging by the compromise library family, whose authors warn about errors. The Japanese variant (ja-compromise 0.3.0) was measured on 36 beginner sentences: about 98 % correct main class, but romaji and other Latin text is tagged as nouns throughout.
- **Fudoki (Japanese reader):** nouns green, verbs blue, adjectives orange, particles and adverbs in own colours.
- **LingQ:** background tints and underlines show learning status, not part of speech. **Migaku:** colours show pitch accent. Users of these tools may read colour as status or pitch, so text colour (not background) and a legend are used here.
- **Jisho, Yomitan:** show the part of speech as text labels, not colour.
- The only colour most tools share is verb = blue.

### User Research

- Requirement from the author's own use (2026-12-09): wish to use a part-of-speech highlighter with Manabi; review of the third-party plugin found the mixed-language and guessing problems above.
- Manabi vocab notes already store the word type (verb, noun, adjective, adverb, other) and their forms; the linker already matches readings, kanji forms and conjugated forms.

### Market Data

- Part-of-speech colouring is an established writing and reading aid (iA Writer since 2014; several Obsidian community plugins). No published Japanese textbook colour standard was found; a graded-reader study used colour-coding of content words as a reading aid.
- WCAG 2.2: 1.4.1 (colour not the only carrier), 1.4.3 (text contrast 4.5:1), 1.4.11 (non-text contrast 3:1 for the underline).
