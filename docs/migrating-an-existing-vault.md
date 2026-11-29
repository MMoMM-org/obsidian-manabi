# Migrating from a Templater vault

This guide is for learners whose Japanese notes come from a scripted setup (Templater, Dataview, Meta Bind, CustomJS,
QuickAdd): at the end you know what Manabi needs from your existing notes and what to switch off so that both do not
get in each other's way.

Manabi does not convert an existing vault and does not run Templater, Dataview or Meta Bind code. Try the steps below
on a copy of your vault first.

## Set up Manabi next to your notes

Run the setup (it is offered on first start, or run **Initialize vault**). It shows a preview first, creates only the
folders, templates and home note that are missing and never changes existing files. In the setup dialog you can
choose the folder names, so Manabi can use the folders your notes are already in. See
[Getting started](getting-started.md).

## Tag the notes Manabi should recognize

Manabi knows a note's kind only from its kind tag, for example `manabi/vocab/noun` or `manabi/kanji`. Notes without
one are left alone: they do not appear in Manabi's views and get no automatic links. The table of kind tags is in
[Note kinds](note-kinds.md#how-manabi-recognizes-a-note).

If your notes already use another first tag segment, set **Tag root** (Settings → Notes) before you retag, and reload
Manabi afterwards.

## Rename properties

Manabi reads its own property names only, for example `reading`, `romaji`, `meaning_en` and `meaning_native` on a
vocab note. Move or rename the properties of your notes to those names; the full list per note type is in
[Note kinds](note-kinds.md#properties-and-tags). Other properties stay in your notes, Manabi ignores them.

## Replace script blocks

Old script blocks stay as they are: Manabi neither runs nor rewrites Templater commands, `dataview` or `dataviewjs`
blocks or Meta Bind buttons. Remove them once Manabi's views replace them. A view is a code block such as
`manabi-vocab` (the vocab card) or `manabi-chapter-notes` (the notes of a chapter); you can add one to an existing
note of the matching kind. Each view is described with its note type in [Note kinds](note-kinds.md).

To give new notes your own layout, edit Manabi's templates instead of keeping Templater templates; see
[Templates](templates.md).

## Switch off what rewrites new notes

Templater folder templates, Templater's "trigger on new file creation" or a template path in a folder-notes plugin
can rewrite the notes Manabi creates. Turn them off for Manabi's folders, or remove them when you uninstall
Templater.

Disable the plugins you no longer need. For example, if Manabi's own automatic links replace Virtual Linker, disable
Virtual Linker: while it is enabled, Manabi's automatic links are off by default.

## Next

- [Getting started](getting-started.md): set up Manabi and create your first notes.
- [Note kinds](note-kinds.md): the kind tags and properties each note needs.
- [Templates](templates.md): give new notes your own layout.
