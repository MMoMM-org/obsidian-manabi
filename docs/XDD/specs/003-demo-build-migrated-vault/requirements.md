---
title: "Demo vault build from the migrated vault"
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
The public demo vault shows Manabi with the author's real study notes and keeps doing so: a note the author
tags `manabi/demo` in the study vault reaches the demo with the next `npm run demo:build`, and nothing private
reaches it.

### Problem Statement
The demo build (`npm run demo:build`) reads the author's study vault, picks the notes tagged `kinko/demo` and
converts them from the vault's old format into Manabi's. On 2026-11-26 the study vault was migrated to Manabi's
format (manabi-privat PR #2), and the migration dropped `kinko/demo`. Before the migration 137 notes carried it;
now none does, so a build from the default source has nothing to convert. The committed `manabi-demo/` is
unaffected, but it can no longer be rebuilt, and the CLAUDE.md rule says notes reach it only through the build.

The author has tagged the demo notes `manabi/demo` instead (136 notes, manabi-privat `b865043`). The build does
not know this tag, and its conversion expects the old format, which no longer exists.

The conversion also carried the demo's privacy: it rebuilt each note's properties from a fixed list, so an
unknown or personal property never reached the demo. A note in Manabi's format needs no conversion. Copied
as it is, it would bring along whatever it carries, and no check today notices a property, tag or text that
should not be public.

The migrated notes still carry what the old build removed: `banner` properties of eight notes (book-cover
scans), links to five PDFs, two links to notes outside the demo, about nine links to notes that do not exist,
and the collection tag `#manabi/collection/particles` in six grammar notes whose collection note is not in the
demo.

Separately, the author's vault dropped Iconic, Supercharged Links, Folder Notes and Custom File Explorer
Sorting; the demo still ships Iconic and Supercharged Links.

### Value Proposition
One tag in the study vault decides what is public; the build copies those notes faithfully, removes what must
not ship, and refuses to write a demo vault when a note carries something it does not recognise. The demo stays
current with the author's notes without hand edits, and the demo vault matches the plugin set the author
actually uses.

## User Personas

### Primary Persona: The maintainer
- **Demographics:** the plugin's author; developer; maintains both the private study vault and the public repo.
- **Goals:** refresh the demo vault from the study vault with one command; decide per note what is public by a
  tag; be sure nothing private ships.
- **Pain Points:** the build is broken since the migration; checking 136 notes by hand for private content is
  not feasible; the old conversion code is dead weight that has to be read around.

### Secondary Personas

#### The demo visitor
- **Demographics:** a Japanese learner or Obsidian user evaluating Manabi; opens `manabi-demo/` in Obsidian.
- **Goals:** see Manabi with real notes: vocab, grammar, books and chapters, flashcards, note review.
- **Pain Points:** links that lead nowhere, missing images, plugins that do nothing or are absent from the
  author's own setup.

## User Journey Maps

### Primary User Journey: Refresh the demo vault
1. **Awareness:** the maintainer added or edited notes in the study vault and wants them in the demo.
2. **Consideration:** tag the notes `manabi/demo` in the study vault (in the manabi-privat session); never edit
   `manabi-demo/` by hand.
3. **Adoption:** run `npm run vendor` once, then `npm run demo:build`.
4. **Usage:** the build reports what it copied per kind and what it removed; the maintainer reviews the
   `manabi-demo/` diff and commits it.
5. **Retention:** each later refresh is the same one command.

### Secondary User Journeys

#### The build refuses a note
1. A tagged note carries an unknown property, a foreign tag or a secret-looking text.
2. The build writes nothing and names the note and the finding.
3. The maintainer fixes the note in the study vault (or removes its demo tag) and runs the build again.

#### The visitor explores the demo
1. The visitor opens `manabi-demo/` (or `npm run demo:open`).
2. Every link leads to a note or image in the vault; plain text stands where the source linked to a note,
   PDF or cover that is not shipped.
3. The plugins listed in the demo's README are the ones installed.

## Feature Requirements

### Must Have Features

#### Feature 1: Demo notes selected by `manabi/demo`
- **User Story:** As the maintainer, I want the build to take exactly the notes I tagged `manabi/demo` so that
  one tag in the study vault decides what is public.
- **Acceptance Criteria:**
  - [ ] DB-1.1 Given notes in the source vault whose properties' tags include `manabi/demo`, When the demo is
    built, Then each of them is written at the same path in the demo vault
  - [ ] DB-1.2 Given a note without `manabi/demo` (including one tagged `kinko/demo`), When the demo is built,
    Then it is not written, and links to it are handled as links to a note outside the demo (DB-3.2)
  - [ ] DB-1.3 Given a note tagged `manabi/demo` below `サポート - (Support)/` outside its documentation folder,
    When the demo is built, Then it is not written and the report counts it as excluded; a tagged note in the
    documentation folder is written, unless a repo-authored note has its name (the repo's wins, counted)
    (amended 2026-11-27)
  - [ ] DB-1.4 Given a written note, When the demo is built, Then it does not contain `manabi/demo`, neither in
    its properties nor in its text
  - [ ] DB-1.5 Given the demo vault about to be written, When a note in it is neither a selected note nor one
    the repo provides (home note, templates, documentation notes, README, notices), Then the build writes
    nothing and names the note

#### Feature 2: Notes copied as they are
- **User Story:** As the maintainer, I want the selected notes copied faithfully so that the demo shows my notes
  as Manabi wrote them.
- **Acceptance Criteria:**
  - [ ] DB-2.1 Given a selected note, When the demo is built, Then its properties keep their values and order,
    and its text keeps its sections, flashcard line, Manabi code blocks, review and flashcard tags, except for
    the removals of Feature 3
  - [ ] DB-2.2 Given selected notes of every kind (vocab, kanji, grammar, collection, book, chapter, exercise,
    note), When the demo is built, Then each is copied by the same rules, and the report shows the number of
    notes per kind

#### Feature 3: What does not ship is removed
- **User Story:** As the maintainer, I want the build to remove what must not be public or would not work so that
  the demo has no covers, no PDFs and no dead links.
- **Acceptance Criteria:**
  - [ ] DB-3.1 Given a selected note with `banner` or `banner-*` properties, When the demo is built, Then the
    written note has none of them
  - [ ] DB-3.2 Given a link to a note that is not in the demo vault (not selected, or not existing), When the
    demo is built, Then the link becomes its display text, and an embed of such a note is removed
  - [ ] DB-3.3 Given a link or embed of a PDF or another non-image attachment, When the demo is built, Then it is
    removed, and a line left with only its label is removed too
  - [ ] DB-3.4 Given image links and embeds, When the demo is built, Then only images a written note uses are
    copied, never one below a banner or cover folder or on the deny list, and links to images that are not
    copied are removed
  - [ ] DB-3.5 Given a book, chapter or collection tag whose note is not in the demo vault (e.g.
    `#manabi/collection/particles`), When the demo is built, Then the tag is removed from the note's
    properties and text
  - [ ] DB-3.6 Given Spaced Repetition review data in a note (`<!--SR:…-->` comments, `sr-*` properties), When
    the demo is built, Then it is removed, so the demo starts without review history
  - [ ] DB-3.7 Given the build ran, When the report is printed, Then it counts each kind of removal

#### Feature 4: Strict properties and tags
- **User Story:** As the maintainer, I want the build to refuse properties and tags it does not know so that a
  personal property or tag can never reach the public demo unnoticed.
- **Acceptance Criteria:**
  - [ ] DB-4.1 Given a selected note with a property that is not part of Manabi's note format for its kind
    (after the removals of DB-3.1 and DB-3.6), When the demo is built, Then the build writes nothing and names
    the note and the property
  - [ ] DB-4.2 Given a selected note with a tag that Manabi does not write (outside the tag root, the review
    root, the flashcard tag and Manabi's other own tags), When the demo is built, Then the build writes nothing
    and names the note and the tag
  - [ ] DB-4.3 Given a selected note that Manabi does not recognise as any kind, When the demo is built, Then
    the build writes nothing and names the note; a plain note (no property but `tags`, no tag besides
    `manabi/demo`) is copied instead (amended 2026-11-27)

#### Feature 5: Content scan of notes
- **User Story:** As the maintainer, I want every demo note scanned for secret-looking text so that a pasted
  token, e-mail address or local path stops the build.
- **Acceptance Criteria:**
  - [ ] DB-5.1 Given a written note whose text or properties contain an e-mail address, an absolute local path,
    a `file://` link or a token shape (the same rules as for the vault's settings files), outside code blocks
    and inline code, When the demo is built, Then the build writes nothing and names the note and the finding
  - [ ] DB-5.2 Given the current 136 demo notes of the study vault, When the demo is built, Then the scan finds
    nothing (no false positives on Japanese text, readings, URLs to web pages or Manabi code blocks; a long hex
    string in a web page's path is no finding, amended 2026-11-27)

#### Feature 6: The demo's plugins follow the author's vault
- **User Story:** As the maintainer, I want the demo to ship only plugins I still use so that the demo shows the
  setup I recommend.
- **Acceptance Criteria:**
  - [ ] DB-6.1 Given the demo is built, When the demo vault is inspected, Then it contains no Iconic and no
    Supercharged Links (plugin files, settings, snippet, entries in the enabled plugins, licence notices)
  - [ ] DB-6.2 Given the build's list of plugins it may take from the source vault, When it is inspected, Then
    Iconic, Supercharged Links, Folder Notes and Custom File Explorer Sorting are not on it
  - [ ] DB-6.3 Given the repo README and `scripts/README.md`, When they describe the demo vault, Then they list
    only the plugins the demo ships

#### Feature 7: One build path
- **User Story:** As the maintainer, I want the old-format conversion gone so that the build has one path and
  no dead code.
- **Acceptance Criteria:**
  - [ ] DB-7.1 Given the build, When it runs, Then it has no conversion from the old format and no options that
    only the one-off migration used; `scripts/README.md` describes the copy build, not the old mapping
  - [ ] DB-7.2 Given `npm run demo:build` with the default source (the migrated study vault), When it runs, Then
    it writes a demo vault without problems and with the selected notes of the study vault
  - [ ] DB-7.3 Given the build's test vault, When it is in Manabi's format with `manabi/demo`, Then it covers each
    removal and refusal of Features 1, 3, 4 and 5 with a decoy (a note outside the demo, a cover, a PDF, a
    foreign property and tag, a secret-looking text, review data)

### Should Have Features

#### Feature 8: Repeatable output
- **User Story:** As the maintainer, I want two builds from the same source to produce the same files so that
  the `manabi-demo/` diff shows only real changes.
- **Acceptance Criteria:**
  - [ ] DB-8.1 Given the same source vault, When the demo is built twice (also with the notes read in a
    different order), Then every written file and copied image is identical byte for byte

### Could Have Features
- A list of plugin ids that never ship (Iconic, Supercharged Links, Folder Notes, Custom File Explorer Sorting,
  Virtual Linker), checked next to the existing Translate guard, so a plugin dropped from the demo cannot return
  by an allowlist edit.

### Won't Have (This Phase)
- Shipping PDFs, book covers or other attachments the old build did not ship.
- Stubs for missing notes (e.g. `Te-Form`); such links become text (DB-3.2).
- Changes to the study vault: tags are set in the manabi-privat session.
- Taking more `.obsidian` settings from the study vault than today (the demo's `.obsidian` is still assembled
  from the allowlist; e.g. Orbital is not added).
- Editing `manabi-demo/` by hand.
- Keeping the old conversion for a second migration run.

## Detailed Feature Specifications

### Feature: Strict properties and tags (Feature 4)
**Description:** A selected note may carry only what Manabi's note format allows for its kind. Anything else
stops the build, so the maintainer either removes it in the study vault or the rule is extended on purpose.

**User Flow:**
1. Maintainer runs `npm run demo:build`.
2. System selects the notes (Feature 1), applies the removals (Feature 3), then checks every note's properties
   and tags.
3. On a finding, System prints each note with its unknown properties and tags, and writes nothing.
4. Maintainer fixes the note in the study vault and runs the build again.

**Business Rules:**
- Rule 1: Allowed properties are those Manabi writes for the note's kind (its fields and system properties,
  `tags`, `aliases`, `created`, `description`), plus what Manabi copies from a book (`copyBookProperties`) only
  where Feature 3 does not remove it.
- Rule 2: Allowed tags are those under Manabi's tag root (kind, book, chapter and collection tags), under the
  review root, the flashcard tag, and tags Manabi itself writes for a kind (e.g. `linker-include`).
- Rule 3: Removals (Feature 3) run before the check: a `banner` property is removed, not refused.
- Rule 4: All findings of one build are reported together, not only the first.

**Edge Cases:**
- A property with an empty value that Manabi's template writes → allowed.
- A tag written inline in the text instead of the properties → checked like a property tag.
- A note still in the old format (old property names such as `BookCode`, old tags such as `nihongo/…`) → refused
  by DB-4.1 / DB-4.2, so the old format needs no rule of its own.
- A note of a kind the demo has no note of yet (kanji, exercise) → checked by the same rules (DB-2.2).

## Success Metrics

### Key Performance Indicators

- **Adoption:** `npm run demo:build` from the default source succeeds and writes the 136 selected notes plus the
  repo-provided notes.
- **Engagement:** each later refresh needs no change to the build, only tags in the study vault.
- **Quality:** zero guard findings on the current study vault; every decoy of the test vault is removed or
  refused; the rebuilt `manabi-demo/` differs from the committed one only where the notes or the plugin set
  changed.
- **Business Impact:** the demo vault can be shipped with the plugin's publication (roadmap 6) without a
  manual privacy review of each note.

### Tracking Requirements

| Event | Properties | Purpose |
|-------|------------|---------|
| Build report: notes per kind | count per Manabi kind | DB-2.2, adoption |
| Build report: removals | count per removal kind (banner, link to text, embed, PDF, image, stale tag, review data) | DB-3.7, quality |
| Build report: excluded support notes | count | DB-1.3 |
| Build refusal | note path, finding (property, tag, content, unselected note) | DB-1.5, DB-4, DB-5 |

---

## Constraints and Assumptions

### Constraints
- `manabi-demo/` is written only by `npm run demo:build` (CLAUDE.md).
- The Translate plugin's folder of the study vault is never read or copied (it holds a live DeepL key).
- The source vault is mounted read-only in the container; the build never writes to it.
- The build runs offline except `npm run vendor`; CI runs the build's tests without the study vault.
- Notebook Navigator stays a pinned, checksum-checked release.

### Assumptions
- The study vault's notes are in Manabi 0.4.1's format and the demo notes carry `manabi/demo` as a property tag.
- The demo keeps the plugins it ships today except Iconic and Supercharged Links.
- The repo-provided notes (home note, templates, documentation notes, romaji table) stay as they are.

## Risks and Mitigations

| Risk | Impact | Likelihood | Mitigation |
|------|--------|------------|------------|
| A private property or text ships with a copied note | High | Medium | Strict properties and tags (Feature 4), content scan (Feature 5), selection guard (DB-1.5) |
| The content scan refuses ordinary notes | Medium | Medium | DB-5.2 on the real 136 notes before merging |
| A later Manabi version adds a property the strict check does not know | Low | Medium | The allowed properties come from Manabi's own note format, not a hand list |
| The test vault no longer matches the study vault | Medium | Low | Test vault rewritten in Manabi's format with decoys (DB-7.3); the build is run on the real vault before merging |

## Open Questions

- [x] Source of the build → the migrated study vault, notes tagged `manabi/demo` (user, 2026-11-27).
- [x] Plugins → follow the study vault (user, 2026-11-27).
- [x] Properties → strict, unknown fails (user, 2026-11-27).
- [x] Stale book/chapter/collection tags → removed (user, 2026-11-27).
- [x] Old conversion and migration test → removed (user, 2026-11-27).
- [x] Content scan of notes → yes (user, 2026-11-27).

---

## Supporting Research

### Competitive Analysis
Not applicable: an internal build step of this repo.

### User Research
Three research reports (2026-11-27, Decisions Log of the spec README): the inventory of the current build, a
read-only survey of the 136 `manabi/demo` notes and the study vault's `.obsidian`, and a privacy review of the
build's guards. Key findings are in the Problem Statement.

### Market Data
Not applicable.
