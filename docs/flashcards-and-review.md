# Flashcards and review

This guide is for learners who review with the
[Spaced Repetition](https://github.com/st3v3nmw/obsidian-spaced-repetition) plugin: at the end, your vocab and kanji
notes carry a flashcard line, and your vocab, kanji, grammar and personal notes show up in Spaced Repetition's note
review.

Manabi only writes the flashcard lines and the review tags. The reviewing itself, and all scheduling, is done by
Spaced Repetition. Manabi never changes Spaced Repetition's settings.

## The flashcard line

New vocab and kanji notes get one flashcard line under the heading `## Flashcard`, at the end of the note:

![The end of a vocab note: a "Flashcard" heading with the line いらっしゃる:=:gehen/kommen/sein (höflich)](images/flashcard-line.png)
*A vocab note's flashcard line: the word, the both-ways separator and the meaning.*

The line is `<front><separator><back>`, on one line:

| Kind | Front | Back |
|------|-------|------|
| Vocab | The word | The note's description (the meaning) |
| Kanji | The kanji | The meaning in the language the note description uses (see **Native description first**); if that one is empty, the other |

Other kinds (grammar, collections, personal notes, books, chapters, exercises) get no flashcard line.

- **Direction** (Settings → Flashcards) picks the separator. One-way (`:::`) asks for the meaning; both ways (`:=:`,
  the default) also asks for the word.
- No line is written while the back is empty: enter a meaning first.
- In the new vocab and new kanji forms, **Add flashcard line** (on by default) turns the line off for one note, and
  **Flashcard preview** shows the line before you create the note.
- With the line, the note also gets the flashcard tag (default `#ankikaado`), because Spaced Repetition only reads
  tagged notes.
- **Flashcard line** (Settings → Flashcards) turns flashcard lines off for all new notes.

### What an edit keeps

When you save a vocab note in the edit form (the **Edit vocab** command, or **Edit** in the side panel), Manabi
rewrites its flashcard line from the new values, or adds one when the note has none. It does so only when the front or
the back changed and the back is not empty; otherwise the card line stays as it is:

- Spaced Repetition's review data at the end of the line (`<!--SR:…-->`) is kept as it is, so your schedule stays.
- The line is found by the front it had when the form opened, written with either the separators in use or `:::` /
  `:=:`.
- A note without any flashcard line gets one, under its `## Flashcard` heading or under a new one at the end.
- Manabi never adds a second card. It saves the properties and shows "Properties saved; flashcard line not updated."
  when the note has no line with the front it had when the form opened but does have another line with text before
  a separator Manabi knows (the separators in use, `:::` or `:=:`), for example your own card `食べる:::to eat` in the
  note of 飲む. The same happens when two lines have that front. Cards in other formats, such as multi-line cards
  with `?` or cloze cards, do not stop Manabi from writing its line.
- While **Flashcard line** is on and the flashcard tag is not empty, the tag is added when the line is in the note,
  and never removed: your own cards may rely on it.

## Following Spaced Repetition

**Follow Spaced Repetition** (Settings → Flashcards, on by default) makes Manabi use what you set in Spaced
Repetition:

- its separators for one-way and both-ways single-line cards,
- its first flashcard tag,
- its first "Tags to review" entry as the review root (see below).

A setting Spaced Repetition does not have falls back to Manabi's own: `:::` and `:=:`, the **Flashcard tag** and the
**Review tag**. If Spaced Repetition's one-way and both-ways separators are the same, Manabi uses `:::` and `:=:`,
because the two kinds of card could not be told apart. While Spaced Repetition is not installed or not enabled, the
toggle shows off and cannot be changed, and Manabi writes lines in the format Spaced Repetition uses by default, so
they work as soon as you install it. The line under the toggle shows the format in use. See [Settings](configuration.md) for each case.

## Review tags

Spaced Repetition's note review lists every note that has a tag from its "Tags to review" list, or a tag under one.
With **Note review** on (the default), Manabi gives new vocab, kanji, grammar and personal notes review tags under the
review root ([#16](https://github.com/MMoMM-org/obsidian-manabi/issues/16)):

- the note's kind tag, moved under the review root: `manabi/vocab/noun` becomes `fukushuu/vocab/noun`,
- one tag per chapter the note belongs to: `manabi/chapter/<code>` becomes `fukushuu/chapter/<code>`.

![The properties of a vocab note: the tags manabi/vocab/verb, linker-include, ankikaado and the review tag fukushuu/vocab/verb](images/review-tags.png)
*A vocab note's tags: the kind tag, the flashcard tag and the review tag.*

Collections, books, chapters and exercises get no review tags. You can turn review tags off per kind under
Settings → Reviews.

### Set up the review in Spaced Repetition

1. Look up the review root in Settings → Reviews. The "Review tag format" line above **Review tag** shows "Tags in use"
   and where the root comes from.
   - While **Follow Spaced Repetition** is on and Spaced Repetition has a "Tags to review" entry, the root is its
     first "Tags to review" entry (`#review` in a fresh install of Spaced Repetition). There is nothing to add.
   - Otherwise the root is Manabi's **Review tag** (default `fukushuu`). Add `#fukushuu` to Spaced Repetition's
     "Tags to review".
   - To use `fukushuu` while following Spaced Repetition, either put `#fukushuu` first in "Tags to review", or turn
     **Follow Spaced Repetition** off and add `#fukushuu`.
2. Create notes as usual. Spaced Repetition lists new notes after its next sync, for example when you click its
   status bar item or run its **Review a note** command.
3. For a chapter deck, add `#<root>/chapter/<code>` as another "Tags to review" entry, for example
   `#fukushuu/chapter/msa1c01`. That chapter's notes form their own deck and stay in the root's deck too.

If Spaced Repetition's first "Tags to review" entry is Manabi's tag root or lies under it (for example `#manabi`),
Manabi uses its own review tag instead, because such a tag would read as a Manabi tag. The line in Settings → Reviews
then says so.

### What changes later

- Changed review settings apply to new notes only.
- Saving a note in the edit form keeps its review tags in line with its kind and chapters. A note without review tags
  gets none from an edit.
- Spaced Repetition's scheduling properties (`sr-due`, `sr-interval`, `sr-ease`) are never touched.

## Toggle review tag

The **Toggle review tag** command, offered only while **Note review** is on, adds or removes the review tags of the
active note. The active note must be a vocab, kanji, grammar or personal note.

- A note with any tag under the review root loses all of them, including sub-tags you added by hand.
- A note without one gets the review tags of its kind tag and chapter tags.

A notice lists the tags that were added or removed, or says why nothing changed: the note is tagged `handsoff`, it
has no kind tag in its properties, or there is no valid review tag.

## Next

- [Settings](configuration.md): every flashcard and review setting.
- [Note kinds](note-kinds.md): what each kind of note holds.
