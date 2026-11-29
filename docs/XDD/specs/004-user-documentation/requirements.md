---
title: "User documentation with screenshots from the demo vault"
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

## Product Overview

### Vision

Someone who finds Manabi in Obsidian's plugin browser or on GitHub sees in a minute what it does, and can set up a
vault and create their first notes from the docs alone, with pictures that match what Obsidian shows them.

### Problem Statement

Manabi's user docs are the README (190 lines) and `docs/configuration.md` (127 lines), with no picture at all.
The README mixes the user overview with developer sections (development, test vault, demo vault, release gates),
and Obsidian's plugin browser shows the whole README to users. A check of the docs against the code (2026-11-28)
found them behind the plugin:

- Commands missing from the README: Open side panel, Open home note, Create vocab from selection, Create kanji
  from selection, Insert placeholder, Check for template updates; the editor menu is not mentioned.
- The note kind is called "own note" in the README but "personal note" in the plugin ("New personal note",
  "Personal notes").
- The note schema table is wrong in places (kanji writes `description`, collections get their code tag
  automatically, books have no aliases, exercises get book and chapter tags; inline tags also classify a note).
- Nothing says that only vocab notes can be edited, that editing the word renames the note, or that chapters are
  created from their book (the "New chapter" command cannot create one, issue #26).
- `docs/configuration.md` follows another order than the settings tab and leaves out its banners and format
  lines (Spaced Repetition missing, flashcard format, review tag format, double linking, Translate missing).
- The home view's "Read the Manabi guide" link points to the repository, so the README is the guide's front page.

Without pictures and current text a new user has to guess what a form, a live view or a flashcard line looks like,
and finds names in the docs that the plugin does not use.

### Value Proposition

The docs show Manabi's real screens, taken from the public demo vault in real Obsidian, so a reader can match
each step with what they see. They are written for the reader's task (get started, create a kind of note, study
with flashcards, change a setting) instead of one long page. The screenshots come from one command, so they can
be taken again when the plugin changes, instead of growing old like hand-made ones.

## User Personas

### Primary Persona: The new learner

- **Demographics:** adult learner of Japanese (any age), uses Obsidian for notes, moderate technical skill; may not
  read English as a first language (the demo uses German as native language).
- **Goals:** decide whether Manabi fits their study, install it, set up a vault, create the first vocab note and
  a textbook with chapters, and start reviewing with flashcards.
- **Pain Points:** text-only docs leave them guessing what a form or view looks like; names in the docs that the
  plugin does not use; developer sections in the middle of the README.

### Secondary Personas

#### The existing user

- **Demographics:** uses Manabi already, knows Obsidian well.
- **Goals:** look up one thing: a setting, a note kind's properties and tags, how review tags work, how templates
  update.
- **Pain Points:** the reference parts (schema, settings) are incomplete or in another order than the plugin.

#### The maintainer

- **Demographics:** the plugin's author, a developer working with Claude in a container without Obsidian.
- **Goals:** keep docs and screenshots current with one command on the Mac; find the developer docs in one place.
- **Pain Points:** taking and naming screenshots by hand; screenshots that show private data or change from run to
  run; developer notes buried in the user README.

## User Journey Maps

### Primary User Journey: From the plugin browser to the first review

1. **Awareness:** the learner searches the community plugins for Japanese study, or follows a link to GitHub.
2. **Consideration:** they read the README: what Manabi does, two or three pictures of its screens, what it works
   with (Spaced Repetition, Translate), what it sends over the network.
3. **Adoption:** they install it and follow "Getting started": initialize the vault, create the first vocab note,
   register a textbook and a chapter, see the views fill.
4. **Usage:** they look up the other note kinds and the flashcard and review page as they need them.
5. **Retention:** the pages match the plugin, so they come back to look things up instead of giving up.

### Secondary User Journeys

#### Look up a reference

The existing user opens the docs index, goes to "Note kinds" or "Settings", finds the kind or the setting under
the same name the plugin uses, with a picture of the page, and returns to Obsidian.

#### Refresh the screenshots

After a plugin or demo change, the maintainer runs one command on the Mac. It opens a copy of the demo vault in
Obsidian, takes every screenshot, and reports each as taken or failed. Claude looks at the images and the report,
fixes a scene, and the maintainer runs that one picture again.

#### A screenshot fails

A scene cannot be set up (a note is missing, a view does not render, a dialog does not open). The command keeps
going with the other pictures, names the failed one with the reason, and keeps what was on screen for diagnosis;
the old picture of that name stays as it was.

## Feature Requirements

### Must Have Features

#### Feature 1: README as the overview

- **User Story:** As the new learner, I want a short README with pictures so that I can decide in a minute whether
  Manabi fits me.
- **Acceptance Criteria:**
  - [ ] UD-1.1 Given the README, When it is read on GitHub or in Obsidian's plugin browser, Then it says what
    Manabi does, shows 2–3 screenshots each with a caption, lists the features with links into the guide pages,
    and has the sections Works well with, Privacy, Installation and License
  - [ ] UD-1.2 Given a README image, When the README is shown in Obsidian's plugin browser or on the community
    directory, Then the image loads (its address points at the published file on the default branch)
  - [ ] UD-1.3 Given the README, When it is read, Then it holds no developer section (development, test vault,
    demo vault, release gates), and links to the developer docs once
  - [ ] UD-1.4 Given the Privacy section, When the README is read, Then it names every network use the plugin
    has or causes, as Obsidian's developer policies require (including the optional Translate path and web
    images used as icons)

#### Feature 2: Guide pages

- **User Story:** As the new learner and the existing user, I want task-oriented pages so that I find the one
  thing I need.
- **Acceptance Criteria:**
  - [ ] UD-2.1 Given the docs folder, When it is opened, Then an index page links every guide page: Getting
    started, Note kinds, Flashcards and review, Settings, and the developer docs
  - [ ] UD-2.2 Given "Getting started", When a new user follows it in order, Then they install Manabi, initialize
    the vault, create a vocab note, a book and a chapter, and a note in that chapter, and see the views update,
    with a screenshot for each step that has a screen
  - [ ] UD-2.3 Given "Note kinds", When a kind is looked up, Then each of vocab, kanji, grammar, collection,
    personal note, book, chapter and exercise has: its purpose, how to create it, its form fields, the
    properties and tags it gets, the views that show it, and a screenshot of a note of that kind
  - [ ] UD-2.4 Given "Flashcards and review", When it is read, Then it explains the flashcard line (format,
    direction, which kinds get one, what an edit keeps), following Spaced Repetition's settings, the review tags
    and the toggle command
  - [ ] UD-2.5 Given "Settings", When it is read, Then its sections follow the order of Manabi's settings tab, it
    documents every setting, banner and format line the tab shows, and has a screenshot of each section
  - [ ] UD-2.6 Given any guide page, When it is opened, Then its first sentence says who it is for and what the
    reader has at the end, and it ends with links to the next pages
  - [ ] UD-2.7 Given a link between doc pages or to a heading, When it is followed, Then its target exists

#### Feature 3: The docs match the plugin

- **User Story:** As any reader, I want every name, step and claim in the docs to be what Manabi really does so
  that I can trust them.
- **Acceptance Criteria:**
  - [ ] UD-3.1 Given the plugin's commands, ribbon icon, folder and editor menu items, side panel and code
    blocks, When the docs are read, Then each is described under the name the plugin shows (development-only
    commands excepted)
  - [ ] UD-3.2 Given the docs, When a note kind is named, Then it uses the plugin's name; "own note" does not
    appear
  - [ ] UD-3.3 Given the properties and tags table, When it is compared with what the forms write, Then every row
    matches (including inline tags classifying a note, kanji `description`, the collection code tag, no book
    aliases, the exercise's book and chapter tags)
  - [ ] UD-3.4 Given the docs on creating chapters, When they are read, Then they send the reader to the book note
    or the side panel, not to the "New chapter" command, while issue #26 is open
  - [ ] UD-3.5 Given the docs on editing, When they are read, Then they say that only vocab notes can be edited
    and what an edit changes (properties, flashcard line, the note's name when the word changes)
  - [ ] UD-3.6 Given the docs on automatic links, When they are read, Then they say that the links are best
    effort: Manabi links the longest title or alias it finds in the text, without knowing where a Japanese word
    starts or ends, so it can link part of a longer word or reading (e.g. どう inside 食堂 (しょくどう) when the
    vault has a note どう but none for 食堂); and they say what the reader can do: set an Obsidian link where it
    must be right (an existing link is never changed), create the note for the longer word (the longer match
    wins), exclude folders or turn automatic links off (added 2026-11-28)

#### Feature 4: Screenshots from the demo vault

- **User Story:** As any reader, I want screenshots of real Obsidian with real notes so that what I see in the docs
  is what I will see.
- **Acceptance Criteria:**
  - [ ] UD-4.1 Given a screenshot in the docs, When it was taken, Then it shows Manabi in real Obsidian on desktop
    in the light theme, on a copy of the committed demo vault, and the demo vault itself is unchanged afterwards
  - [ ] UD-4.2 Given a screenshot, When it is looked at, Then it shows only the part of the window its text is
    about (a form, a note, a settings section, a dialog), or the whole window where the text is about the layout
  - [ ] UD-4.3 Given a screenshot, When it is looked at, Then it shows no private data: no user name, no local
    path, no temporary folder name, nothing from the author's private vault that is not in the demo
  - [ ] UD-4.4 Given two runs on the same plugin build and demo vault, When their screenshots are compared, Then
    they show the same content apart from relative time labels (e.g. "2 days ago" on the home note): no blinking
    cursor, no tooltip, no notice, no leftover tab or dialog from another picture; time labels come from the demo
    vault's file times, not from the moment of the copy (amended 2026-11-28)
  - [ ] UD-4.5 Given a screenshot in the docs, When the page is read, Then the image has a text alternative that
    says what it shows, and a caption where the page has more than one
  - [ ] UD-4.6 Given every image the docs reference, When the docs are checked, Then the image file exists, and
    every image file in the docs' image folder is referenced
  - [ ] UD-4.7 Given a screenshot, When it is stored, Then it is a PNG of at most 500 KB with legible text at the
    README's display width

#### Feature 5: One command takes the screenshots

- **User Story:** As the maintainer, I want one command on the Mac that takes every screenshot so that I can
  refresh the docs' pictures after a change without doing it by hand.
- **Acceptance Criteria:**
  - [ ] UD-5.1 Given a plugin build and Obsidian on the Mac, When the maintainer runs the screenshot command,
    Then it takes every screenshot the docs list and writes each under its name in the docs' image folder
  - [ ] UD-5.2 Given the command running, When each picture is done, Then it prints the picture's name and
    "taken" or "failed" with the reason, and at the end a summary with the counts; it exits with an error when a
    picture failed
  - [ ] UD-5.3 Given a picture that fails, When the command goes on, Then the other pictures are still taken, the
    failed picture's old file stays as it was, and what was on screen plus a description of the window's state
    are kept outside the published docs for diagnosis
  - [ ] UD-5.4 Given a picture name, When the maintainer runs the command for that picture only, Then only that
    picture is taken
  - [ ] UD-5.5 Given the command finishes or is stopped, When the maintainer looks afterwards, Then no Obsidian
    started by it is left running and no temporary vault is left behind
  - [ ] UD-5.6 Given the docs on the command, When the maintainer reads them, Then they say how to run it, what
    it needs (a plugin build, the Obsidian version), and where the pictures and the diagnosis go

#### Feature 6: Developer docs in one place

- **User Story:** As the maintainer, I want the developer sections in their own page so that the README stays for
  users and nothing is lost.
- **Acceptance Criteria:**
  - [ ] UD-6.1 Given the README's developer sections before this change, When the docs are done, Then each of
    them is in the developer docs page with its content, and the links that pointed to them (from the docs,
    scripts' README and the memory files) point to the new place

### Should Have Features

#### Feature 7: Templates and migration pages

- **User Story:** As the existing user, I want the template workflow, the move from a Templater vault and the
  setup of Another Quick Switcher on their own pages so that the README does not carry them.
- **Acceptance Criteria:**
  - [ ] UD-7.1 Given "Templates", When it is read, Then it explains editing a template, placeholders, Validate
    templates and Check for template updates (including what happens to a template the user changed), with a
    screenshot of the Template updates dialog
  - [ ] UD-7.2 Given the README's "Coming from a Templater vault" section, When the docs are done, Then its
    content is on its own page, linked from the index and the README
  - [ ] UD-7.3 Given "Another Quick Switcher", When it is read, Then it shows how to find a note by its file
    name, aliases, romaji and meaning: the plain file search (Manabi writes readings and forms as aliases) and a
    Kanji and a Romaji search over Manabi's properties as Manabi writes them (`on_readings`, `kun_readings`,
    `romaji`, `meaning_en`, `meaning_native`, `description`, `pattern`), with their hotkeys; it says that
    prefixes need half-width characters (a Japanese IME turns `:k ` into `：ｋ　`), that Various Complements
    binds Cmd+Shift+R by default, and that a hotkey follows the command's name; it is linked from the README's
    Works well with and the index, with a screenshot of the Romaji search in the demo vault, which ships the
    plugin configured as in the author's vault

#### Feature 8: Screenshots reusable for the directory listing

- **User Story:** As the maintainer, I want the README pictures in the size the community directory asks for so
  that I can upload the same files to the listing.
- **Acceptance Criteria:**
  - [ ] UD-8.1 Given the README screenshots, When they are taken, Then each is 1200 × 800 pixels

### Could Have Features

- A page "Views, home note and side panel" if "Note kinds" and "Getting started" get too long for them.
- A "Troubleshooting" page from the plugin's own messages (a form's banners, the first-run notice, the 500 KB
  link limit).

### Won't Have (This Phase)

- Dark theme, mobile or tablet screenshots; animated GIFs or videos.
- A docs website (the pages are read on GitHub).
- Docs in languages other than English.
- Fixing the "New chapter" command (issue #26) or changing any text in the plugin.
- Uploading the listing screenshots to the community directory (a manual step for the maintainer).
- Screenshots of Translate in action (the demo does not ship Translate).

## Detailed Feature Specifications

### Feature: One command takes the screenshots

**Description:** The maintainer runs one command on the Mac. It opens a temporary copy of the committed demo vault
in Obsidian with the current plugin build, and for each listed picture sets up its scene (open a note, open a
form and fill some fields, open a settings section or a dialog), waits until it has rendered, takes the picture of
the relevant part, and undoes the scene. Claude, without Obsidian in its container, reads the pictures and the
report and adjusts the scenes.

**User Flow:**
1. The maintainer builds the plugin and runs the screenshot command (optionally for one picture).
2. The command opens Obsidian on a copy of the demo vault, light theme, a fixed window size.
3. For each picture it prints the name and the result; failed pictures keep their old file.
4. At the end it prints the summary, closes Obsidian and removes the copy.
5. Claude checks the new pictures and the report, changes a scene or a doc page, and asks for a re-run of the
   pictures concerned.

**Business Rules:**
- Rule 1: The command never writes to the committed demo vault; a scene never creates a note through Create, so
  no note with today's date appears.
- Rule 2: A picture is written only when its scene was set up and its content rendered; otherwise it fails.
- Rule 3: Every picture the docs use is listed in the command, and every listed picture is used in the docs
  (UD-4.6).
- Rule 4: The same build and demo vault give pictures with the same content, apart from relative time labels (UD-4.4).
- Rule 5: Pictures show only demo vault content and the plugin's own screens (UD-4.3).

**Edge Cases:**
- The demo vault lacks a note a scene needs (e.g. the kanji note not yet added) → that picture fails with the
  missing path; the others are taken.
- Obsidian is not the expected version, or not found → the command stops before taking any picture and says so.
- A third-party plugin of the demo shows its own popup at start (release notes, a notice) → it is closed before
  the first picture.
- A dialog does not close after a picture → the next picture fails rather than showing it, and the report names
  the leftover dialog.
- The maintainer stops the command → Obsidian is closed and the copy removed.

## Success Metrics

### Key Performance Indicators

- **Adoption:** every guide page and the README carry at least one screenshot; 100% of the docs' images are
  produced by the command (none made by hand).
- **Engagement:** a full screenshot run needs no manual step between start and summary; re-taking one picture is
  one command.
- **Quality:** zero names, commands or claims in the docs that contradict the plugin (UD-3.x checks pass); zero
  missing images or broken doc links; zero screenshots with private data; two runs give the same content.
- **Business Impact:** the plugin's listing and README show its screens, which the community directory and
  reviewers expect; issues that ask "how do I…" for a documented task can be answered with a link.

### Tracking Requirements

Manabi has no telemetry, and Obsidian's policies forbid client-side telemetry, so success is measured by checks
in the repo and by the command's report, not by user events.

| Event | Properties | Purpose |
|-------|------------|---------|
| Docs check in the test suite | missing images, unreferenced images, broken links, undocumented commands or settings | Quality KPI: docs match the plugin and are complete |
| Screenshot run report | per picture: taken/failed, reason; totals | Engagement and quality KPI: a run needs no manual step |
| Screenshot review by Claude | per picture: accepted or scene changed | Quality KPI: content, privacy, determinism |
| Issues with a "how do I" question | link to the docs page given in reply | Business impact: docs answer the question |

---

## Constraints and Assumptions

### Constraints

- Obsidian cannot run in Claude's container; only the maintainer can run the screenshot command, on the Mac.
- Screenshots use the committed demo vault only; its content comes from the private vault through the demo build
  (spec 003), so new example notes are added there by the maintainer (handoff of 2026-11-28).
- Images in the README load in Obsidian's plugin browser only from the repository's default branch, so they show
  there only after the branch is merged.
- Obsidian's developer policies: the README must disclose network use; no client-side telemetry.
- English only, as all technical documentation of the project.
- The README must not use features the plugin browser renders badly (GitHub alerts, theme-dependent pictures).

### Assumptions

- Readers use Obsidian on desktop in most cases; light desktop screenshots also serve mobile readers well enough.
- The demo vault's theme (Catppuccin, light) is a fair picture of Manabi in a user's vault.
- The live harness of the repo (used for the mockup screenshots) works for the demo vault with its third-party
  plugins.
- The manabi-privat session adds the requested example notes (kanji, exercise, adjective, vocab with kanji,
  grammar with pattern and JLPT, chapter-tagged vocab) before the pictures that need them are taken.

## Risks and Mitigations

| Risk | Impact | Likelihood | Mitigation |
|------|--------|------------|------------|
| Screenshots differ run to run (time labels, recent lists, due counts) | Low | High | The copy keeps the demo's file times; a picture that changed only in its time labels is not committed; no picture shows Spaced Repetition's due counts |
| A temporary vault name or path shows in a picture | High | Medium | Vault copy under a neutral name; Claude checks each picture (UD-4.3) |
| A scene fails on the Mac in a way Claude cannot reproduce | Medium | Medium | Failed pictures keep the screen and the window state for diagnosis (UD-5.3); one picture can be re-run (UD-5.4) |
| The example notes are not added in time | Medium | Medium | Pages are written with the pictures that exist; the missing ones fail by name and are taken after the vault update |
| Docs drift again from the plugin | Medium | Medium | Checks in the test suite for commands, settings, links and images (UD-2.7, UD-3.1, UD-4.6) |
| README images do not show in the plugin browser | Medium | Low | Image addresses point at the default branch's published files (UD-1.2); checked after the merge |

## Open Questions

- [x] Gaps in the demo vault: filled with real notes in the private vault (decided 2026-11-28).
- [x] The "New chapter" bug: issue #26, fixed separately; the docs show the working path (decided 2026-11-28).
- [x] Developer docs: `docs/development.md` (decided 2026-11-28).
- [x] Name of the kind: "personal note" (decided 2026-11-28).
- [ ] Which 2–3 screens go into the README (proposal: the vocab form, a chapter note with its views, the home
  note or side panel) — decided when the pictures exist.

---

## Supporting Research

### Competitive Analysis

Well-known Obsidian plugins (2026-11-28): Tasks keeps a short README with four captioned screenshots and a note on
the theme used, and sends readers to a docs site; Spaced Repetition, Dataview and Templater build docs sites from a
`docs/` folder; Notebook Navigator keeps the full docs in a long README with a network disclosure section and
developer pages in `docs/`. Lesson: a short README with a few captioned pictures, and task pages in `docs/`, which
GitHub renders without a site.

### User Research

- Obsidian's "Submit your plugin" docs: the README "describes the purpose of the plugin, and how to use it"; an
  excerpt is shown on the listing, relative links and images are rewritten against the repository.
- Forum report (2024) and two plugin pull requests (Oct 2026): the plugin browser loads README images from the
  default branch; Git LFS images and `<picture>` sources break there; GitHub alerts render badly.
- Community directory: up to 5 desktop screenshots at 1200 × 800, PNG/JPEG/WebP, at most 5 MB each.
- Review of Manabi's docs against its code (2026-11-28): the gaps listed in the problem statement.

### Market Data

Not applicable: Manabi is a free community plugin; the docs serve its users and its listing.
