---
title: "Ambiguous automatic links: show every target, rank them, fall back in the own note"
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

When a word in a study note could point to more than one vocab, kanji or grammar note, the reader sees that at a glance and can preview and open every one of them, while the default target is the one a learner most likely means.

### Problem Statement

Manabi's automatic links (spec 001, Feature 10) link a term to exactly one note. When several notes own the same term — as title or alias — Manabi picks one silently: a title beats an alias, then the alphabetically first file path wins. The other notes cannot be reached from the text, and nothing tells the reader they exist.

This happens routinely in a Japanese study vault, because Manabi itself adds readings, kanji forms and conjugated forms as aliases (AC-10.8). Example: `さん.md` (vocab) and a kanji note that lists さん as a reading. Every さん links to the vocab note; the kanji note is unreachable. When two notes own a term only as alias, the alphabetically first path wins, which carries no meaning for the learner.

A second gap: inside a note that is itself the chosen target, the term is not linked at all, even when another note also owns it. In `さん.md`, さん never links to the kanji note.

Consequence: learners miss connections between words, readings and kanji — the very connections automatic linking exists to show — and the only workaround is writing explicit `[[links]]` by hand.

### Value Proposition

- **Visible:** an ambiguous link looks different from a plain one, so the reader knows there is a choice.
- **Previewable:** every target can be previewed on hover and opened with one click, without the text moving.
- **Sensible default:** a word note wins over a grammar note, which wins over a kanji note, unless the user orders kinds differently.
- **Familiar for Virtual Linker users:** the numbered-target style of the Virtual Linker plugin is available as an option.
- No file is changed: as before, links exist only on screen.

## User Personas

### Primary Persona: Reading learner

- **Demographics:** adult learner of Japanese, any age; uses Obsidian on desktop and often on a phone or tablet; comfortable with Obsidian's link previews, not a developer.
- **Goals:** while reading or reviewing a note, follow a word to its vocab, kanji or grammar note and see how they connect.
- **Pain Points:** a word links to one note only, the kanji note behind a reading is unreachable, and there is no sign that another note exists.

### Secondary Personas

#### Vault curator

- **Demographics:** the same learner in maintenance mode, or a learner migrating from the Virtual Linker plugin; changes settings, organizes folders.
- **Goals:** control which note a shared term links to by default, keep the linking settings in one place, and keep a reading style they are used to.
- **Pain Points:** the default target depends on file names; linking settings are scattered across the main settings page.

## User Journey Maps

### Primary User Journey: Following an ambiguous word

1. **Awareness:** while reading, the learner sees さん with a double underline instead of the usual dotted one.
2. **Consideration:** they wonder which note it means; clicking would open only one.
3. **Adoption:** they hover over the word (desktop) or press and hold it (mobile), and a small strip appears above the word listing "1 さん · vocab" and "2 山 · kanji".
4. **Usage:** they hover over each entry to preview it, then click the kanji entry to open it. Clicking the word itself still opens the first target.
5. **Retention:** every ambiguous word works the same way in Live Preview and Reading view, so the learner relies on it.

### Secondary User Journeys

#### Curator: choosing the default target and display style

1. **Awareness:** the curator notices that shared terms open kanji notes more often than they want.
2. **Consideration:** they open Manabi's settings and find a "Linking" page.
3. **Adoption:** on that page they reorder the kinds (e.g. grammar before vocab), and turn on numbered targets because they know them from Virtual Linker.
4. **Usage:** open notes update without a restart: the default targets follow the new order and numbers appear after ambiguous words.
5. **Retention:** the page also holds the on/off switch, the Virtual Linker warning and the excluded folders, so all linking settings stay in one place.

#### Keyboard and right-click access

1. **Awareness:** a learner who does not use hover — keyboard user, trackpad without hover habit — wants all targets.
2. **Usage:** they right-click an ambiguous link, or run the command "Show all targets of the link at the cursor", and pick a target from a menu.
3. **Recovery:** pressing Escape closes the menu and returns to the text.

## Feature Requirements

Terms used below:
- **Term:** a title or alias of a vocab, kanji or grammar note that Manabi links automatically (spec 001, Feature 10).
- **Target:** a note that owns a term.
- **Ambiguous link:** an automatic link whose term has two or more targets after the own note is removed.
- **Primary target:** the first target in ranking order (Feature 1); clicking the linked word opens it.

### Must Have Features

#### Feature 1: Ranked targets with configurable kind order

- **User Story:** As a vault curator, I want shared terms to link to the most likely note first, in a kind order I can change, so that the default target is meaningful instead of depending on file names.
- **Acceptance Criteria:**
  - [ ] Given a term owned by one note as title and by another as alias, When it is linked, Then the title owner is the primary target, regardless of kind order.
  - [ ] Given a term owned by notes of different kinds in the same way (all as title, or all as alias), When it is linked with default settings, Then targets are ordered vocab, then grammar, then kanji.
  - [ ] Given two targets of the same kind that own the term in the same way, Then they are ordered by file path, as before.
  - [ ] Given the user changes the kind order in settings, When the change is saved, Then open notes in Live Preview and Reading view show links in the new order without restarting Obsidian.
  - [ ] Given a note owns a term both as title and as alias, Then it is listed once, as a title owner.

#### Feature 2: Ambiguity marker and target strip

- **User Story:** As a reading learner, I want to see which links have more than one target and preview each target, so that I can reach every connected note.
- **Acceptance Criteria:**
  - [ ] Given an ambiguous link, Then it is drawn with a double underline; a link with one target keeps the dotted underline.
  - [ ] Given an ambiguous link on desktop, When the pointer rests on the word, Then a strip appears above the word listing every target in ranking order with its number, title and kind, and the surrounding text does not move.
  - [ ] Given an ambiguous link, When the pointer rests on the word, Then no page preview of the word itself appears; the primary target's preview is reached through strip entry 1. Links with one target keep Obsidian's normal hover preview.
  - [ ] Given the target strip is shown, When the pointer rests on an entry, Then the page preview of that target appears; When an entry is clicked, Then that note opens; When it is clicked with the modifier key, Then it opens in a new tab, as with normal links.
  - [ ] Given an ambiguous link, When the word itself is clicked, Then the primary target opens, as with a link that has one target.
  - [ ] Given the pointer leaves both the word and the strip, Then the strip disappears.
  - [ ] Given an ambiguous link on a phone or tablet, When the user presses and holds the word, Then the strip appears and stays until the user taps an entry or elsewhere; a short tap on the word opens the primary target.
  - [ ] Given an ambiguous link, Then assistive technology announces the word with its number of targets (e.g. "さん, 2 targets").
  - [ ] Given a term has more targets than fit on one line of the strip, Then the strip wraps and still lists all of them.
  - [ ] Given the same behaviour in Live Preview and Reading view, Then marker, strip, previews and clicks work the same in both.

#### Feature 3: Own-note fallback

- **User Story:** As a reading learner, I want a term inside a note to link to the other notes that own it, so that I can go from a word note to its kanji note and back.
- **Acceptance Criteria:**
  - [ ] Given a term owned by the current note and by at least one other note, When the current note is shown, Then the term links to the other notes, ranked as in Feature 1, and the current note is not among the targets.
  - [ ] Given a term owned only by the current note, Then it is not linked in that note, as before.
  - [ ] Given only one other note remains after the current note is removed, Then the link is a normal single-target link without marker or strip.
  - [ ] Given the current note owns the longest matching term (e.g. 食べ物 in `食べ物.md`) and no other note owns it, Then no shorter term inside it (食べ) is linked instead.

#### Feature 4: Linking settings page

- **User Story:** As a vault curator, I want every linking setting on one page, so that I can find and change them together.
- **Acceptance Criteria:**
  - [ ] Given the Manabi settings, Then a "Linking" entry opens a page that holds the automatic-links switch, the Virtual Linker coexistence warning and button, the excluded folders, the kind order and the display options of Features 5 and 6; these settings no longer appear on the main page.
  - [ ] Given automatic links are off, Then the "Linking" entry says so on the main page, and the options that only matter when links are on are disabled on the linking page.
  - [ ] Given an existing installation is updated, Then the user's current linking choices (on/off/automatic, excluded folders) are kept, and the new options start at their defaults.
  - [ ] Given settings were written by a newer Manabi version, Then the linking page is read-only like the rest of the settings tab (spec 001 behaviour).

### Should Have Features

#### Feature 5: Target menu by right-click and command

- **User Story:** As a learner who does not use hover, I want to open a menu with all targets of an ambiguous link, so that I can reach every target with a right-click or the keyboard.
- **Acceptance Criteria:**
  - [ ] Given an ambiguous link, When the user right-clicks it, Then a menu lists every target with title and kind in ranking order, and choosing one opens it; Obsidian's own editor menu does not open as well.
  - [ ] Given the cursor is in or next to a linked term in Live Preview, When the user runs "Show all targets of the link at the cursor", Then the same menu appears at the term; given there is no linked term at the cursor, Then a notice says so.
  - [ ] Given the menu is open, When the user presses Escape, Then the menu closes and focus returns to the note.
  - [ ] Given a link with one target, When the user right-clicks it, Then Manabi adds no menu and Obsidian's normal behaviour applies.

### Could Have Features

#### Feature 6: Numbered targets (Virtual Linker style)

- **User Story:** As a former Virtual Linker user, I want the targets of ambiguous links shown as numbers after the word, so that I can read and click them without hovering.
- **Acceptance Criteria:**
  - [ ] Given "Numbered targets" is on (default off), Then every ambiguous link is followed by small numbers `[1|2]`, one per target in ranking order.
  - [ ] Given numbered targets are shown, When the pointer rests on a number, Then that target's page preview appears; When the number is clicked, Then that target opens.
  - [ ] Given numbered targets are shown, Then they are always visible (not only on hover), so the text does not move when the pointer passes over it.

### Won't Have (This Phase)

- Changing the preview window itself (e.g. an "also:" bar inside Obsidian's page preview).
- Choosing or pinning a target per occurrence or per note; the order is global.
- Ranking by usage, recency or review data.
- Markers or strips for links the user wrote by hand (`[[…]]`).
- Handling of ruby/furigana markup produced by other plugins (separate issue if needed).
- Usage telemetry of any kind.

## Detailed Feature Specifications

### Feature: Ambiguity marker and target strip (Feature 2)

**Description:** Ambiguous links get a double underline. Resting the pointer on such a link shows a compact strip above it. Each strip entry behaves like a normal internal link: hover previews, click opens. The strip floats over the text, so nothing in the note moves. On touch devices a long press replaces hover.

**User Flow:**
1. User moves the pointer onto a double-underlined word.
2. System shows the strip above the word: one entry per target, in ranking order, as number · title · kind.
3. User rests the pointer on an entry.
4. System shows that target's page preview.
5. User clicks the entry (or the word itself for the primary target).
6. System opens the note; the strip disappears.

**Business Rules:**
- Rule 1: A link is ambiguous only if it has at least two targets after the current note is removed (Feature 3).
- Rule 2: Ranking for every list (strip, menu, numbers) is: title owners before alias owners, then the configured kind order (default vocab, grammar, kanji), then file path.
- Rule 3: The word itself always opens the primary target; the strip and the menu never change which target the word opens.
- Rule 4: The strip shows each target once, even if the note owns the term as title and alias.
- Rule 5: Only one strip is visible at a time.
- Rule 6: Notes in excluded folders are never targets (spec 001, AC-10.5) and never appear in the strip.
- Rule 7: Entry numbers are the same in the strip, the menu and the numbered style.

**Edge Cases:**
- A target note is deleted or renamed while its strip is open → Expected: the strip closes; the next hover shows the current targets.
- The note is scrolled or edited while the strip is open → Expected: the strip closes.
- The pointer moves from the word to the strip across the gap → Expected: the strip stays open.
- The word sits at the top edge of the view → Expected: the strip appears below the word instead of above.
- Japanese text is being composed with an input method → Expected: no strip appears.
- More targets than fit on one line → Expected: the strip wraps (Feature 2).
- A target note's title is long → Expected: the entry is shortened with an ellipsis; the full title is in the preview.
- Automatic links are turned off while a strip is open → Expected: the strip closes.

## Success Metrics

### Key Performance Indicators

Manabi collects no usage data (Won't Have: telemetry). Metrics come from the repository, the performance tests and the author's own vault.

- **Adoption:** the feature is on by default (marker and strip); in the author's vault, every ambiguous term in a sample of 20 notes shows a marker and reaches all its targets.
- **Engagement:** in the 3 months after release, the author writes no new hand-made `[[links]]` only to reach a second target of an automatically linked term.
- **Quality:** linker performance stays within spec 001 budgets (Live Preview update at most 4 ms desktop / 8 ms mobile per 50-line viewport; linker structure under 20 MB at 100k terms), measured with terms that have several targets; no bug issues about wrong or missing targets in the first 3 months.
- **Business Impact:** fewer manual links and fewer "where is the kanji note for this reading" lookups in the author's study sessions; no Virtual-Linker-specific features left that block a full switch to Manabi linking.

### Tracking Requirements

| Event | Properties | Purpose |
|-------|------------|---------|
| Vault sample check after release | notes checked, ambiguous terms found, terms with all targets reachable | Adoption KPI |
| Search for hand-made links to a second target (monthly, 3 months) | count of new `[[…]]` links whose text is an automatically linked term | Engagement KPI |
| Performance test run (on request, never a gate) | viewport update time, structure size, share of terms with several targets | Quality KPI |
| GitHub issue opened | label, feature (marker, strip, menu, ranking, own-note fallback) | Quality KPI |

---

## Constraints and Assumptions

### Constraints

- Desktop and mobile Obsidian; minimum app version as in the manifest (1.15.0).
- Performance budgets of spec 001 apply unchanged.
- Click on a linked word, and hover on a link with one target, keep Obsidian's own link behaviour (spec 001, AC-10.4), so page preview settings, modifier keys and "open in new tab" work as with normal links. Exception: hovering an ambiguous word shows the target strip instead of a preview (Feature 2); strip entries and numbered targets again use Obsidian's own preview and click behaviour.
- No file is changed by linking (spec 001, AC-10.1).
- Existing settings must keep working after an update; no manual migration step for the user.
- UI changes are drawn in the clickable mockup of spec 001 and approved before implementation.

### Assumptions

- Learners mostly want the word note before the grammar note and the kanji note when a term is shared (default kind order).
- Most terms have one target; ambiguous terms are a small share of all terms, so the extra cost is limited to them.
- On iOS and Android a long press on a link can be detected reliably by the plugin; this has to be confirmed on a device.
- Obsidian's page preview can be shown for strip entries in the same way as for normal links.

## Risks and Mitigations

| Risk | Impact | Likelihood | Mitigation |
|------|--------|------------|------------|
| The strip and a preview cover each other or the word | Medium | Medium | The ambiguous word itself shows no preview (Feature 2); the mockup defines where the strip and entry previews appear |
| Long press on mobile also opens the link or Obsidian's own link menu | Medium | Medium | Test on iOS and Android early; a short tap keeps opening the primary target |
| Linking becomes slower or uses more memory in large vaults | High | Low | Measure with many shared terms before release; extra work only for ambiguous links |
| Double underline is hard to see under dense kanji or breaks in some browsers | Low | Medium | Check in light and dark themes and on Safari/iOS in the mockup and live screenshots; strip and menu remain the reliable way |
| Users miss the moved settings | Low | Medium | The main page keeps a "Linking" entry with a short status; release notes mention the move |

## Open Questions

- [x] Should hovering an ambiguous word show the strip, a menu, or a bar inside the preview? → Strip (decision 2026-12-03).
- [x] Default kind order? → vocab, grammar, kanji (decision 2026-12-03).
- [x] Where does the mockup live? → spec 001 mockup, screens "linker" and "settings" (decision 2026-12-03).
- [x] Does the own-note fallback retry shorter terms? → No (decision 2026-12-03).
- [x] Does hovering an ambiguous word also show the primary target's preview? → No, only the strip; entry 1 previews the primary target (decision 2026-12-03).

---

## Supporting Research

### Competitive Analysis

- **Virtual Linker (obsidian-virtual-linker 1.5.2, source read 2026-12-03):** shows `[...]` after a word with several targets and swaps it for `[ 1 | 2 ]` on hover; each number is a normal link with its own preview. Setting "always show multiple references" (default off) keeps the numbers visible. The primary target is simply the first file found; there is no ranking. In the own note, other targets are kept (`excludeLinksToOwnNote`). Weaknesses: the hover swap changes the text width, so text jumps under the pointer; on touch devices the numbers only show with the "always show" setting; no target menu.
- **Obsidian core:** page preview on hover and "open in new tab" with the modifier key for internal links; context menu on right-click and, on mobile, on long press (iOS reliable again since 1.9.5).

### User Research

- The author's own vault: readings, kanji forms and conjugated forms are added as aliases (spec 001, AC-10.8), so terms like さん, ひと, かみ are owned by several notes.
- User decision 2026-12-02/03: a right-click menu alone is not enough, because it offers no preview of each target; the reader must see that there is more than one target.

### Market Data

Not applicable: Manabi is a free community plugin; no market sizing was done.
