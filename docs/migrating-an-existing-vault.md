# Migrating an existing vault

This guide is for learners who already have Japanese study notes in Obsidian and want Manabi to use them: at the end
you know what Manabi needs from each note, how to connect notes to books and chapters, and how to check the result.

Manabi does not convert notes. It reads tags and properties, so you change your notes yourself (by hand, or with a
bulk-edit tool of your choice). Manabi does not run code from other plugins either, for example Templater, Dataview or
Meta Bind blocks.

## Work on a copy

Make a backup of your vault, or try the steps on a copy first. Retagging and renaming properties touches many notes,
and a copy lets you start over.

## Set up Manabi next to your notes

Run the setup: it is offered once on the first start (in a vault with notes, as a notice with an **Initialize vault**
button), or run the **Initialize vault** command. The preview marks each folder, template and the home note as
**create**, **keep** or **conflict**. Manabi creates only what is missing and never changes or overwrites existing
files. You can choose the folder names before that (**Back** in the preview), so Manabi can use the folders your
notes are already in. See [Set up your vault](getting-started.md#set-up-your-vault).

Folders do not decide a note's kind, so your notes can stay where they are. Only the template folder matters: notes in
it are never treated as Manabi notes, so do not keep study notes there.

## Decide per note kind

Manabi has eight note kinds: vocab, kanji, grammar, collection, personal note, book, chapter and exercise. Go through
your note types and decide which Manabi kind each one becomes, for example word notes become vocab, notes about a
grammar point become grammar, and free notes become personal notes. Notes that fit no kind can stay as they are; Manabi
ignores them. See [Note kinds](note-kinds.md) for what each kind is for.

## Add the kind tags

Manabi knows a note's kind only from its kind tag, for example `manabi/vocab/noun`, `manabi/kanji` or
`manabi/grammar`. Vocab needs the word type in the tag: `verb`, `noun`, `adjective`, `adverb` or `other`. The full
table is in [How Manabi recognizes a note](note-kinds.md#how-manabi-recognizes-a-note).

- The tag can be in the `tags` property or anywhere in the note as an inline tag (`#manabi/kanji`). Both count.
- Case does not matter for Latin letters.
- The first part of the tag is the **Tag root** setting (Settings → Notes, default `manabi`). If you want another
  root, set it before you retag. A new tag root takes effect after you reload Manabi or restart Obsidian.

Tag a note `handsoff` as well if Manabi should not edit it: **Edit vocab** then opens read-only and
**Toggle review tag** refuses it. The note still shows up in views. See
[The handsoff tag](note-kinds.md#the-handsoff-tag).

## Map your properties

Manabi reads only its own property names. Move or rename your properties to them; other properties stay in the note
and Manabi ignores them. The most important ones:

- **Vocab**: `reading`, `romaji`, `meaning_en`, `meaning_native`, `description`; for verbs `verb_class` (`godan`,
  `ichidan` or `irregular`), for adjectives `adjective_class` (`i` or `na`).
- **Kanji**: `meaning_en`, `meaning_native`, `on_readings`, `kun_readings`, `strokes`, `jlpt`.
- **Grammar**: `pattern`, `description`, `jlpt`.
- **Book**: `book_code`, plus `book_name`, `book_type`, `book_family` and `book_level`.
- **Chapter**: `book_code`, `chapter_code`, `chapter_no`.

The full list per kind is in [Properties and tags](note-kinds.md#properties-and-tags). Write numbers (`strokes`,
`chapter_no`) as numbers.

## Books and chapters

Books, chapters and the notes in them are connected by codes, not by folders or links:

- A **book** has a `book_code`, for example `GenSV1`.
- A **chapter** has the `book_code` of its book, its own `chapter_code` (Manabi's chapters use `<book code>C<number>`,
  for example `GenSV1C00`) and a `chapter_no`. The book's chapter list shows the chapters with the same `book_code`,
  ordered by `chapter_no`.
- A **note belongs to a chapter** through the tag `manabi/chapter/<chapter code>`, and to a book through
  `manabi/book/<book code>`. Codes are written in lowercase in tags, for example `manabi/chapter/gensv1c00`.
- A **note belongs to a collection** through the tag `manabi/collection/<collection code>`; the collection note has the
  `collection_code`.

If you have many chapters, you can also create new book and chapter notes with Manabi (**New book**, then
**Add chapter** in the book note) and add the chapter tags to your existing notes.

## Replace query and script blocks

Old query and script blocks (Dataview, Templater, Meta Bind and similar) stay in your notes as they are; Manabi
neither runs nor removes them. Manabi's views are code blocks you can add to an existing note of the matching kind:

| Code block | Shows | Add to |
|------------|-------|--------|
| `manabi-vocab` | The vocab card: reading, romaji, meanings, class | Vocab note |
| `manabi-forms` | The verb or adjective forms | Vocab note |
| `manabi-chapters` | The book's chapters by number | Book note |
| `manabi-chapter-notes` | The notes of the chapter, by kind | Chapter note |
| `manabi-collection` | The notes of the collection, or a book's collections | Collection or book note |
| `manabi-actions` | The **Add …** buttons | Book or chapter note |
| `manabi-verbs` | The verbs of one class (`godan`, `ichidan` or `irregular`) | Any note |
| `manabi-home` | Counts, **Continue with**, recent notes | The home note |

A view that needs a property the note does not have (for example a chapter without `chapter_code`) shows which one is
empty. Remove your old blocks once Manabi's views replace them.

New notes come from Manabi's templates. To give them your own layout, edit those templates instead of keeping your old
ones; see [Templates](templates.md).

## Switch off what rewrites new notes

Templater folder templates, Templater's "trigger on new file creation" or a template path in a folder-notes plugin can
rewrite the notes Manabi creates. Turn them off for Manabi's folders.

Disable plugins you no longer need. For example, if Manabi's automatic links replace Virtual Linker, disable Virtual
Linker: while it is enabled, Manabi's automatic links are off by default.

## Check the result

- **Home note** (**Open home note**): the counts per note type should match the notes you tagged.
- **Views**: open a book note and a chapter note; the chapter list and the notes of the chapter should be complete.
- **Side panel** (**Open side panel**): for a migrated note it shows the actions and where the note belongs (book and
  chapter). For a note without a kind tag it says "This plugin does not manage this note."
- **Validate templates**: if you edited Manabi's templates, this checks them without writing anything. It does not
  check your existing notes.
- Create one new note of each kind you use and check that nothing rewrites it.

If a note does not show up, see [A note is not treated as a Manabi note](troubleshooting.md#a-note-is-not-treated-as-a-manabi-note).

## Next

- [Note kinds](note-kinds.md): the kind tags and properties each note needs.
- [Templates](templates.md): give new notes your own layout.
- [Troubleshooting](troubleshooting.md): when a note or a view does not behave as expected.
