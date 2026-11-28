# Templates

This guide is for Manabi users who want new notes to look different: at the end you can edit a note template, use
its placeholders, check your templates for mistakes and take over newer templates from a Manabi update without
losing your changes.

## The template folder

Every new note is made from a template: a plain note in the template folder, one per note type. The folder is set in
**Settings → Manabi → Folders → Template folder** (default `サポート - (Support)/テンプレート - (Templates)`); a
change takes effect after you reload Manabi or restart Obsidian. **Initialize vault** writes the templates when they
are missing.

| Template | Used for |
|----------|----------|
| `vocab.md` | Vocab notes |
| `kanji.md` | Kanji notes |
| `grammar.md` | Grammar notes |
| `collection.md` | Collections |
| `note.md` | Personal notes |
| `book.md` | Books |
| `chapter.md` | Chapters |
| `exercise.md` | Exercises |
| `home.md` | The home note |

Notes in the template folder are never treated as Manabi notes: views and automatic links ignore them. If a template
is missing when you create a note, Manabi uses its built-in default and shows a notice with a **Restore template**
button.

## Editing a template

Open a template from the folder, or with **Open** on the Templates page of the settings (see
[Settings](configuration.md)). Change it like any other note: add headings, callouts, code blocks, or properties of
your own. Your changes apply to the notes you create from then on; existing notes stay as they are.

Each default template starts with a help comment (`<!-- manabi:help … -->`). It lists the template's placeholders with
an example each and the properties Manabi adds by itself. The comment is removed from the notes Manabi creates, so you
can keep it.

You do not need to keep Manabi's properties in the template. The properties a form fills in (for example `reading`,
`romaji` and `meaning_en` of a vocab note), the kind tag, the context tags and `created` are added to the new note even
when the template leaves them out. The help comment names them under "Added automatically". See
[Note kinds](note-kinds.md#properties-and-tags) for what each note gets.

## Placeholders

A placeholder is a name in double braces, such as `{{title}}` or `{{reading}}`. Manabi replaces it with the value
from the form when it creates the note. Each template has its own placeholders; the help comment lists them.

- **Insert placeholder** (command) opens a list of the placeholders of the template you are editing, with a
  description and an example each. Type to filter, then choose one to insert it at the cursor. The command is offered
  only while a template from the template folder is the active note.
- `{{#if name}} … {{/if}}` keeps its content only when `name` has a value. The default vocab template uses it for the
  flashcard section: `{{#if card_line}}` … `{{card_line}}` … `{{/if}}`.
- In properties, put a placeholder in quotes: `title: "{{title}}"`.
- A placeholder Manabi does not know is left in the note as written.

Some placeholders, by template:

| Placeholder | Templates | Value |
|-------------|-----------|-------|
| `{{title}}`, `{{created}}`, `{{description}}` | all note types | The note's title (its file name), the creation date, the description |
| `{{reading}}`, `{{romaji}}`, `{{type}}`, `{{kanji_form}}` | vocab | Reading in kana, romaji, word type, kanji spellings |
| `{{meaning_en}}`, `{{meaning_native}}`, `{{card_line}}` | vocab, kanji | The meanings and the finished flashcard line |
| `{{reading_rows}}`, `{{strokes}}`, `{{jlpt}}` | kanji (`jlpt` also grammar) | Table rows of the readings, stroke count, JLPT level |
| `{{pattern}}` | grammar | The grammar pattern |
| `{{book_code}}` | book, chapter, exercise | The book code |
| `{{chapter_code}}` | chapter, exercise | The chapter code |

The list in each template's help comment and in **Insert placeholder** is complete; the home template has none.

## Validate templates

**Validate templates** (command, or the button on the Templates page of the settings) fills every template with
sample values, without writing anything, and shows the result in a notice: "All 9 templates are valid." or, for each
template with problems, what is wrong. It finds properties that are not valid YAML, property values of the wrong
type (for example a word where a number belongs) and placeholders Manabi does not know.

When you create a note and its template is invalid, the form shows the problem and writes nothing. **Open template**
opens the template to fix it; **Use default once** creates this note from Manabi's built-in default instead.

## Check for template updates

A Manabi update can bring newer versions of the built-in templates. Once per Manabi version a notice tells you so,
with a **Check for template updates** button (turn this off with **Template update notices** under Settings → Notes).
You can also run the **Check for template updates** command, or **Check for updates** on the Templates page of the
settings, at any time.

![The Template updates dialog: the kanji template marked "update available" and "unchanged by you", the line differences between the template and the new default, and the buttons Skip this update and Update Kanji](images/template-updates.png)

*Template updates: an unchanged template can be updated in place.*

The **Template updates** dialog lists each template that has a newer default or is missing. Select one to see the
line differences between your template and the new default (lines with `-` go, lines with `+` come). What you can do
depends on the template:

- **Unchanged by you** ("update available"): **Update** with the template's name (for example **Update Kanji**)
  replaces the template with the new default.
- **Edited by you** ("modified"): your template is never overwritten. **Save new default next to it** saves the new
  default as `<name>.new.md` (for example `vocab.new.md`) in the template folder, so you can copy what you need into
  your template. Delete the `.new.md` file afterwards.
- **Missing**: **Restore template** writes the default again.

**Skip this update** keeps your template as it is; that version is not offered again. When nothing is left, the
dialog says "All templates are up to date."

## Going back to a default

To go back to Manabi's default for a template you edited, delete the template (or move it out of the template
folder), then restore it: with **Restore** on the Templates page of the settings, **Restore template** in the Template
updates dialog, or the **Restore template** button of the notice you get when you create a note of that type.

## Next

- [Settings](configuration.md): the Templates page and every other setting.
- [Another Quick Switcher](another-quick-switcher.md): find your notes by romaji and meaning.
