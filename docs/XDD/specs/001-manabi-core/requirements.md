---
title: "Manabi core — Japanese study notes plugin v1"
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
Anyone learning Japanese in Obsidian can install one plugin and get a structured, linked study vault — vocabulary,
kanji, grammar and textbook chapters with romaji, translations and flashcards — without assembling a stack of
scripting plugins.

### Problem Statement
The Manabi vault (the source of this plugin) proves the concept but only works on top of 32 community plugins and
about 2,900 lines of Templater, Dataview and Meta Bind scripts. Evidence from the source vault (research.md §1):

- **It is broken in its most common path.** Creating a vocabulary note whose title contains kanji aborts every time
  (the kana question is never reached). Creating a chapter outside its book button fails; the "own note in a subfolder"
  feature fails; every error message itself fails, so users see nothing.
- **It is slow to use.** A vocab note takes up to 8 sequential dialogs; a book takes 8+ and one path traps the user in a
  loop. Cancelling a dialog does not cancel — it leaves half-created notes (`null.md` in the inbox).
- **It loses data silently.** Volitional verb forms are stored under one name and read under another, so 6 notes never
  show them. Example lines in documentation become junk flashcards.
- **It cannot be shared.** A new user must install and configure the same plugin stack, and the scripts reach into
  other plugins' internals, so any of their updates can break it. Kanji notes were designed but never built.

Consequence of not solving it: the author keeps maintaining fragile scripts, and nobody else can use the vault.

### Value Proposition
- **One install, works immediately:** creation forms, views and settings come with the plugin; no Templater, Dataview,
  Meta Bind, CustomJS or QuickAdd needed.
- **One form instead of a dialog chain,** with romaji and translations filled in and always editable.
- **Your vault stays yours:** templates are plain notes you can edit; the plugin never overwrites your changes and
  makes no network calls of its own.
- **Built for Japanese:** kanji-aware creation, correct romaji, conjugated forms that link back to the dictionary word,
  Japanese folder names for immersion, and Japanese input methods that do not submit forms by accident.

## User Personas

### Primary Persona: Textbook learner
- **Demographics:** adult self-learner or course student (beginner to intermediate, JLPT N5–N3), studying with a
  textbook such as Genki or Marugoto; uses Obsidian regularly; comfortable with notes and links, not with scripting.
- **Goals:** capture every new word, kanji and grammar point from each chapter in a few seconds; see what a chapter or
  book covers; review with flashcards; find connections between words.
- **Pain Points:** long dialog chains interrupt study flow; setup of many plugins is intimidating; broken scripts lose
  work; romaji and translation have to be typed by hand.

### Secondary Personas
**Vault customiser**
- **Demographics:** experienced Obsidian user (like the author), edits templates and CSS, may rename folders, maintains
  a vault over years.
- **Goals:** adapt note layouts and folder names to personal taste; keep customisations when the plugin updates.
- **Pain Points:** updates that overwrite their changes; no way to see what changed in new defaults; hidden coupling
  between folder names and behaviour.

**Evaluator**
- **Demographics:** Japanese learner browsing community plugins or the demo vault; has not committed to a system yet.
- **Goals:** judge in minutes whether Manabi fits their study style.
- **Pain Points:** empty plugins that show nothing until configured; unclear what the plugin will write into their vault.

## User Journey Maps

### Primary User Journey: Studying a textbook chapter (Textbook learner)
1. **Awareness:** while working through a chapter, the learner needs a place for new words and grammar that stays connected to the chapter.
2. **Consideration:** compares plain notes, spaced-repetition apps and Obsidian setups; values speed of capture, linking and flashcards.
3. **Adoption:** installs Manabi, runs "Initialize vault", creates a book and its first chapter in two short forms.
4. **Usage:** opens the chapter note → clicks "Add vocab" → types the word (and its reading if it contains kanji) → romaji and translations appear → creates the note; repeats for grammar points; adds example sentences; edits verb forms later; reviews with flashcards.
5. **Retention:** the chapter and home views show progress; conjugated forms in other notes link to the dictionary word; flashcards keep bringing them back.

### Secondary User Journeys
**Customising and updating templates (Vault customiser)**
1. Opens the templates list in settings → opens the vocab template → edits the layout using the placeholder help at its top.
2. Creates a vocab note → it follows the edited template.
3. After a plugin update, gets one notice → runs "Check templates for updates" → unchanged templates update in one click; for the edited one, saves the new default next to it or views the differences.

**First look (Evaluator)**
1. Either opens the demo vault (pre-filled with sample notes) or installs the plugin into an empty vault.
2. Empty vault: sees one welcome dialog → previews what will be created → initialises → follows "Create your first vocab".
3. Existing vault: sees a single notice that changes nothing until they act.

**Recovery: something goes wrong (any persona)**
1. A translation is unavailable, a template is broken, or a note with the same name exists.
2. The form explains the problem in place, keeps all input, and offers the way forward (enter manually, open the template, open the existing note, or create anyway).

## Feature Requirements

### Must Have Features

#### Feature 1: Vault initialisation
- **User Story:** As an evaluator or learner, I want the plugin to set up folders, templates and a home note on request so that it works without copying a demo vault.
- **Acceptance Criteria (Gherkin Format):**
  - [ ] Given the plugin is enabled for the first time in a vault without notes, When the workspace has loaded, Then a "Set up Manabi" dialog opens once with Initialize / Choose folder names first / Not now.
  - [ ] Given the plugin is enabled for the first time in a vault with existing notes, When the workspace has loaded, Then a single notice offers initialisation and no dialog opens.
  - [ ] Given the user chose "Not now" or the notice was shown, When Obsidian restarts, Then neither the dialog nor the notice appears again, and initialisation stays available as a command and in settings.
  - [ ] Given the user starts initialisation, When the preview opens, Then it lists every folder and file to be created, every existing one that will be kept, and every conflict, before anything is written, and offers Back (to change folder names), Cancel and Create; folder-name fields suggest existing folders and accept new paths.
  - [ ] Given some folders or templates already exist, When initialisation runs, Then existing files are not changed, missing ones are created, and a report shows created / kept / conflict counts.
  - [ ] Given the vault is fully initialised, When initialisation runs again, Then the report says there is nothing to do and no file changes.
  - [ ] Given the plugin was just installed and the user did nothing, Then no file or folder has been created.

#### Feature 2: Shared note-creation behaviour
- **User Story:** As a learner, I want every note type to be created through one form with clear validation so that capture is fast and never leaves broken notes.
- **Acceptance Criteria:**
  - [ ] Given any creation form, When it opens, Then all applicable fields are visible in one form, the title field is focused, and no sequential dialogs follow.
  - [ ] Given a creation or edit form is open, Then it is shown as a tab in the main area, and the user can open and read other notes while it stays open with its input kept.
  - [ ] Given a creation form with data entered, When the user presses Esc or Cancel, Then no file or folder is created or changed.
  - [ ] Given the title is empty or only whitespace, Then Create is disabled and "Title is required" is shown at the field.
  - [ ] Given the title contains characters not allowed in file names or links, Then the form shows the name the note will be saved under before creation.
  - [ ] Given a note of the same type with the same title or alias exists, When the title is entered, Then the form offers "Open existing" and "Create anyway"; "Create anyway" creates a note with a numbered suffix.
  - [ ] Given the user started creation from a book or chapter, Then that book/chapter is pre-filled and locked, and the new note carries its tags.
  - [ ] Given creation fails while writing, Then the form stays open with an error message and all input preserved.
  - [ ] Given a note was created, Then it is placed in the folder configured for its type and opened according to the user's setting.
  - [ ] Given the command palette, Then there is one command per note type and one "New note…" command with a type picker; no command has a default hotkey.
  - [ ] Given the file explorer, When the user right-clicks a folder, Then "New Manabi note here" opens the type picker with the type pre-selected if the folder belongs to a type.

#### Feature 3: Vocabulary notes
- **User Story:** As a learner, I want to create a vocabulary note for a verb, noun, adjective, adverb or other expression in one step so that new words are captured with reading, romaji and meaning.
- **Acceptance Criteria:**
  - [ ] Given the vocab form, Then the user chooses one of Verb, Noun, Adjective, Adverb, Other, and the last used choice is pre-selected.
  - [ ] Given the title contains at least one kanji, Then a required reading (kana) field is shown and romaji is derived from the reading.
  - [ ] Given the title is kana only, Then the reading field is hidden and romaji is derived from the title.
  - [ ] Given type Verb, Then verb type Godan / Ichidan / Irregular / Unknown can be chosen and defaults to Unknown.
  - [ ] Given type Adjective, Then adjective type i / na can be chosen.
  - [ ] Given the title contains kanji that have no kanji note yet, Then the form offers one "Create kanji note" checkbox per such kanji, unchecked by default, and checked ones are created together with the vocab note.
  - [ ] Given the note is created, Then it uses Manabi's note schema: tags under the configurable tag root (e.g. `manabi/vocab/<type>`) and clear property names (reading, kanji form, romaji, English and native meaning, description, verb class), with the description in the preferred language.

#### Feature 4: Kanji notes
- **User Story:** As a learner, I want to create a kanji note with its readings and meaning so that kanji become first-class, linkable study items.
- **Acceptance Criteria:**
  - [ ] Given the kanji form, When the user enters anything other than exactly one kanji character, Then "Enter exactly one kanji" is shown and Create is disabled.
  - [ ] Given a kanji, Then meaning, on'yomi (several, katakana), kun'yomi (several, hiragana), each reading with an optional example word and meaning, and optional stroke count and JLPT level can be entered; the form explains when on'yomi and kun'yomi are used; the readings appear before the first heading so they show in link previews.
  - [ ] Given a kanji note for that character exists, Then the form offers "Open existing".
  - [ ] Given kanji notes are created from the vocab form, Then they are created without further dialogs, with meaning pre-filled where available, and one notice lists them.

#### Feature 5: Grammar, collection and own notes
- **User Story:** As a learner, I want to record grammar points, themed collections and my own notes so that everything I learn has a home linked to my material.
- **Acceptance Criteria:**
  - [ ] Given the grammar form, Then title, description and optional pattern (e.g. 〜ている) and JLPT level can be entered, and the note is tagged as grammar.
  - [ ] Given the collection form, Then a short code is suggested from the title, must contain only lowercase letters, digits and hyphens, and must be unique; a duplicate code shows an error at the field.
  - [ ] Given an own note, Then the user can pick an existing personal sub-tag or type a new one in the same field.
  - [ ] Given an own note is created inside a sub-folder of the notes folder, Then it receives the matching personal sub-tag.

#### Feature 6: Textbook structure — books, chapters, exercises
- **User Story:** As a learner, I want to register my textbook, its chapters and exercises so that my notes are organised the way I study.
- **Acceptance Criteria:**
  - [ ] Given the book form, Then name, description, type (Study / Work / Utility), family and level can be entered; family and level accept existing values or new text in the same field.
  - [ ] Given family, type and level, Then a unique book code is proposed immediately; a manually entered code that already exists shows an error at the field and the user is never trapped in a loop.
  - [ ] Given a book, Then the form previews the final note title and folder, built from the configured book folder pattern.
  - [ ] Given a chapter is created from a book whose next chapter number is N, Then the number defaults to N, the title previews as `<book code>C<NN> - <title>`, and afterwards the book's next chapter number is the highest existing number plus one.
  - [ ] Given the user enters a chapter number that already exists in that book, Then a duplicate warning with "Create anyway" is shown.
  - [ ] Given an exercise, Then the chapter list only contains chapters of the chosen book, and the exercise is tagged with its book and chapter.
  - [ ] Given the book has properties whose names start with one of the configured prefixes (setting “Copy book properties”, default `banner`, `icon`), When a chapter or exercise is created, Then those properties are copied to it.

#### Feature 7: Romaji
- **User Story:** As a learner, I want romaji generated correctly so that I do not have to type or correct it.
- **Acceptance Criteria:**
  - [ ] Given a kana reading, Then romaji is generated with doubled vowels by default (とうきょう → toukyou, コーヒー → koohii).
  - [ ] Given the macron setting is on, Then long vowels are written with macrons (tōkyō, kōhī).
  - [ ] Given small っ, ん before a vowel or y, and katakana extensions (e.g. ティ, ファ, ヴ), Then romaji is correct (kitte, kon'ya, ti/fa/vu…), and no character is dropped or passed through unconverted.
  - [ ] Given the particles は, へ, を in an example sentence, Then they are written wa, e, o.
  - [ ] Given generated romaji, Then the user can edit it before and after creation, and an edited value is never replaced automatically.
  - [ ] Given romaji is disabled in settings, Then creation forms show no romaji field and no new romaji value is generated.
  - [ ] Given notes already contain romaji, When romaji is disabled, Then those values are kept unchanged and still shown in views and edit forms.
  - [ ] Given romaji is enabled again, Then notes created while it was disabled are not filled in automatically.

#### Feature 8: Translation assistance
- **User Story:** As a learner, I want translations suggested when available so that I only check them instead of typing them.
- **Acceptance Criteria:**
  - [ ] Given the Translate plugin is installed and configured, When the word or reading is entered, Then English and native translations are suggested in the form, marked as automatic, and remain editable.
  - [ ] Given the user edited a translation field, Then later suggestions never overwrite it.
  - [ ] Given the Translate plugin is missing, disabled, failing or slow, Then translation fields stay empty with a hint, and creation is never blocked or delayed.
  - [ ] Given Manabi is used without the Translate plugin, Then Manabi itself sends no data over the network.
  - [ ] Given English or native translation is disabled in settings, Then the corresponding field is not shown.

#### Feature 9: Flashcards
- **User Story:** As a learner, I want a flashcard line added automatically so that new words enter my spaced-repetition review.
- **Acceptance Criteria:**
  - [ ] Given flashcards are enabled, When a vocab or kanji note is created, Then exactly one flashcard line `<front><separator><back>` is written, using one-way or both-ways direction per setting, with a preview in the form.
  - [ ] Given the Spaced Repetition plugin uses custom separators or a custom flashcard tag, Then Manabi uses those; otherwise it uses `:::` / `:=:` and `ankikaado`.
  - [ ] Given generated notes and default templates, Then they contain no other lines that Spaced Repetition would read as cards (no example separator lines, no stand-alone `?` lines, no highlight clozes).
  - [ ] Given an existing flashcard line carries review data, When Manabi updates the line, Then the review data is kept.
  - [ ] Given the description (the card's back) is empty, When a vocab or kanji note is created, Then no flashcard line and no flashcard tag are written and the form preview says so; When the description is filled in later in the edit form and saved, Then the flashcard line and tag are added.

#### Feature 10: Linking support
- **User Story:** As a learner, I want words, conjugated forms and readings in my notes to link to their vocab, kanji or grammar note automatically so that I see connections while reading, without a separate linker plugin.
- **Acceptance Criteria:**
  - [ ] Given a vocab, kanji or grammar note exists, When its title or one of its aliases appears in another note, Then that text is shown as a link to the note in Live Preview and Reading view, and the file itself is not changed.
  - [ ] Given Japanese text without spaces, Then matches are found inside words, and where matches overlap the longest one wins (食べ物 rather than 食べ).
  - [ ] Given a match inside the note it points to, an existing link, code, properties or the line being edited, Then no automatic link is shown.
  - [ ] Given an automatic link, Then hovering shows the link preview and clicking opens the note like a normal link.
  - [ ] Given automatic linking is turned off in settings or a folder is excluded from it, Then no automatic links are shown there, and notes in an excluded folder are not linked to from other notes; given a note larger than 500 KB, Then it gets no automatic links and a notice says so once per note and session.
  - [ ] Given the Virtual Linker plugin is enabled, Then Manabi's automatic linking starts turned off and the setting explains why, so words are not linked twice; the user can still turn it on, and then a warning explains that words may be linked twice.
  - [ ] Given a vocab, kanji or grammar note is created, Then it carries the `linker-include` tag (compatibility with Virtual Linker).
  - [ ] Given conjugated forms or readings are stored for a vocab note, Then they are all listed as aliases of the note, without duplicates, and removed values are removed from the aliases.
  - [ ] Given a note is tagged `handsoff`, Then Manabi never rewrites it.

#### Feature 11: Editing vocabulary
- **User Story:** As a learner, I want to edit all details and forms of a word in one place so that corrections take seconds.
- **Acceptance Criteria:**
  - [ ] Given a vocab note, When the user runs "Edit vocab" or clicks Edit in the vocab card, Then one form shows all main fields with current values.
  - [ ] Given a verb, Then the forms section shows masu, te, ta, nai, ba and volitional; given an adjective, it shows the 9 adjective forms (plain/polite × present/past × affirmative/negative, plus adverb form); every form is labelled with its English expression and its Japanese form name or pattern (e.g. "Polite present · ます形 masu-form", "Present negative, plain · 〜くない"; for a na-adjective the na endings, e.g. "〜じゃない", #29); otherwise no forms section is shown.
  - [ ] Given a form field, Then several variants can be entered, separated by commas.
  - [ ] Given the user saves, Then only the note's properties change and the note body stays untouched, except the flashcard line: when the word or the description changed, the flashcard line follows by itself (no option to tick; review data kept), and a missing line is added once the description is filled in.
  - [ ] Given the user changes the vocab type, Then the type tag changes and a banner inside the form (not a dialog) asks whether to keep forms that no longer apply.
  - [ ] Given the note changed after the form was opened, When the user saves, Then they choose between Overwrite and Reload.
  - [ ] Given the description still equals the preferred meaning it was made from (Rule 3), When the user changes that meaning in the edit form, Then the description follows it in the form as on create, and on save the flashcard line follows the description; a description the user wrote by hand stays unless the user edits it.

#### Feature 12: Example sentences
- **User Story:** As a learner, I want to add an example sentence with its translations and romaji so that words are learned in context.
- **Acceptance Criteria:**
  - [ ] Given selected text or a typed sentence, When the user runs "Add example sentence", Then a form shows the Japanese sentence, native and English translation (suggested if available) and romaji, all editable.
  - [ ] Given the user confirms, Then the lines replace the selection (the Japanese line is the selected text verbatim) or, with no selection, are inserted on their own lines at the cursor, in the configured order and with the configured language icons, including the kana reading line when a reading was entered and the user kept "Insert reading line" ticked.
  - [ ] Given the sentence contains kanji, Then romaji is not generated from the kanji; the user is asked for a kana reading or the romaji field stays empty.

#### Feature 13: Views inside notes
- **User Story:** As a learner, I want my notes to show related information automatically so that books, chapters and words stay up to date without manual lists.
- **Acceptance Criteria:**
  - [ ] Given the views vocab card, word forms, chapters of a book, notes of a chapter, notes of a collection (in a collection note: its notes; in a book note: the book's collections with their note counts) and verbs by type, Then each shows current data and updates after related notes change without reopening the note.
  - [ ] Given a view has nothing to show, Then it shows an empty-state message with the matching action button (e.g. "No chapters yet — Add chapter").
  - [ ] Given a view refers to a note that no longer exists, Then it states which note is missing and still shows the rest.
  - [ ] Given a view cannot be rendered because of invalid data, Then an error message appears inside that view only and the rest of the note works.
  - [ ] Given notes are matched to a book, chapter or collection, Then only exact codes match (a code that merely contains another code does not).
  - [ ] Given a book or chapter note, Then an actions block offers adding the note types that belong there (book: chapter, collection, note, vocab; chapter: vocab, grammar, exercise, collection, note).

#### Feature 14: Home dashboard and side panel
- **User Story:** As a learner, I want a home note and a side panel that show where I am so that I can pick up studying quickly.
- **Acceptance Criteria:**
  - [ ] Given Manabi notes exist, Then the home view shows counts for each of the 8 note types (vocab, kanji, grammar, collections, books, chapters, exercises, notes), recently changed study notes (newest first) and the chapter worked on last.
  - [ ] Given no Manabi notes exist, Then the home view shows a welcome with "Create your first vocab", "Add a book" and a "Need more information?" link to the Manabi guide (opens a webpage), and this welcome disappears once a Manabi note exists.
  - [ ] Given the vault is not initialised, Then the home view offers "Initialize vault".
  - [ ] Given the user opens the Manabi side panel (command), Then it shows, when the active note is a Manabi note, actions for it first, then where it belongs (book › chapter › note), its direct neighbours (previous/next chapter or note in the same chapter, related kanji and collections) (actions e.g. add vocab to this chapter, edit this vocab); below that "Continue with" (last chapter) and the recent notes, collapsed by default; counts per note type appear only on the home view.

#### Feature 15: Customisable templates
- **User Story:** As a vault customiser, I want to edit the templates as normal notes so that new notes look the way I want.
- **Acceptance Criteria:**
  - [ ] Given a template exists in the template folder, When a note of that type is created, Then that template is used; given it does not exist, Then the built-in default is used and a notice offers to restore it.
  - [ ] Given a template is opened, Then a help section at its top lists all placeholders for that type and the properties Manabi adds automatically, and this help never appears in created notes.
  - [ ] Given a template contains an unknown placeholder, When a note is created, Then the note is created with the placeholder left as written and a notice names template and placeholder.
  - [ ] Given a template would produce invalid properties, When the user clicks Create, Then no note is created and the form shows the problem with "Open template" and "Use default once".
  - [ ] Given the user removed properties Manabi relies on (type tag, codes), When a note is created, Then Manabi still adds them.
  - [ ] Given "Validate templates" is run, Then a report lists each template as OK or with its problems, and no note is created.
  - [ ] Given settings, Then the templates section lists every template with status default / modified / update available / missing and an Open action.

#### Feature 16: Template updates
- **User Story:** As a vault customiser, I want to receive improved default templates without losing my edits.
- **Acceptance Criteria:**
  - [ ] Given a plugin update ships newer default templates, Then exactly one notice per plugin version suggests checking for template updates, and this notice can be switched off.
  - [ ] Given a template is provably unchanged since Manabi wrote it and a newer default exists, When the user chooses Update, Then it is replaced in place.
  - [ ] Given a template was edited by the user and a newer default exists, Then it is never overwritten; the user can save the new default next to it, view the differences, or skip; the update dialog lists every template with a pending update to choose from, and the differences can be scrolled.
  - [ ] Given the user skipped an update or saved the new default next to the template, Then the same bundled version is not offered again; a newer version is.
  - [ ] Given a template is missing, Then the update check offers to restore it.

#### Feature 17: Settings
- **User Story:** As a learner or customiser, I want to configure languages, flashcards, folders and display in one place so that the plugin fits my study setup.
- **Acceptance Criteria:**
  - [ ] Given the settings, Then they offer: tag root (default `manabi`), native language, English on/off, romaji on/off and style, preferred description language, translation suggestions on/off per language, romaji-to-kana typing help on/off, flashcards on/off and direction and tag (or follow Spaced Repetition's settings), automatic linking on/off and excluded folders, folder per note type, book folder pattern, template folder (a role in the folder list), open-after-create behaviour, language icons (text, emoji or a one-line image embed), example-sentence line order, book properties copied to new chapters and exercises (by name prefix), ribbon icon, template update notices; a change of tag root or template folder takes effect after reloading Manabi or restarting Obsidian, and the settings say so.
  - [ ] Given language and translation settings, Then a hint states they apply to new notes and existing notes are not changed; the English toggle and both translation-suggestion toggles each say “Applies to new notes; existing notes are not changed.”
  - [ ] Given the Translate plugin is not installed, Then the translation-suggestion settings are disabled with an explanation and a link to the Translate plugin's community page.
  - [ ] Given default folder names, Then they are the Japanese names of the source vault (e.g. `語彙 - ごい (Vocabulary)`), each renamable.
  - [ ] Given settings are searched in Obsidian's settings search, Then Manabi's settings are found.
  - [ ] Given all labels, Then they use sentence case.

#### Feature 18: Japanese input, keyboard and mobile
- **User Story:** As a learner typing Japanese, I want forms that work with my input method, keyboard and phone so that I can capture words anywhere.
- **Acceptance Criteria:**
  - [ ] Given the user is composing Japanese with an input method in any form field, When they press Enter to confirm a candidate, Then the form is not submitted (on desktop, iOS and Android).
  - [ ] Given a form, Then every control is reachable with Tab in visual order, Cmd/Ctrl+Enter submits from any field, and Esc cancels.
  - [ ] Given a phone with the on-screen keyboard open, Then Create and Cancel stay visible, optional fields are collapsed by default, and touch targets are at least 44 px.
  - [ ] Given all features, Then they work on Obsidian desktop and mobile.
  - [ ] Given folder or file names with Japanese characters, Then they are recognised regardless of how the operating system encodes them.

### Should Have Features

#### Feature 19: Create from selection
- **User Story:** As a learner reading a text in a note, I want to turn a selected word into a vocab or kanji note so that I capture it without retyping.
- **Acceptance Criteria:**
  - [ ] Given text is selected in the editor, When the user chooses "Create vocab from selection", Then the vocab form opens with the selection as title.
  - [ ] Given a single kanji is selected, Then "Create kanji from selection" is offered as well.

#### Feature 20: Rename folder with the setting
- **User Story:** As a vault customiser, I want changing a folder setting to optionally rename the existing folder so that my notes and links stay consistent.
- **Acceptance Criteria:**
  - [ ] Given the old folder exists and the new name is free, When the user changes the folder setting, Then they are offered "Rename existing folder too"; accepting renames it with links updated, declining leaves existing notes in place.

#### Feature 21: Insert placeholder
- **User Story:** As a vault customiser, I want to insert placeholders from a list while editing a template so that I do not have to remember their names.
- **Acceptance Criteria:**
  - [ ] Given a template is open, When the user runs "Insert placeholder", Then a list of the placeholders valid for that template type appears and the chosen one is inserted at the cursor.

#### Feature 22: Ribbon icon
- **User Story:** As a learner, I want a single ribbon icon for new Manabi notes so that creation is one click away.
- **Acceptance Criteria:**
  - [ ] Given the ribbon setting is on (default), Then one ribbon icon opens the type picker; given it is off, no icon is shown.

### Could Have Features
- **Offline dictionary lookup (v1.x):** the user imports a JMdict file they downloaded; translation fields for single words are suggested from it without network.
- **Suggest conjugated forms (v1.x):** fill empty verb/adjective form fields from dictionary form and verb/adjective type, marked as automatic.
- **Export vocabulary to the Various Complements dictionary** for autocomplete while typing.
- **Card format profiles (post-MVP):** choose the flashcard line format for another review plugin (Spaced Repetition, `Q::A` for Retain/Better Flashcards, `Q :: A` for Anki Exporter); a command rewrites existing card lines to the chosen format.

### Won't Have (This Phase)
- Migration of existing Templater/Dataview/Meta Bind vaults (the author's vault is migrated by a separate one-off script).
- Manabi's own network calls or a built-in translation service (DeepL etc.; would need a decision record first).
- Telemetry or usage analytics of any kind.
- Compatibility with the old Templater templates, Dataview views or Meta Bind buttons.
- Flashcard sub-tags per book/chapter/collection and separate flashcard notes.
- Automatic linking of existing words in a selected text.
- Kanji stroke-order data, dictionary content or JLPT lists shipped with the plugin.
- Anki export.

## Detailed Feature Specifications

### Feature: Vocabulary note creation (Features 2, 3, 7, 8, 9, 10 combined)
**Description:** the most frequent and most complex flow. One form collects the word, its type, reading, romaji,
translations and flashcard choice; it reacts to kanji in the title, to the study context and to the availability of
translations, and it never writes anything until the user confirms.

**User Flow:**
1. User starts "New vocab" (command, ribbon/type picker, folder menu, selection, or "Add vocab" in a chapter).
2. System opens the vocab form: title focused and pre-filled (selection or empty), last used type selected, chapter/book locked if started from one.
3. User types the word (with or without an input method).
4. System, if the word contains kanji, shows the required reading field and moves focus there on Enter; otherwise derives romaji from the word. It checks for duplicates and lists kanji without a kanji note.
5. User enters the reading (kana; optional romaji-to-kana assist).
6. System generates romaji and, if available, requests translation suggestions; fields fill in as "automatic" without blocking.
7. User reviews and edits any field, chooses verb/adjective type if applicable, ticks kanji notes to create, keeps or changes the flashcard choice.
8. User clicks Create (or Cmd/Ctrl+Enter).
9. System creates the note in the vocabulary folder with properties, tags (type, context, `linker-include`, flashcard tag), body from the template and the flashcard line; creates ticked kanji notes; opens the note per setting.

**Business Rules:**
- Rule 1: Romaji is always derived from kana (reading or kana-only title), never from kanji.
- Rule 2: Automatic values never overwrite a field the user edited.
- Rule 3: Description = native translation if "native preferred" or English disabled, otherwise English translation.
- Rule 4: The flashcard line is `<title><separator><description>`; separator per direction setting or the Spaced Repetition plugin's settings.
- Rule 5: Context tags come from the chapter (if started from a chapter) or the book (if started from a book).
- Rule 6: Nothing is written before Create; Cancel/Esc leaves the vault unchanged.
- Rule 7: Duplicate check covers all vocab notes, by title and alias.

**Edge Cases:**
- Title contains kanji but reading left empty → Expected: Create disabled, "Reading is required" at the field.
- Title mixes kanji and okurigana (e.g. 食べる) → Expected: treated as containing kanji; kanji-note offer lists only 食.
- Translation arrives after the user typed their own → Expected: user value kept, suggestion discarded.
- Translate plugin times out → Expected: hint "Translation unavailable, enter manually"; Create stays enabled.
- Duplicate exists → Expected: "Open existing" or "Create anyway" (numbered suffix).
- Vocabulary folder missing → Expected: folder is created as part of Create; if a file blocks the path, an error is shown and input kept.
- Enter pressed while confirming an input-method candidate → Expected: candidate confirmed, form not submitted.
- Template invalid → Expected: no note created; form offers "Open template" / "Use default once".

## Success Metrics

### Key Performance Indicators

Manabi collects no usage data (Won't Have: telemetry). All metrics come from public listing data, the repository, or
the author's own vault.

- **Adoption:** listed in the Obsidian community plugins directory; 500 downloads within 6 months of listing.
- **Engagement:** in the author's migrated vault, every new study note of the following 3 months is created through Manabi (no manual template runs, no old scripts present).
- **Quality:** community developer scorecard ≥ 90 with no failures; zero open bugs labelled "data loss"; all acceptance criteria covered by automated or recorded manual tests before release.
- **Business Impact:** the author's vault runs without Templater, Dataview, Meta Bind, CustomJS, QuickAdd and Virtual Linker (from 32 plugins to Manabi plus optional cosmetic/review plugins); time to create a vocab note with kanji ≤ 30 s including review of suggestions (measured manually on 10 words).

### Tracking Requirements

| Event | Properties | Purpose |
|-------|------------|---------|
| Plugin listed / downloads (public listing statistics) | download count per release | Adoption KPI |
| GitHub issue opened | label (bug, data loss, feature), affected feature | Quality KPI |
| Developer scorecard run | score, failures, warnings | Quality KPI |
| Author's vault check after migration and monthly | count of notes containing old script blocks; installed plugins | Engagement and business-impact KPI |
| Manual timing session | seconds per vocab note, number of edits to suggestions | Business-impact KPI |

---

## Constraints and Assumptions

### Constraints
- Single maintainer, spare-time project; v1 scope is fixed by this document.
- Must pass Obsidian community plugin review (guidelines on commands, UI text, no hidden network use, mobile support).
- Requires a recent Obsidian version (the release that introduced searchable declarative settings, public since July 2026).
- Must work on desktop and mobile.
- Local-first: Manabi sends no data anywhere; translation only through a plugin the user installed and configured.
- Data licences: no dictionary data with share-alike terms is bundled; book cover images are not shipped.

### Assumptions
- Users study mainly with textbooks and want notes per book and chapter.
- Most users write their native language translation themselves or via the Translate plugin; English is optional.
- The Spaced Repetition plugin is the review tool of choice; others work with the plain lines.
- The Translate plugin keeps working for some time despite being unmaintained; if it breaks, manual entry remains.
- Japanese folder names are welcome by default; users who disagree rename them in settings.
- Users accept that settings apply to new notes only.

## Risks and Mitigations

| Risk | Impact | Likelihood | Mitigation |
|------|--------|------------|------------|
| Translate plugin stops working (unmaintained since 2024-07) | Medium | Medium | Manual entry is a complete path; offline dictionary planned for v1.x |
| Users lose template customisations on update | High | Low | Edited templates are never overwritten; in-place update only when provably unchanged |
| Japanese file names encoded differently by the operating system break folder detection | High | Medium | Recognise names independent of encoding; test with both encodings |
| Input-method Enter submits forms and creates wrong notes | High | Medium | Explicit requirement and tests on desktop, iOS, Android |
| Large vaults make views slow | Medium | Medium | Views update only when related notes change; long lists are limited |
| Plugin review rejects auto-created content or other-plugin access | Medium | Low | Nothing is created without a user action; other plugins are optional and only used when present |
| Romaji edge cases wrong (particles, long vowels) | Low | Medium | Generated romaji always editable; edge cases covered by tests |
| Automatic linking slows down editing in large vaults | Medium | Medium | Match index rebuilt only when titles or aliases change; only visible text is scanned; linking can be turned off |
| Junk flashcards from templates or docs | Low | Medium | Templates and generated notes contain no card-like lines |
| Scope too large for one release | Medium | Medium | Should/Could features can slip to v1.x without blocking Must features |

## Open Questions

- [x] Translation strategy — decided: Translate plugin adapter + manual entry in v1; offline dictionary v1.x.
- [x] Tag/property schema — decided 2026-11-07: tags under a configurable tag root (default `manabi`), clear snake_case property names (SDD ADR-11); supersedes "keep the existing one".
- [x] Romaji style — decided: doubled vowels, macrons optional.
- [x] Template update policy — decided: in-place only when provably unchanged.

- [x] Romaji backfill — decided: no backfill command for now; revisit only on user demand.

No open questions remain.

---

## Supporting Research

### Competitive Analysis
- No community plugin offers structured Japanese study notes with creation forms; existing Japanese plugins cover
  furigana/ruby, word splitting, popup dictionaries (e.g. Japanese Popup Dictionary, GPL, desktop only) or translation commands.
- None of ~80 translation/dictionary/Japanese plugins exposes a translation interface for other plugins except
  "Translate" (unmaintained since 2024-07).
- Generic approaches (Templater + Dataview + Meta Bind) work but require scripting and break with plugin updates — the source vault is the evidence.

### User Research
- Primary evidence is the author's own vault used since 2025 (111 vocab, 8 grammar, 7 collections, 3 books, 5 chapters):
  observed friction F1–F10 and the bug list in research.md §1 and §4.
- Usage shows which features matter: vocab capture (most frequent), chapter context, flashcards (111 cards), verb forms (17 verbs), linking via aliases (119 linked notes).
- Unused designed features (adjective notes 0, exercises 0, kanji 1 hand-made) indicate where creation was too hard, not where demand is missing — kanji in particular was blocked by the broken flow.

### Market Data
- Obsidian lists more than 10,000 community plugins (10,019 on 2026-11-06); 40+ are Japanese-related, none in this niche.
- Japanese is among the most studied languages worldwide; textbook series like Genki and Marugoto are the common self-study route, matching the primary persona.
