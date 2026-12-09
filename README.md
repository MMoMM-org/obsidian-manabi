# Manabi

Structured Japanese study notes for vocabulary, kanji, grammar and textbook chapters, with romaji, translations and flashcards.

Manabi replaces a stack of scripting plugins (Templater, Dataview, Meta Bind, CustomJS, QuickAdd) with one plugin: one
form per note, views that keep books and chapters up to date, and templates that stay plain notes you can edit. It works
on desktop and mobile and makes no network requests of its own.

![The New vocab form for 飲む with type, word, reading, automatic romaji, meanings, verb class and an offer to create a kanji note for 飲](https://raw.githubusercontent.com/MMoMM-org/obsidian-manabi/main/docs/images/readme-vocab-form.png)

*One form per note: the reading gives the romaji, and each new kanji in the word can get a kanji note.*

![A chapter note of Genki Vol 1 with a link to its book, buttons to add notes to the chapter and the list of the chapter's notes](https://raw.githubusercontent.com/MMoMM-org/obsidian-manabi/main/docs/images/readme-chapter.png)

*A chapter note links to its book, adds notes to the chapter and lists the notes that belong to it.*

![The Manabi home note with counts per note type, the chapter to continue with and the recently changed notes](https://raw.githubusercontent.com/MMoMM-org/obsidian-manabi/main/docs/images/readme-home.png)

*The home note: counts per note type, the chapter worked on last and the recently changed notes.*

## In a study vault

Manabi notes are plain Markdown with properties, so they work with the plugins you already use for the look of your
vault. A book's `banner` and `icon` properties are copied to each new chapter and exercise, so a banner plugin such as
Pixel Banner shows the book's cover on every chapter of it.

![The author's study vault: the Manabi home note with a note graph and counts per note type, the folder tree with books, exercises, grammar, kanji and vocabulary, and the side panel](https://raw.githubusercontent.com/MMoMM-org/obsidian-manabi/main/docs/images/showcase-home.png)

*The home note in the author's vault, next to the folder tree and the side panel.*

![A chapter note of Marugoto Rikai A1 with the book's cover as its banner, the chapter's info and add buttons, its vocab list, and the side panel listing the notes of the chapter](https://raw.githubusercontent.com/MMoMM-org/obsidian-manabi/main/docs/images/showcase-chapter-banner.png)

*A chapter with its book's cover as banner (Pixel Banner): the property was copied from the book when the chapter was created.*

## Features

- **Vault setup.** On first start Manabi offers to create its folders, templates and a home note. It shows a preview
  first, creates only what is missing and never changes existing files. Run **Initialize vault** any time later.
  See [Getting started](https://github.com/MMoMM-org/obsidian-manabi/blob/main/docs/getting-started.md).
- **One form per note.** Vocab, kanji, grammar, collection, personal notes, books, chapters and exercises are created
  from a single form in a tab: duplicate check by title and alias, safe file names, book and chapter context filled
  in, and nothing written when you cancel. Commands: **New vocab**, **New kanji**, … and **New note…** (type picker),
  the folder context menu and the ribbon icon. See [Note kinds](https://github.com/MMoMM-org/obsidian-manabi/blob/main/docs/note-kinds.md).
- **Built for Japanese.** Kanji-aware vocab creation (offers kanji notes for new kanji in a word), Hepburn romaji with
  doubled vowels or macrons, optional romaji-to-kana typing, verb and adjective forms that become aliases, and forms
  that do not submit while an input method is composing. See [Settings](https://github.com/MMoMM-org/obsidian-manabi/blob/main/docs/configuration.md).
- **Textbook structure.** Books with codes and families, numbered chapters and exercises; chapters and exercises copy
  the book's banner and icon properties. See [Getting started](https://github.com/MMoMM-org/obsidian-manabi/blob/main/docs/getting-started.md).
- **Editing vocab.** **Edit vocab** opens all fields and forms of a word in one form; only properties change, and a
  note changed in the meantime asks before overwriting. See [Note kinds](https://github.com/MMoMM-org/obsidian-manabi/blob/main/docs/note-kinds.md).
- **Example sentences.** **Add example sentence** writes the Japanese line, translations and romaji with configurable
  icons and order. See [Settings](https://github.com/MMoMM-org/obsidian-manabi/blob/main/docs/configuration.md).
- **Views inside notes.** Vocab card, word forms, chapters of a book, notes of a chapter or collection, verbs by type
  and an actions block, each updating as the vault changes. See [Note kinds](https://github.com/MMoMM-org/obsidian-manabi/blob/main/docs/note-kinds.md).
- **Home note and side panel.** Counts per note type, recently changed notes, the chapter worked on last, and a side
  panel with actions, context and neighbours of the active note. See [Getting started](https://github.com/MMoMM-org/obsidian-manabi/blob/main/docs/getting-started.md).
- **Templates you own.** Templates are notes in your template folder. Manabi never overwrites a template you edited;
  updates are offered with a diff, and **Validate templates** reports problems. See [Templates](https://github.com/MMoMM-org/obsidian-manabi/blob/main/docs/templates.md).
- **Flashcards and links.** An optional flashcard line in Spaced Repetition format, and automatic links from words,
  forms and readings to their notes while you read (the note text is never changed).
  See [Flashcards and review](https://github.com/MMoMM-org/obsidian-manabi/blob/main/docs/flashcards-and-review.md) and [Note kinds](https://github.com/MMoMM-org/obsidian-manabi/blob/main/docs/note-kinds.md).
- **Words with several notes.** A word like さん that belongs to several notes (vocab, grammar, kanji) links to all of
  them: hover for a strip of every note with previews, right-click for a menu, or turn on numbered targets. The order
  and display are on the **Linking** settings page. See [Words with several notes](https://github.com/MMoMM-org/obsidian-manabi/blob/main/docs/note-kinds.md#words-with-several-notes).
- **Word type colours.** Linked words take the colour of their vocab note's word type: verbs, nouns, adjectives and
  adverbs, in your theme's colours or your own. Switch it off per type, for the vault (**Toggle word type colours**) or
  for one note (`cssclasses: manabi-plain`). Words without a vocab note stay uncoloured for now
  ([#48](https://github.com/MMoMM-org/obsidian-manabi/issues/48)). See [Word type colours](https://github.com/MMoMM-org/obsidian-manabi/blob/main/docs/configuration.md#word-type-colours).
- **Note review.** New vocab, kanji, grammar and personal notes get review tags, so Spaced Repetition's note review
  lists them, also per chapter. See [Flashcards and review](https://github.com/MMoMM-org/obsidian-manabi/blob/main/docs/flashcards-and-review.md).

## Works well with

None of these plugins is required. Manabi works with them as described below.

| Plugin | What Manabi does with it |
|--------|--------------------------|
| [Translate](https://community.obsidian.md/plugins/translate) | Suggests English and native-language meanings and sentence translations in the forms. Suggestions are always editable and never delay Create. |
| [Spaced Repetition](https://community.obsidian.md/plugins/obsidian-spaced-repetition) | Reviews the flashcard lines Manabi writes. Manabi follows its separators and flashcard tag and keeps its review comments untouched. Its note review lists the notes Manabi tags for review. |
| Banner and icon plugins (for example Pixel Banner, Iconic) | Book properties starting with `banner` and `icon` are copied to new chapters and exercises (configurable). |
| [Another Quick Switcher](https://community.obsidian.md/plugins/obsidian-another-quick-switcher) | Manabi writes readings and word forms as aliases and romaji and meanings as properties, so its search commands find a note by any of them. See the [setup guide](https://github.com/MMoMM-org/obsidian-manabi/blob/main/docs/another-quick-switcher.md). |
| Virtual Linker | Manabi writes the `linker-include` tag and the forms as aliases, so Virtual Linker can link them. While Virtual Linker is enabled, Manabi's own automatic links are off by default, to avoid linking words twice; you can still turn them on. |

## Privacy

Manabi makes no network requests of its own: no network APIs, no telemetry, no data outside your vault. A connection
happens only in these cases, each one your choice:

- **Translate (optional).** With [Translate](https://community.obsidian.md/plugins/translate) installed and configured and
  suggestions on, the text you type in a form goes to the translation service you configured in Translate.
- **Web images as sentence icons.** A sentence icon that links to an image on the web is loaded by Obsidian each time
  the note is shown.
- **Links.** Documentation and plugin page links open in your browser only when you click them.

Details in [PRIVACY.md](PRIVACY.md); security reporting in [SECURITY.md](SECURITY.md).

## Installation

Manabi requires Obsidian 1.15.0 or later (desktop or mobile). How to install it, and how to try it first in the demo
vault: [Installation](https://github.com/MMoMM-org/obsidian-manabi/blob/main/docs/installation.md).

## Documentation

All pages are listed in the [documentation index](https://github.com/MMoMM-org/obsidian-manabi/blob/main/docs/README.md).

- [Installation](https://github.com/MMoMM-org/obsidian-manabi/blob/main/docs/installation.md): install Manabi, or try it first in the demo vault.
- [Getting started](https://github.com/MMoMM-org/obsidian-manabi/blob/main/docs/getting-started.md): from installing to a book with chapters and notes.
- [Note kinds](https://github.com/MMoMM-org/obsidian-manabi/blob/main/docs/note-kinds.md): every kind of note, its form, properties, tags and views.
- [Flashcards and review](https://github.com/MMoMM-org/obsidian-manabi/blob/main/docs/flashcards-and-review.md): flashcard lines and note review with Spaced Repetition.
- [Templates](https://github.com/MMoMM-org/obsidian-manabi/blob/main/docs/templates.md): edit the templates of new notes and take over template updates.
- [Another Quick Switcher](https://github.com/MMoMM-org/obsidian-manabi/blob/main/docs/another-quick-switcher.md): find notes by romaji and meaning.
- [Migrating an existing vault](https://github.com/MMoMM-org/obsidian-manabi/blob/main/docs/migrating-an-existing-vault.md): use your existing Japanese study notes with Manabi; Manabi does not convert notes, this page lists the tags and properties to add.
- [Settings](https://github.com/MMoMM-org/obsidian-manabi/blob/main/docs/configuration.md): every setting, section by section.
- [Troubleshooting](https://github.com/MMoMM-org/obsidian-manabi/blob/main/docs/troubleshooting.md): common problems by symptom, and what to do.

Building Manabi from source, the test vault and the demo vault: [Development](https://github.com/MMoMM-org/obsidian-manabi/blob/main/docs/development.md).

## License

MIT - see [LICENSE](LICENSE)
