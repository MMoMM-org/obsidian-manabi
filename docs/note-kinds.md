# Note kinds

This reference is for anyone who wants to know exactly what Manabi writes: for each of the eight note kinds it lists
the purpose, how to create a note, the form fields, the properties and tags the note gets and the views that show it.
It also covers editing, the `handsoff` tag and automatic links.

Manabi notes are ordinary Markdown notes. Manabi creates them from a form and a [template](templates.md); after
that they are yours to edit like any other note.

The screenshots on this page are examples from the demo vault. The bundled templates are lean on purpose, especially
those for grammar, personal notes, collections, books, chapters and exercises: a few headings, a callout and Manabi's
views. They are a starting point and an idea, not a fixed format. Add the sections you need; see
[Editing a template](templates.md#editing-a-template).

Each kind section below has a **Set by Manabi** and a **You fill in** line. Manabi writes the first part itself from
the form, the context and your settings. The second part is up to you: what you type in the form and everything in the
note text.

## How Manabi recognizes a note

A note's kind comes from its kind tag, nothing else: not its folder, not its file name. In the tags below, `R` is the
**Tag root** setting (default `manabi`), so `R/kanji` is `manabi/kanji` by default.

| Kind | Kind tag |
|------|----------|
| Vocab | `R/vocab/verb`, `R/vocab/noun`, `R/vocab/adjective`, `R/vocab/adverb` or `R/vocab/other` |
| Kanji | `R/kanji` |
| Grammar | `R/grammar` |
| Collection | `R/collection` |
| Book | `R/book` |
| Chapter | `R/chapter` |
| Exercise | `R/exercise` |
| Personal note | `R/note` or `R/note/<tag>` |

- The tag can be in the `tags` property or anywhere in the note text as an inline tag (`#manabi/grammar`). Both count.
- Case does not matter for Latin letters (`Manabi/Kanji` works too).
- A note with no kind tag is not a Manabi note: views and automatic links ignore it.
- If a note has the kind tags of several kinds, the first one in the table order wins: vocab, kanji, grammar,
  collection, book, chapter, exercise, personal note.
- Notes in the template folder, and saved template versions (`*.new.md`), are never treated as Manabi notes.

Tags such as `R/book/<code>` or `R/collection/<code>` are not kind tags: they connect notes to a book, chapter or
collection (see [Properties and tags](#properties-and-tags)).

## Creating a note

Every kind is created from a form that opens in a tab. Ways to open one:

- The command palette: **New vocab**, **New kanji**, **New grammar**, **New collection**, **New personal note**,
  **New book**, **New exercise**, or **New note…**, which shows a type picker first.
- The ribbon icon (**New note**), which opens the type picker.
- **New Manabi note here** in the menu of a folder in the file explorer (right-click the folder). In a Manabi folder or
  one of its sub-folders, the picker shows that folder's note type first; a personal note created from the notes folder
  or one of its sub-folders is saved in that folder.
- In a book or chapter note: the **Add …** buttons in the note and in the side panel (**Open side panel**). The new note
  belongs to that book or chapter.
- With text selected in the editor: **Create vocab from selection** (one line of text) and
  **Create kanji from selection** (exactly one kanji) open the form with the selection as the title. Both are also in
  the editor's right-click menu while text is selected, next to **Add example sentence**.

When you run a **New …** command for vocab, kanji, grammar, collection or personal note while a book or chapter note is
active, the new note belongs to that book or chapter as well. The form shows this as a locked **Context** chip.

Every form shows where the note will be saved, warns when a note with the same name already exists (see each kind),
and writes nothing when you cancel. Fields in the **More** section are optional.

## Vocab

A word: its reading, romaji, meanings, word type and, for verbs and adjectives, its conjugated forms. Vocab notes get a
flashcard line and are link targets for [automatic links](#automatic-links).

![A vocab note for いらっしゃる: a card with reading, romaji, English and German meaning and the class "Verb · Irregular (suru/kuru)", Edit and Add example sentence buttons, then the six verb forms and the usage notes](images/note-vocab.png)

*A vocab note: the card with reading, romaji, meanings and class at the top, the verb forms below.*

**Create:** **New vocab**, **Create vocab from selection**, or **Add vocab** in a book, chapter or collection note.

**Form fields:**

- **Type**: Verb, Noun, Adjective, Adverb or Other. The form remembers the last type you chose.
- **Word**: the title and file name.
- **Reading**: in kana. Shown and required only when the word contains kanji; a word in kana is its own reading.
- **Romaji**: filled in from the reading (or the word) while romaji is on.
- **English** and your native language: meanings. With the Translate plugin, Manabi suggests them; you can change
  them.
- **Verb class** (verbs): Godan, Ichidan, Irregular or Unknown. **Adjective class** (adjectives): i or na.
- **Create kanji note 食** (one switch per kanji): shown for each kanji of the word that has no kanji note yet. Each
  switch you turn on creates that kanji note together with the vocab note.
- More: **Description** (copied from the meaning until you type your own), **Add flashcard line** and
  **Flashcard preview**.

**Kanji form** and the verb or adjective forms are not in the new vocab form; add them later with **Edit vocab** (see
[Editing vocab notes](#editing-vocab-notes)). The adjective form labels show the endings of the adjective class: 〜い,
〜くない, 〜く, … for i-adjectives, 〜だ, 〜じゃない, 〜に, … for na-adjectives.

**Duplicates:** the form warns when a vocab note with the same title or alias exists. You can open it or create the new
note anyway.

**Set by Manabi:** the kind tag (from **Type**), `linker-include`, the flashcard tag and line, review tags, the
context tags of a book or chapter, the file name (the word), the reading for a word in kana, the romaji, meaning
suggestions, the description (until you type your own), and the aliases from the reading, kanji forms and word forms.

**You fill in:** the word, reading, meanings, classes, later the kanji forms and the verb or adjective forms (Manabi
does not conjugate), and the example sentences and notes in the note text.

**Saved in:** the vocab folder, named after the word.

**Views:** the vocab card (`manabi-vocab`) shows reading, romaji, meanings and class, with **Edit** and
**Add example sentence** buttons. The forms table (`manabi-forms`) shows the 6 verb forms or 9 adjective forms, the
adjective endings by class; for other types it shows nothing.

**Add example sentence** (also a command, in any note) opens a form for one example sentence and inserts it at the
cursor, with one blank line before and after it (blank lines already there count).

## Kanji

One kanji character with its meanings, on'yomi and kun'yomi readings with example words, strokes and JLPT level.

![A kanji note for 食: a callout with the meaning Essen, a readings table with ショク, ジキ, た.べる and く.う and their example words, an explanation of on'yomi and kun'yomi, and the flashcard line 食:=:Essen](images/note-kanji.png)

*A kanji note: the meaning, the readings table (た.べる links to 食べる; the どう in the reading しょくどう of 食堂 is a partial match) and the flashcard line.*

**Create:** **New kanji**, **Create kanji from selection**, or from the new vocab form (**Create kanji note …**).

![The new kanji form: Kanji 本, two meaning fields, the "Which reading when?" explanation and reading rows for on'yomi (ホン, 日本, Japan) and kun'yomi](images/form-new-kanji.png)

*The new kanji form: one row per reading, with the example word and its meaning.*

**Form fields:**

- **Kanji**: exactly one kanji.
- **Meaning (English)** and **Meaning (<your language>)**, with Translate suggestions.
- **Which reading when?**: a short explanation of on'yomi and kun'yomi.
- **On'yomi** and **Kun'yomi**: one row per reading: reading, example word, meaning (example and meaning optional).
  On'yomi are written in katakana, kun'yomi in hiragana. In a kun'yomi a dot marks where the okurigana starts
  (`た.べる`); a dash may mark an affix.
- More: **Strokes** (1 to 99), **JLPT** (N5 to N1), **Add flashcard line**, **Flashcard preview**.

The readings become a table in the note. The `kun_readings` property keeps the plain hiragana (`たべる`); the dot and
dash stay only in the table. The note's description is the meaning, taken from the language your descriptions use.

**Duplicates:** there is one note per kanji. When a kanji note for the character exists, the form only offers to open
it.

**Set by Manabi:** `R/kanji`, `linker-include`, the flashcard tag and line, review tags, context tags, the file name
(the kanji), meaning suggestions, the description (the meaning), the readings table, and `on_readings` and
`kun_readings` from your reading rows.

**You fill in:** the kanji, meanings, reading rows with example words, strokes, JLPT level and your notes.

**Saved in:** the kanji folder, named after the kanji.

**Views:** none; the readings table and the description callout come from the template.

## Grammar

A grammar point: a particle, a pattern, a form.

![A grammar note "Particle - を": a callout with the pattern Noun + を + Verb and the description, then Usage and Examples sections](images/note-grammar.png)

*A grammar note: the pattern and description in a callout, then your own sections.*

**Create:** **New grammar**, or **Add grammar** in a chapter note.

**Form fields:** **Title**, **Description**; More: **Pattern** (for example `Vて + いる`) and **JLPT**.

**Duplicates:** warns when a grammar note with the same title or alias exists.

**Set by Manabi:** `R/grammar`, `linker-include`, review tags, context tags and the file name (the title).

**You fill in:** the title, description, pattern, JLPT level, and the usage, examples and notes in the note text.

**Saved in:** the grammar folder, named after the title.

**Views:** none. The template shows the pattern and description in a callout when a pattern is set.

## Collection

A themed list, for example name suffixes or words for food. A note belongs to a collection when it has the
collection's tag `R/collection/<code>`; you add that tag to the notes yourself (see [Working with study material](#working-with-study-material)).

![A collection note "Name Suffixes" with its description in a callout and a table of suffixes with kana, romaji and meanings](images/note-collection.png)

*A collection note: the description in a callout, then your own content.*

**Create:** **New collection**, or **Add collection** in a book or chapter note.

**Form fields:** **Title**, **Code** (suggested from the title; lowercase letters, digits and hyphens; must be unique),
**Description**.

**Duplicates:** warns when a collection with the same title exists; a code that is already used is an error at the
**Code** field.

**Set by Manabi:** `R/collection`, `R/collection/<code>`, context tags, the file name (the title) and a code
suggestion.

**You fill in:** the title, code, description, the note text, and the collection tag on each note that belongs to the
collection.

**Saved in:** the collections folder, named after the title.

**Views:** the collection list (`manabi-collection`) shows every Manabi note tagged `R/collection/<code>`. In a book
note the same view lists the book's collections with their note counts.

## Personal note

Anything else you want to write down: tips, summaries, overviews. The plugin calls this kind "personal note"; in the
type picker it is **Note**.

![A personal note "Godan Verbs" with a callout and an explanation of godan verbs with examples](images/note-personal.png)

*A personal note: free text with a description callout.*

**Create:** **New personal note**, **Add note** in a book or chapter note, or right-click a folder inside the notes
folder → **New Manabi note here**.

**Form fields:**

- **Title**, **Description**.
- **Personal tag**: suggests the personal tags you already use and creates a new one on Enter. It becomes
  `R/note/<tag>` (lowercase, spaces become `-`). `exercise` is reserved.
- **Folder** (read-only): shown when you started from a folder. Inside a sub-folder of the notes folder the note is
  saved there and also gets `R/note/<name of the first sub-folder>`.

Without a personal tag or sub-folder the note is tagged `R/note`.

**Duplicates:** warns when a personal note with the same title or alias exists.

**Set by Manabi:** `R/note`, or `R/note/<tag>` from the personal tag or sub-folder, review tags, context tags and the
file name (the title).

**You fill in:** the title, description, personal tag and all the note text.

**Saved in:** the notes folder, or the sub-folder you started from.

**Views:** none by default. Any note can show a verb list: a `manabi-verbs` code block with `godan`, `ichidan` or
`irregular` lists the vocab verbs of that class.

## Working with study material

Books, chapters, exercises and collections let you follow a textbook. The idea: your vocab, grammar and notes stay in
their own folders, and tags connect them to the place in the book where you met them.

- **A book** is one textbook or study material. Its family, level and type describe it (for example Genki, Vol 1,
  Study), and its book code (for example `GenSV1`) identifies it. The book note lists its chapters and collections.
- **A chapter** belongs to one book and has a number. Its file name and chapter code come from the book code and the
  number: `GenSV1C00 - Greetings and Numbers`. You create it from the book note or the side panel.
- **Notes created in a chapter** belong to it. Vocab, grammar, personal notes and collections you create with the
  chapter's **Add …** buttons, and vocab, kanji, grammar, collections and personal notes you create with a **New …**
  command while the chapter note is active, get the tags `R/book/<code>` and `R/chapter/<chapter code>`. The chapter
  note lists every Manabi note with its chapter tag, grouped by kind. A note you create from the book note gets only
  the book tag.
- **An exercise** always belongs to a chapter: you choose the book and chapter in its form, or they are filled in
  when you start with **Add exercise** in the chapter. It gets the same two tags from those fields.
- **A collection** groups notes by theme, across chapters and books: every note with the tag `R/collection/<code>`
  is listed in it, wherever the note came from. A collection created in a book or chapter also appears in the book
  note's collection list.

The **Add …** buttons are in the book and chapter notes and in the side panel (**Open side panel**). With a book note
open, the side panel offers **＋ Add chapter**, **＋ Add collection**, **＋ Add note** and **＋ Add vocab**; with a
chapter note open, it offers **＋ Add vocab to** the chapter code, **＋ Add grammar** and **＋ Add exercise**, and lists
the chapter's notes under **In this chapter**. For any Manabi note it shows **Where this note belongs**: book, chapter
and the note.

The tags do the work, so you can also add an existing note to a chapter by giving it the book and chapter tags
yourself (see [Properties and tags](#properties-and-tags)).

## Book

A textbook or other study material. Chapters and exercises belong to a book through its book code (see
[Working with study material](#working-with-study-material)).

![A book note "Genki Vol 1": the description callout, buttons Add chapter, Add collection, Add note and Add vocab, and the Learning material section](images/note-book.png)

*A book note: the description, the Add buttons and your learning material.*

**Create:** **New book**, or **Add a book** in the home note's welcome message (shown while the vault has no Manabi notes yet).

**Form fields:**

- **Name**: the title and file name.
- **Type**: Study, Work or Utility.
- **Family** and **Level**: choose an existing value or type a new one (for example Genki, Vol 1).
- **Book code**: proposed from family, type and level; you can type your own (2 to 16 letters or digits, unique). It
  cannot be changed in the form later, because chapters and exercises use it.
- **Description**, and a **Preview** of the title and folder.

**Duplicates:** warns when a book with the same name exists; a book code that is already used is an error at the field.

**Set by Manabi:** `R/book`, `R/book/<code>`, a book code proposal, `book_name` and the file name (the name), the
folder from the pattern, and `next_chapter` (1 at first, then updated with each new chapter).

**You fill in:** the name, type, family, level, code, description, and the learning material in the note text.

**Saved in:** the books folder, in a sub-folder from the **Book folder pattern** setting (default `{family}/{level}`),
named after the name.

**Views:** the buttons bar (`manabi-actions`: **Add chapter**, **Add collection**, **Add note**, **Add vocab**), the
chapter list (`manabi-chapters`, ordered by chapter number) and the book's collections (`manabi-collection`).

## Chapter

A chapter of a book. Its notes (vocab, grammar, exercises and more) carry the chapter's tag and are listed in it (see [Working with study material](#working-with-study-material)).

![A chapter note "GenSV1C00 - Greetings and Numbers": a callout "Chapter of Genki Vol 1", buttons Add vocab, Add grammar, Add exercise, Add collection and Add note, and the list "Notes of this chapter" with one grammar note](images/note-chapter.png)

*A chapter note: the link to its book, the Add buttons and the notes tagged with the chapter.*

**Create:** create a chapter from its book: **Add chapter** in the book note, in its empty chapter list, or in the side
panel while the book note is open, or the **New chapter** command while the book or one of its chapters is open. See
[Add a chapter](getting-started.md#add-a-chapter).

**Form fields:**

- **Book** (read-only): the book you started from.
- **Number**: the next free number in this book. A number that already exists gives a warning; you can still create the
  chapter.
- **Title**, **Description**, and a **Preview** of the folder and file name.

The note is named `<book code>C<number> - <title>`, for example `GenSV1C00 - Greetings and Numbers`; the chapter code
is `GenSV1C00`. After the chapter is created, Manabi updates the book's `next_chapter`.

**Duplicates:** warns when the book already has a chapter with that number.

**Set by Manabi:** `R/chapter`, `R/book/<code>`, `R/chapter/<chapter code>`, the number proposal, `chapter_code`,
`book_code`, the `book` link, the file name, the folder, and the copied book properties.

**You fill in:** the number (if not the proposed one), title, description, and your own material in the note text.

**Saved in:** the book's folder.

**Views:** the buttons bar (`manabi-actions`: **Add vocab**, **Add grammar**, **Add exercise**, **Add collection**,
**Add note**) and the chapter's notes (`manabi-chapter-notes`), grouped by kind. The list also names a missing book and
links in the chapter that point to notes that no longer exist.

## Exercise

An exercise for a chapter: tasks, answers, notes (see [Working with study material](#working-with-study-material)).

![An exercise note "MSA1C01 - Reading Hiragana": a callout "Exercise for MSA1C01 - Hiragana", a numbered task list of words, and Answers and Notes sections](images/note-exercise.png)

*An exercise note: the link to its chapter, then tasks, answers and notes.*

**Create:** **Add exercise** in a chapter note or in the side panel (book and chapter are then filled in), or
**New exercise**.

**Form fields:**

- **Book**: an existing book.
- **Chapter**: a chapter of the chosen book.
- **Title**; More: **Description**. A **Preview** shows the folder and file name.

The note is named `<chapter code> - <title>`, for example `MSA1C01 - Reading Hiragana`.

**Duplicates:** warns when an exercise with the same file name exists.

**Set by Manabi:** `R/exercise`, `R/book/<code>`, `R/chapter/<chapter code>`, `book_code`, `chapter_code`, the
`chapter` link, the file name, the folder, and the copied book properties.

**You fill in:** the book and chapter (unless you start from a chapter), title, description, and the tasks, answers
and notes in the note text.

**Saved in:** the exercises folder, in the same sub-folder as the book.

**Views:** none. The template links the chapter in a callout.

## Properties and tags

Properties are the fields at the top of a note (Obsidian's Properties, stored as YAML frontmatter). What a new note
gets. Properties with an empty value are left out. `created` (the date) is on every note.

| Kind | Tags | Properties |
|------|------|------------|
| Vocab | `R/vocab/<type>`, `linker-include`; the flashcard tag when a flashcard line is written; context tags | `reading`, `romaji`, `meaning_en`, `meaning_native`, `description`, `verb_class` (verbs), `adjective_class` (adjectives), `kanji_form` and `forms_*` (added when editing), `aliases` |
| Kanji | `R/kanji`, `linker-include`; the flashcard tag when a flashcard line is written; context tags | `meaning_en`, `meaning_native`, `description` (the meaning), `on_readings`, `kun_readings`, `strokes`, `jlpt` |
| Grammar | `R/grammar`, `linker-include`; context tags | `description`, `pattern`, `jlpt` |
| Collection | `R/collection`, `R/collection/<code>`; context tags | `collection_code`, `description` |
| Personal note | `R/note` or `R/note/<tag>`; context tags | `description` |
| Book | `R/book`, `R/book/<code>` | `book_name`, `book_type`, `book_family`, `book_level`, `book_code`, `next_chapter`, `description` |
| Chapter | `R/chapter`, `R/book/<code>`, `R/chapter/<chapter code>` | `book` (link to the book), `book_code`, `chapter_no`, `chapter_code`, `description`, copied book properties |
| Exercise | `R/exercise`, `R/book/<code>`, `R/chapter/<chapter code>` | `chapter` (link to the chapter), `book_code`, `chapter_code`, `description`, copied book properties |

- **Context tags**: a note created from a book gets `R/book/<code>`; from a chapter, also `R/chapter/<chapter code>`.
  Chapters and exercises get these tags from their own book and chapter fields. Codes are lowercase in tags and kept
  as typed in properties.
- **Aliases**: vocab notes get the reading (when it differs from the word), the kanji forms and all verb or adjective
  forms as aliases, so searches and links find the word by any of them (see also
  [Another Quick Switcher](another-quick-switcher.md)). Aliases you add yourself are kept. Book notes
  have no `aliases` property; other kinds start with an empty one.
- **Review tags**: vocab, kanji, grammar and personal notes also get review tags for Spaced Repetition's note review;
  see [Flashcards and review](flashcards-and-review.md).
- **Flashcard tag**: the **Flashcard tag** setting (default `ankikaado`); see
  [Flashcards and review](flashcards-and-review.md).
- **Copied book properties**: a chapter or exercise created from its book or chapter copies the properties whose names
  start with one of the **Copy book properties** prefixes (default `banner` and `icon`).
- **`linker-include`** is for the Virtual Linker plugin. Manabi's own automatic links do not need it.
- Numbers (`strokes`, `chapter_no`, `next_chapter`) are written as numbers.

## Editing vocab notes

Only vocab notes can be edited with a form. Open the form with **Edit vocab** (command), the **Edit** button on the
vocab card, **Add forms** in an empty forms table, or **✎ Edit vocab** in the side panel. Edit all other kinds directly
in the note.

The edit form has all vocab fields except the flashcard switches and the **Create kanji note** switches. It adds
**Kanji form** (several variants separated by commas) and the 6 verb or 9 adjective forms. Saving changes:

- **Properties**: only the properties the form manages. Other properties and the rest of the note text stay as they
  are.
- **Aliases**: the reading, kanji forms and verb or adjective forms are updated in `aliases`; aliases you added
  yourself are kept.
- **Flashcard line**: rewritten or added when the word or the description changed, keeping Spaced Repetition's review
  data; see [What an edit keeps](flashcards-and-review.md#what-an-edit-keeps).
- **Tags**: the vocab type tag follows the type (`R/vocab/<type>`). The flashcard tag is added when the note has the
  flashcard line (only while **Flashcard line** is on and the flashcard tag is not empty). Review tags are kept in step.
  Tags you added yourself stay.
- **The note's name**: when you change the word, the note is renamed to the new word.

If the note was changed elsewhere after you opened the form, Manabi asks whether to overwrite it or reload the form. If
you change the type of a verb or adjective with filled forms, Manabi asks whether to keep or remove the forms.

## The handsoff tag

Tag a note `handsoff` (without the tag root, in any case; in the `tags` property or inline) and Manabi's edits and tag
changes leave it alone:

- **Edit vocab** opens the form read-only.
- **Toggle review tag** refuses the note.
- Creating a chapter does not update the `next_chapter` of a `handsoff` book.

**Add example sentence** (command and card button) is not blocked: it inserts the sentence at the cursor of a
`handsoff` note too.

A `handsoff` note is still a Manabi note: it keeps its kind, shows up in views and is a target of automatic links.
Automatic links never change a note anyway.

## Automatic links

While you read or write, Manabi links words in your notes to your vocab, kanji and grammar notes: by their titles and
their aliases (readings, kanji forms, verb and adjective forms). The links are shown in Live Preview and the Reading
view only; the note text is never changed.

No links are added inside code, existing links, URLs, embeds, tags, math, comments, HTML or properties, on the line
your cursor is on, or in notes larger than 500 KB. A link never points to the note it is in.

### Words with several notes

A word can belong to several notes: さん is the title of the vocab note さん, and you may have given the grammar note
〜さん and the kanji note 山 the alias さん. Such a word links to all of them and has a double underline instead of the dotted one.

- **Click the word** to open its first target. With Ctrl/Cmd or the middle mouse button it opens in a new tab.
- **Hover over the word** to see a strip above it that lists every target with its number, title and kind. Hover over
  an entry for its page preview, click it to open the note (Ctrl/Cmd: new tab). The strip closes when the pointer
  leaves the word and the strip. The previews of the entries show without Ctrl/Cmd; to change this, use
  **Manabi link targets** in Settings → Page preview.
- **Right-click the word** for a menu of all targets; choose one to open it, or press Escape to close the menu.
- **In the editor**, run the command **Show all targets of the link at the cursor** with the cursor in or next to a
  linked word: the same menu opens at the word, also on the line you are editing. Without a linked word at the cursor
  it shows the notice "No automatic link at the cursor." The command is not available in the Reading view.
- **On a phone or tablet**, press and hold the word to show the strip, then tap an entry, or tap elsewhere to close it.
  A short tap opens the first target.
- **With the keyboard** in the Reading view, Tab moves to the word and Enter opens its first target. Screen readers
  read the word with its number of targets, for example "さん, 2 targets".

The order is the same in the strip, the menu and the numbers: notes that have the word as title come before notes that
have it as alias; among those, **Target order** in Settings → Linking decides (vocab, grammar, kanji by default); then
the file path. So さん opens the vocab note さん first.

With **Numbered targets** on (Settings → Linking), small numbers like さん[1|2] follow every word with several targets.
Each number is a normal link: hover for its preview, click to open it.

In a note that owns the word itself, the word links to the other notes that own it: in the kanji note 山, さん links to
the vocab note さん and the grammar note 〜さん. When only one other note is left, it is a normal link. A word that only
the note itself owns is not linked there, and no shorter word inside it is linked instead.

### Limits

Automatic links are best effort. Japanese has no spaces between words, and Manabi does not know where a word starts or
ends. At each position it links the longest title or alias it finds in the text. So it can link part of a longer word
or reading: the どう in the reading しょくどう of 食堂, "cafeteria", is linked when your vault has a note どう but none
for 食堂 or しょくどう. The kanji note above shows exactly this.

Kun'yomi in a kanji note's readings table link to the word too: `た.べる` links to the vocab note whose title or
reading is たべる (食べる in the screenshot), because a dot or dash between kana is skipped while matching.

What you can do:

- **Set an Obsidian link yourself** where the link must be right: `[[食堂]]`. Manabi never changes or adds to an
  existing link.
- **Create the note for the longer word.** The longer match wins: with a vocab note 食堂 (reading しょくどう), the whole
  word links to it.
- **Exclude folders** in Settings → Linking → **Excluded folders**. Notes in those folders get no automatic links and
  are not linked to from other notes.
- **Turn automatic links off** with **Automatic links** on the same page. They are off by default while the Virtual
  Linker plugin is enabled.

See [Settings](configuration.md) for the settings.

## Next

- [Flashcards and review](flashcards-and-review.md): the flashcard line and note review with Spaced Repetition.
