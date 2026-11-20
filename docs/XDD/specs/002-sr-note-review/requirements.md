---
title: "Spaced Repetition note review: review tags for Manabi notes"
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
Every vocab, kanji, grammar and personal note a learner creates in Manabi can enter the Spaced Repetition
plugin's **note review** without extra work, sorted by kind, next to the flashcards Manabi already writes.

### Problem Statement
The Spaced Repetition plugin (SR) has two review features: flashcards (single lines inside a note) and note
review (whole notes, re-read on a schedule). SR picks notes for note review by its setting "Tags to review"
(default `#review`). Manabi integrates only flashcards: it writes card lines and the flashcard tag, but never a
review tag. In a Manabi vault the note review queue is therefore always empty (GitHub issue #16).

Evidence: in the author's migrated vault (obsidian-manabi 0.2.0) "Tags to review" was `#fukushuu` and no note
carried it; the demo vault build reset it to `#review`, which no demo note carries either. SR 1.15.4 offers
no way to add the tag: no command or menu item adds it, and reviewing an untagged note only shows "Please tag
the note appropriately for reviewing (in settings)". Today the learner has to type the tag into every note by
hand, and nothing keeps it consistent across kinds.

### Value Proposition
Manabi already knows each note's kind. It can write the review tag at creation, sorted by kind under one
review root, so SR's note review works from the first note on. The same root also forms a single SR deck,
because SR counts sub-tags into the deck of their root. It follows the pattern learners already know from the
flashcard tag: Manabi's own default (`fukushuu`, 復習 "review"), or SR's own setting when Manabi follows SR.

## User Personas

### Primary Persona: Self-studying Japanese learner
- **Demographics:** Adult learner (beginner to intermediate, e.g. Marugoto A1/A2), uses Obsidian on desktop
  and phone, comfortable with plugins and settings but not with editing tags across many notes.
- **Goals:** Re-read vocab, kanji, grammar and own notes on a spaced schedule, not only drill single
  flashcards; see which kind of note is due.
- **Pain Points:** SR's note review stays empty; tagging notes by hand is error-prone (typos, inconsistent
  tags per kind) and easy to forget; SR cannot add the tag.

### Secondary Personas
- **Demo vault visitor:** someone evaluating Manabi through `manabi-demo/`. Goal: see note review working
  out of the box. Pain point today: SR's review pane is empty in the demo.

## User Journey Maps

### Primary User Journey: New notes enter note review
1. **Awareness:** The learner opens SR's review pane or runs "Review a note" and finds no notes, or reads in
   Manabi's settings that notes can be added to note review.
2. **Consideration:** Typing tags by hand versus letting Manabi write them; the learner keeps SR's own
   "Tags to review" or Manabi's default.
3. **Adoption:** Reviews are on by default; the learner checks the Reviews settings (which kinds, which tag).
4. **Usage:** The learner creates a vocab note as usual; it carries the review tag of its kind
   (e.g. `fukushuu/vocab/noun`). After SR's next sync the note shows as "New" in the `#fukushuu` deck.
5. **Retention:** Every further note joins the queue without any extra step; reviews happen in SR.

### Secondary User Journeys
- **Existing note, by hand:** The learner opens an older note (created before this feature or with reviews
  off), runs Manabi's command "Toggle review tag" and the note gets its review tag; running it again removes
  the tag. SR's scheduling data in the note stays untouched.
- **Following SR:** SR's "Tags to review" is `#review`; with "Follow Spaced Repetition" on, new notes get
  `review/vocab/noun` etc., which SR picks up without changing SR's settings.
- **Opting out:** The learner turns reviews off, or off for one kind (e.g. personal notes); new notes of
  that kind get no review tag; existing tags stay.
- **One chapter only:** The learner wants to review just chapter MSA1C01. Notes of that chapter carry
  `fukushuu/chapter/msa1c01`; the learner adds `#fukushuu/chapter/msa1c01` as a second entry to SR's
  "Tags to review" and gets a deck with only that chapter's notes (they stay in the `#fukushuu` deck too).
- **Demo visitor:** opens the demo vault; SR's note review lists the demo notes under `#fukushuu`.

## Feature Requirements

Acceptance criteria are numbered `RV-N.k` (not `AC-N.k`): the traceability gate counts `AC-N.k` in test titles
against spec 001, so this spec's ids must not collide with it.

### Must Have Features

#### Feature 1: Review tag on create
- **User Story:** As a learner, I want new notes to carry a review tag of their kind so that they enter
  SR's note review automatically.
- **Acceptance Criteria (Gherkin Format):**
  - [ ] RV-1.1: Given reviews are enabled and enabled for the note's kind, When a vocab, kanji, grammar or
    personal note is created, Then its tags contain exactly one kind review tag: the review root followed by
    the note's full kind tag path without Manabi's tag root (e.g. `manabi/vocab/noun` →
    `fukushuu/vocab/noun`, `manabi/grammar` → `fukushuu/grammar`, `manabi/note/tips` → `fukushuu/note/tips`).
  - [ ] RV-1.2: Given reviews are disabled, or disabled for the note's kind, When such a note is created,
    Then it gets no review tag.
  - [ ] RV-1.3: Given a collection, book, chapter or exercise note is created, Then it never gets a review
    tag.
  - [ ] RV-1.4: Given a note gets a review tag, Then its other tags (kind, context, flashcard, linker) are
    unchanged and the review tag does not change which kind Manabi recognises the note as.
  - [ ] RV-1.5: Given the Spaced Repetition plugin is missing or disabled, When a note is created with
    reviews enabled, Then the review tag is still written, so the note works as soon as SR is installed.
  - [ ] RV-1.6: Given a note that gets a kind review tag belongs to one or more chapters (it carries their
    chapter tags), Then it also gets one chapter review tag per chapter, `<root>/chapter/<chapter code>`
    (e.g. `fukushuu/chapter/msa1c01`); a note of no chapter gets none.

#### Feature 2: Review settings
- **User Story:** As a learner, I want to switch reviews on or off, per kind, and choose the review tag so
  that only the notes I want are reviewed under a tag SR knows.
- **Acceptance Criteria (Gherkin Format):**
  - [ ] RV-2.1: Given a new vault, Then reviews are on, on for vocab, kanji, grammar and personal notes,
    and the review tag is `fukushuu`.
  - [ ] RV-2.2: Given "Follow Spaced Repetition" is on and SR is enabled with at least one "Tags to review"
    entry, Then the review root is SR's first entry without `#`, the review tag field is disabled, and the
    settings show which root is in use and where it comes from.
  - [ ] RV-2.3: Given "Follow Spaced Repetition" is off, SR is missing, or SR has no "Tags to review"
    entry, Then Manabi's own review tag is used and the settings say so.
  - [ ] RV-2.4: Given the user enters a review tag with spaces, `#`, a leading or trailing `/` or nothing,
    Then it is rejected with a message and the previous value stays.
  - [ ] RV-2.5: Given the review settings or the review root change, Then only notes created afterwards are
    affected; existing notes keep their tags.
  - [ ] RV-2.6: Given the Manabi settings search, When the user searches for "review", Then the review
    settings are found.

#### Feature 3: Toggle review tag command
- **User Story:** As a learner, I want a command that adds or removes the review tag on the open note so
  that older notes can join or leave note review without editing tags.
- **Acceptance Criteria (Gherkin Format):**
  - [ ] RV-3.1: Given the active note is a vocab, kanji, grammar or personal note without a review tag, When
    the user runs "Toggle review tag", Then the note gets the review tags of RV-1.1 and RV-1.6 and a notice
    names them.
  - [ ] RV-3.2: Given the active note carries a tag under the current review root (the root itself or a
    sub-tag), When the user runs the command, Then every such tag is removed, a notice says so, and SR's
    scheduling properties (`sr-due`, `sr-interval`, `sr-ease`) and all other tags and content stay unchanged.
  - [ ] RV-3.3: Given no note is active, or the active note is not one of those four kinds, Then the command
    is not offered (command palette check).
  - [ ] RV-3.4: Given reviews are disabled in Manabi, Then the command is not offered; given only the
    note's kind is disabled, Then the command still works (the per-kind switch governs creation only).
  - [ ] RV-3.5: Given the note's frontmatter cannot be written (e.g. invalid YAML), Then the note is not
    changed and a notice explains why.

#### Feature 4: Demo vault with working note review
- **User Story:** As a demo visitor, I want SR's note review to list the demo notes so that I see the
  feature working.
- **Acceptance Criteria (Gherkin Format):**
  - [ ] RV-4.1: Given the demo vault is built, Then every vocab, kanji, grammar and personal demo note
    carries its kind review tag under `fukushuu`, plus a chapter review tag per chapter it belongs to, and no
    other demo note carries a review tag.
  - [ ] RV-4.2: Given the demo vault's SR settings, Then "Tags to review" is exactly `#fukushuu`, matching
    the notes; a rebuild without source changes gives the same files.

### Should Have Features

#### Feature 5: Review tags follow changes on edit
- **User Story:** As a learner, I want the review tags to follow when I change a note's kind tag or chapters
  in Manabi's edit form (e.g. a vocab's type from noun to verb) so that the note stays in the right review
  groups.
- **Acceptance Criteria (Gherkin Format):**
  - [ ] RV-5.1: Given a note carries a review tag under the current root, When its kind tag or its chapters
    change through Manabi's edit form, Then its review tags are replaced by the ones for the new kind tag and
    chapters.
  - [ ] RV-5.2: Given a note has no review tag, When it is edited, Then no review tag is added (only the
    command adds it to existing notes).

### Could Have Features
- A bulk command that adds the review tag to all existing notes of the enabled kinds, with a preview and a
  count before writing (useful after the author vault's migration).

### Won't Have (This Phase)
- Reviewing inside Manabi, scheduling, or writing `sr-*` properties: SR does the review.
- Changing SR's own settings from Manabi (e.g. adding `#fukushuu` or a chapter deck to SR's "Tags to
  review"); Manabi only reads them.
- Review tags for books (`<root>/book/<code>`): a chapter covers the use case "review only chapter x"; books
  can follow later.
- Renaming review tags on existing notes when the review root changes.
- Review tags for collections, books, chapters and exercises.
- Other review plugins (spec 001: SR is the only review plugin in the MVP).
- The migration of the author's vault (a script in manabi-privat; it may reuse this feature's rules).

## Detailed Feature Specifications

### Feature: Review tag on create (with settings and following SR)
**Description:** When Manabi creates a note of a reviewable kind, it decides whether the note gets a review
tag and which one, from Manabi's review settings and, when followed, SR's "Tags to review".

**User Flow:**
1. User opens a creation form (e.g. New vocab) and fills it in.
2. System determines the review root: SR's first "Tags to review" entry when followed and present, else
   Manabi's review tag.
3. User creates the note.
4. System writes the note with its usual tags plus the kind review tag `<root>/<kind tag without Manabi's
   root>` and one chapter review tag `<root>/chapter/<code>` per chapter of the note, when reviews and the kind
   are enabled.
5. SR lists the note as "New" in the deck of the root after its next sync (start, "Review a note", status bar
   click).

**Business Rules:**
- Rule 1: Reviewable kinds are vocab, kanji, grammar and personal notes; each has its own switch.
- Rule 2: The kind review tag mirrors the note's full kind tag path below the review root (one per note);
  each chapter tag of the note adds `<root>/chapter/<code>`. All review tags sit below one root, so SR
  counts the note once into the root's deck, and once into each chapter deck the learner sets up in SR.
- Rule 3: The review root is SR's first "Tags to review" entry (without `#`) when "Follow Spaced
  Repetition" is on and SR is enabled with an entry; otherwise Manabi's review tag (default `fukushuu`).
  "Follow Spaced Repetition" is the same switch as for flashcards.
- Rule 4: A review tag is valid when it is non-empty and has no spaces, no `#` and no leading or trailing `/`
  (a nested root such as `study/review` is allowed).
- Rule 5: Settings changes never rewrite existing notes.
- Rule 6: The review tag never affects how Manabi classifies a note, its views or its automatic links.

**Edge Cases:**
- SR's first "Tags to review" entry is empty or only `#` → treated as no entry; Manabi's tag is used.
- SR's entry is nested (`#study/review`) → root `study/review`, tags `study/review/vocab/noun`.
- The review root equals Manabi's tag root (`manabi`) → rejected in Manabi's field; when it comes from SR,
  Manabi's own tag is used instead and the settings say why (it would collide with kind classification).
- The review root equals the flashcard tag → allowed (SR permits it), tags stay distinct by the kind suffix.
- A note already carries an exact review tag (e.g. from a template) → it is not duplicated.
- A chapter code changes after creation (chapter renamed) → existing chapter review tags stay, like the
  chapter tags themselves (Rule 5).
- SR is disabled after notes were tagged → tags stay; SR finds them again when re-enabled.

## Success Metrics

### Key Performance Indicators
Manabi has no telemetry (it sends no data); success is checked in test vaults and the demo vault.

- **Adoption:** In a fresh vault with SR enabled, 100% of new vocab, kanji, grammar and personal notes
  appear in SR's note review after one sync.
- **Engagement:** The demo vault's SR note review lists all reviewable demo notes (currently 0).
- **Quality:** 0 notes with a review tag of the wrong kind or a duplicate review tag in the test suites and
  the demo build; 0 changed `sr-*` values after the toggle command.
- **Business Impact:** Issue #16 closed; the author vault's note review usable after the migration.

### Tracking Requirements

| Event | Properties | Purpose |
|-------|------------|---------|
| Demo build report | count of notes with a review tag per kind, SR "Tags to review" value | Verifies RV-4.1/4.2 on every build |
| Automated tests (create, command, settings) | expected tags per kind and setting state | Verifies Features 1–3 and 5 |
| Live check in real Obsidian with SR | note shows in SR's queue after sync | Verifies the end-to-end journey |

---

## Constraints and Assumptions

### Constraints
- Manabi sends no data and reads SR only through its stored settings; SR stays optional (spec 001).
- Desktop and mobile; settings in Obsidian's declarative settings (minAppVersion 1.15.0).
- UI text in sentence case; the settings mockup is approved before implementation.
- SR 1.15.4 behaviour: tags from frontmatter and body count; sub-tags count into the root's deck;
  matching is case-sensitive; the queue refreshes only on SR's sync.

### Assumptions
- Learners who use note review want all reviewable kinds in one SR deck, split by sub-tags (user decision).
- Reviews on by default is acceptable even for learners without SR: the extra tag does no harm (user
  decision).
- Chapter decks are set up by the learner in SR (one "Tags to review" entry per chapter); Manabi only writes
  the tags.

## Risks and Mitigations

| Risk | Impact | Likelihood | Mitigation |
|------|--------|------------|------------|
| Extra tags clutter the tag pane for learners who do not use note review | Low | Medium | One switch turns reviews off; tags sit under one root |
| SR changes its tag matching in a later version | Medium | Low | Rules depend only on documented tag selection; live check in the release checklist |
| The review root collides with Manabi's tag root and breaks classification | High | Low | Rejected in the field; SR's value ignored with a message (edge case) |
| Learner expects the queue to update instantly | Low | High | Notice and settings text mention SR's sync (status bar click) |

## Open Questions

- [x] Should Manabi add its own command? → Yes, a toggle command (user, 2026-11-20).
- [x] Default for reviews? → On (user, 2026-11-20).
- [x] Derivation? → Full kind tag path, plus one tag per chapter (user, 2026-11-20).

---

## Supporting Research

### Competitive Analysis
- Spaced Repetition 1.15.4 itself: note review by tags, no command to add a tag (source at tag 1.15.4,
  `command-manager.ts`, `data-manager.ts`); it can remove the tags with "Delete note scheduling data".
- Manabi's own flashcard tag (`ankikaado`, follows SR's first flashcard tag) is the model for this feature.

### User Research
- Author vault (manabi-privat, 2026-11-19): SR's "Tags to review" set to `#fukushuu`, 0 notes tagged.
- User decisions of 2026-11-20 (spec README, Decisions Log).

### Market Data
- Not applicable (community plugin, no market data collected).
