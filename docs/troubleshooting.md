# Troubleshooting

This page is for Manabi users when something does not work as expected. Each section names a symptom, the usual
cause and what to do, and links to the page with the details.

## Manabi does not show up after installing

- Community plugins can only be installed and turned on while Obsidian's **Restricted mode** is off (Settings →
  Community plugins).
- After a manual install or BRAT, turn Manabi on under Settings → Community plugins → Installed plugins.
- Manabi needs Obsidian 1.15.0 or later. Your version is shown under Settings → General.

Manabi is running when its commands (**New vocab**, **New note…**, **Initialize vault**) appear in the command palette
and its ribbon icon (tooltip "New note") is in the left ribbon.

## The setup offer does not appear

Manabi offers the setup once, the first time it starts in a vault. If you dismissed it, or it did not show, run the
**Initialize vault** command from the command palette. It opens the preview directly and creates only what is missing.
See [Set up your vault](getting-started.md#set-up-your-vault).

If the preview marks an item **conflict**, something else is in the way (for example a file where a folder belongs).
The item is skipped; rename what is in the way and run **Initialize vault** again.

## A note is not treated as a Manabi note

Views, the side panel and automatic links ignore a note without a kind tag. A note's kind comes from its kind tag only:
not its folder or file name.

- Check that the note has a kind tag such as `#manabi/kanji`, in the `tags` property or as an inline tag. See
  [How Manabi recognizes a note](note-kinds.md#how-manabi-recognizes-a-note).
- If you changed **Tag root**, notes keep their old root and are only recognized again once their tags use the new
  one. A new tag root takes effect after you reload Manabi or restart Obsidian. See [Notes](configuration.md#notes).
- Notes in the template folder and saved template versions (`*.new.md`) are never Manabi notes.

Notes you wrote before Manabi need its kind tags and property names first; see
[Migrating an existing vault](migrating-an-existing-vault.md).

## The New chapter command is missing

**New chapter** is offered only while a book note or one of its chapters is open, because a chapter needs its book.
Open the book first, or use **Add chapter** in the book note. See [Add a chapter](getting-started.md#add-a-chapter).

## Automatic links are missing

- **Automatic links** is off by default while the Virtual Linker plugin is enabled. Turn it on in Settings → Linking,
  or disable Virtual Linker. See [Linking](configuration.md#linking).
- Links are shown in Live Preview and the Reading view only, never on the line your cursor is on, and not inside code,
  existing links, URLs, embeds, tags, math, comments, HTML or properties.
- Notes in an **Excluded folder**, and notes larger than 500 KB, get no automatic links.
- Only vocab, kanji and grammar notes are link targets, by their titles and aliases.

## Automatic links point to the wrong note

Japanese has no spaces between words, so Manabi links the longest title or alias it finds at each position. Part of a
longer word can be linked, for example the どう in しょくどう when there is a note どう but none for 食堂. Set an
Obsidian link yourself (`[[食堂]]`), create the note for the longer word, or exclude the folder. See
[Limits](note-kinds.md#limits).

A word with a double underline belongs to several notes, and a click opens the first of them. Hover over the word,
right-click it or press and hold it on a phone for all of them, or change **Target order** in Settings → Linking. See
[Words with several notes](note-kinds.md#words-with-several-notes).

## The linking settings are gone from the main settings page

They are on their own page now: open the **Linking** entry in Settings → Manabi. Its value shows whether automatic links
are on. See [Linking](configuration.md#linking).

## Words are linked twice

Manabi's automatic links and Virtual Linker are both on. The **Double linking** warning in Settings → Linking offers
**Open virtual linker settings**; turn off linking in one of the two plugins.

## No meaning suggestions in the forms

Suggestions come from the Translate plugin. While it is not installed or not configured, the suggestion toggles in
Settings → Languages and translation show off and cannot be changed. Install and configure Translate, then check that
**English suggestions** and **Native-language suggestions** are on. See
[Languages and translation](configuration.md#languages-and-translation).

## Flashcards or notes do not show up in Spaced Repetition

- **Flashcard lines:** Spaced Repetition must be installed and enabled to review them. The line under **Follow Spaced Repetition**
  (Settings → Flashcards) shows the format Manabi writes. See [The flashcard line](flashcards-and-review.md#the-flashcard-line).
- **Note review:** Spaced Repetition's "Tags to review" must contain the review root Manabi uses. Settings → Reviews
  shows the tags in use and where the root comes from. See
  [Set up the review in Spaced Repetition](flashcards-and-review.md#set-up-the-review-in-spaced-repetition).
- Spaced Repetition lists new notes after its next sync, for example when you click its status bar item.
- Changed review settings apply to new notes only.

## Creating a note fails with a template problem

When a note's template is invalid, the form shows the problem and writes nothing. **Open template** opens it to fix
it; **Use default once** creates this note from the built-in default. Run **Validate templates** to check all
templates at once. See [Validate templates](templates.md#validate-templates).

## A new note is rewritten after it is created

Templater folder templates, Templater's "trigger on new file creation" or a folder-notes template can rewrite the
notes Manabi creates. Turn them off for Manabi's folders. See
[Switch off what rewrites new notes](migrating-an-existing-vault.md#switch-off-what-rewrites-new-notes).

## Still stuck

Open an issue on [GitHub](https://github.com/MMoMM-org/obsidian-manabi/issues) with your Obsidian and Manabi
versions, what you did, and what you expected.

## Next

- [Getting started](getting-started.md): set up Manabi and create your first notes.
- [Settings](configuration.md): every setting, section by section.
