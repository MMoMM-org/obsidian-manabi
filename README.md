# Manabi

Structured Japanese study notes for vocabulary, kanji, grammar and textbook chapters, with romaji, translations and flashcards.

Manabi replaces a stack of scripting plugins (Templater, Dataview, Meta Bind, CustomJS, QuickAdd) with one plugin: one
form per note, views that keep books and chapters up to date, and templates that stay plain notes you can edit. It works
on desktop and mobile and makes no network requests of its own.

## Features

- **Vault setup.** On first start Manabi offers to create its folders, templates and a home note. It shows a preview
  first, creates only what is missing and never changes existing files. Run **Initialize vault** any time later.
- **One form per note.** Vocab, kanji, grammar, collection, own notes, books, chapters and exercises are created from
  a single form in a tab: duplicate check by title and alias, safe file names, book and chapter context filled in, and
  nothing written when you cancel. Commands: **New vocab**, **New kanji**, … and **New note…** (type picker), the
  folder context menu and the ribbon icon.
- **Built for Japanese.** Kanji-aware vocab creation (offers kanji notes for new kanji in a word), Hepburn romaji with doubled
  vowels or macrons, optional romaji-to-kana typing, verb and adjective forms that become aliases, and forms that do not
  submit while an input method is composing.
- **Textbook structure.** Books with codes and families, numbered chapters and exercises; chapters and exercises copy
  the book's banner and icon properties.
- **Editing vocab.** **Edit vocab** opens all fields and forms of a word in one form; only properties change, and a
  note changed in the meantime asks before overwriting.
- **Example sentences.** **Add example sentence** writes the Japanese line, translations and romaji with configurable
  icons and order.
- **Views inside notes.** Vocab card, word forms, chapters of a book, notes of a chapter or collection, verbs by type
  and an actions block, each updating as the vault changes.
- **Home note and side panel.** Counts per note type, recently changed notes, the chapter worked on last, and a side
  panel with actions, context and neighbours of the active note.
- **Templates you own.** Templates are notes in your template folder. Manabi never overwrites a template you edited;
  updates are offered with a diff, and **Validate templates** reports problems.
- **Flashcards and links.** An optional flashcard line in Spaced Repetition format, and automatic links from words,
  forms and readings to their notes while you read (the note text is never changed).
- **Note review.** New vocab, kanji, grammar and own notes get review tags, so Spaced Repetition's note review lists
  them, also per chapter. See [Note review with Spaced Repetition](#note-review-with-spaced-repetition).

All settings are described in [docs/configuration.md](docs/configuration.md).

## Works well with

None of these plugins is required; Manabi detects them and adapts.

| Plugin | What Manabi does with it |
|--------|--------------------------|
| [Translate](https://community.obsidian.md/plugins/translate) | Suggests English and native-language meanings and sentence translations in the forms. Suggestions are always editable and never delay Create. |
| [Spaced Repetition](https://community.obsidian.md/plugins/obsidian-spaced-repetition) | Reviews the flashcard lines Manabi writes. Manabi follows its separators and flashcard tag and keeps its review comments untouched. Its note review lists the notes Manabi tags for review. |
| Banner and icon plugins (for example Pixel Banner, Iconic) | Book properties starting with `banner` and `icon` are copied to new chapters and exercises (configurable). |
| Virtual Linker | Manabi writes the `linker-include` tag and the forms as aliases, so Virtual Linker can link them. While Virtual Linker is enabled, Manabi's own automatic links are off by default, to avoid linking words twice; you can still turn them on. |

## Note review with Spaced Repetition

With **Note review** on (the default), new vocab, kanji, grammar and own notes get review tags
([#16](https://github.com/MMoMM-org/obsidian-manabi/issues/16)): the note's kind tag mirrored under the review
root (`manabi/vocab/noun` becomes `fukushuu/vocab/noun`) plus one tag per chapter (`fukushuu/chapter/<code>`).
Collections, books, chapters and exercises get none. Turn review tags off per note type in Settings → Reviews.

1. Look up the review root in Settings → Reviews: the "Review tag format" help line shows "Tags in use". While
   **Follow Spaced Repetition** (Settings → Flashcards) is on and Spaced Repetition has a "Tags to review" entry, the
   root is Spaced Repetition's first "Tags to review" entry (`#review` in a fresh install), so there is nothing to add
   there. Otherwise the root is Manabi's **Review tag** (default `fukushuu`); add it to "Tags to review". To use
   `fukushuu` while following Spaced Repetition, either put `#fukushuu` first in "Tags to review", or turn **Follow
   Spaced Repetition** off and add `#fukushuu`. Manabi never changes Spaced Repetition's settings.
2. Create notes as usual. Spaced Repetition lists new notes after its next sync, for example when you click its status
   bar item or run **Review a note**.
3. For a chapter deck, add `#<root>/chapter/<code>` as another entry to "Tags to review" (for the root `fukushuu`:
   `#fukushuu/chapter/msa1c01`). That chapter's notes form their own deck and stay in the root's deck too.

**Toggle review tag**, offered only while **Note review** is on, adds the active vocab, kanji, grammar or own note's
review tags, or removes every tag under the review root. Spaced Repetition's scheduling properties (`sr-due`,
`sr-interval`, `sr-ease`) stay. Changed review settings apply to new notes only; saving a note in Manabi's edit form
keeps its review tags in line with its kind and chapters.

## Privacy

Manabi works entirely inside your vault: no network APIs, no telemetry, no data outside your vault. The only way text
can leave your device is through the optional Translate plugin, with the provider you configured there. Details in
[PRIVACY.md](PRIVACY.md); security reporting in [SECURITY.md](SECURITY.md).

## Note schema

Manabi notes are ordinary Markdown notes. A note's kind is identified by its tag; `R` is the tag root setting (default
`manabi`). Notes in the template folder are never treated as Manabi notes.

| Kind | Kind tag | Main properties |
|------|----------|-----------------|
| Vocab | `R/vocab/<verb\|noun\|adjective\|adverb\|other>` | `reading`, `kanji_form`, `romaji`, `meaning_en`, `meaning_native`, `description`, `verb_class`, `adjective_class`, `forms_*` |
| Kanji | `R/kanji` | `on_readings`, `kun_readings`, `meaning_en`, `meaning_native`, `strokes`, `jlpt` |
| Grammar | `R/grammar` | `pattern`, `jlpt`, `description` |
| Collection | `R/collection` | `collection_code`, `description` |
| Own note | `R/note` or `R/note/<sub>` | `description` |
| Book | `R/book` | `book_code`, `book_name`, `book_family`, `book_type`, `book_level`, `next_chapter` |
| Chapter | `R/chapter` | `book`, `book_code`, `chapter_no`, `chapter_code`, copied book properties |
| Exercise | `R/exercise` | `chapter`, `book_code`, `chapter_code`, copied book properties |

Most kinds also carry `aliases` and `created`. Context tags tie notes together: `R/book/<code>` and
`R/chapter/<code>` (set from the book or chapter a note is created in) and `R/collection/<code>` (added by hand).
Other tags: `linker-include` on vocab, kanji and grammar notes, the flashcard tag (default `ankikaado`) when a
flashcard line is written, and `handsoff`, which you set on a note Manabi must never write to.

Settings live in `<vault>/<config folder>/plugins/manabi/data.json` with a schema version; older data is migrated on
load, and data from a newer version is shown read-only and never overwritten.

## Coming from a Templater vault

Manabi does not convert an existing vault and does not run Templater, Dataview or Meta Bind code. If your study notes
come from a scripted setup:

- **Retag notes you want Manabi to recognise.** Only the kind tags above count (for example `manabi/vocab/noun`,
  `manabi/kanji`); notes without them are left alone and do not appear in views or links. Set the tag root first if
  you use another one.
- **Move or rename properties** to the names in the schema; Manabi reads its own property names only.
- **Old script blocks stay as they are.** Remove Templater commands, `dataview`/`dataviewjs` blocks and Meta Bind
  buttons once Manabi's views replace them; Manabi neither runs nor rewrites them.
- **Check folder templates and new-file triggers.** Templater folder templates, "trigger on new file creation" or a
  Folder Notes template path can rewrite notes Manabi creates. Turn them off for Manabi's folders, or remove them
  when you uninstall Templater.
- **Disable automatic plugins you no longer need,** such as Virtual Linker if Manabi's own links replace it.

Try it on a copy of your vault first.

## Installation

Manabi requires Obsidian 1.15.0 or later (desktop or mobile).

### Community Plugins (after listing)
1. Open Obsidian Settings → Community Plugins
2. Search for "Manabi"
3. Install and enable

### Manual
1. Download `main.js`, `manifest.json`, and `styles.css` from the [latest release](https://github.com/MMoMM-org/obsidian-manabi/releases/latest)
2. Create folder `<vault>/.obsidian/plugins/manabi/`
3. Copy the downloaded files into that folder
4. Restart Obsidian and enable the plugin

### BRAT (Beta)
1. Install [BRAT](https://github.com/TfTHacker/obsidian42-brat)
2. Add beta plugin: `MMoMM-org/obsidian-manabi`

## Development

```bash
git clone https://github.com/MMoMM-org/obsidian-manabi.git
cd obsidian-manabi
git config core.hooksPath .githooks
npm install
npm run dev            # Watch mode, deploys into the test vault test/Manabi-Test
npm run build          # Type check + production build
npm test               # Unit and integration tests (includes the traceability gate)
npm run test:coverage  # Tests with coverage thresholds (SDD "Test gates")
npm run lint           # eslint (obsidianmd rules) on src/ + stylelint on styles.css
npm run test:mutation:core   # Stryker, src/core ≥ 85 %; also :modules (≥ 90 %) and :kinds (≥ 80 %)
```

`npm run lint` also runs stylelint with `stylelint-no-unsupported-browser-features` over `styles.css`, reproducing the
Obsidian community-plugin bot's CSS browser-compat check locally against the `browserslist` field in `package.json`.

### Test vault

Open `test/Manabi-Test/` as a vault in Obsidian. `npm run dev` copies the build into its `.obsidian/plugins/manabi/` folder
on every rebuild, and the bundled Hot-Reload plugin reloads Manabi automatically. Do not edit or symlink the files in
that folder by hand; the build owns them.

Live tests against a running Obsidian (`npm run test:live`) are described in
[docs/live-testing.md](docs/live-testing.md).

### Demo vault

`manabi-demo/` is a sample vault with vocabulary, grammar, collections and textbooks from two series (Genki, Marugoto) in Manabi's note format,
with the Catppuccin theme and a few community plugins (Spaced Repetition, Style Settings, Minimal Theme Settings,
Homepage, Another Quick Switcher, Notebook Navigator; licences in `manabi-demo/THIRD-PARTY-NOTICES.md`). On a macOS host,
`npm run build && npm run demo:open` opens a copy of it with the built plugin in a throw-away Obsidian instance. To open
it as a vault yourself, copy `main.js`, `manifest.json` and `styles.css` from `npm run build` into its
`.obsidian/plugins/manabi/` folder (see `manabi-demo/README.md`). It is generated by `npm run demo:build`, which copies
the notes tagged `manabi/demo` from the author's study vault and refuses to write anything Manabi does not write
or that looks private (run `npm run vendor` once first);
`npm run demo:check-links` reports its dead web links. See [scripts/README.md](scripts/README.md).

### Release gates

CI (`.github/workflows/lint.yml`, on pull requests and `main`) runs type check, build, tests with coverage thresholds,
the static guard and bundle scan (`test/guards.test.ts`), the strict traceability gate and lint. Every PRD acceptance
criterion must be named in a test title; the device-only criteria are recorded in
[test/manual/results.md](test/manual/results.md). `npm test` enforces full coverage (`TRACEABILITY_STRICT=0` prints the report only). The
community-plugin rules checkable locally, and the items still open before submission, are in
[docs/submission-checklist.md](docs/submission-checklist.md).

## License

MIT - see [LICENSE](LICENSE)
