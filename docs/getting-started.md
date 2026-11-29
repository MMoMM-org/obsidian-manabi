# Getting started

This guide is for new Manabi users: at the end you have Manabi set up in your vault, a first vocab note, a book with
a chapter, a note in that chapter, and you know where the views and the side panel show your notes.

## Install Manabi

Install and turn on Manabi (Obsidian 1.15.0 or later) as described in [Installation](installation.md).

If you want to try Manabi before you use it on your notes, install it in a new, empty vault, or keep a separate vault
just for your study. To see Manabi with sample notes and supporting plugins first, open the demo vault; see
[The demo vault](installation.md#the-demo-vault).

## Set up your vault

Manabi keeps its notes in a set of folders, uses templates to write them, and has a home note (`Manabi.md`, in the
vault root by default). Setting up creates whatever is missing. It never overwrites a file or folder that already
exists.

The first time Manabi starts in a vault, it offers the setup once:

- In an empty vault, the **Set up Manabi** dialog opens. Choose **Initialize** to go to the preview, **Choose folder
  names first** to change the folder names before that, or **Not now**.
- In a vault that already has notes, a notice says "Manabi can set up folders and templates in this vault" with an
  **Initialize vault** button.

You can start the setup at any time with the **Initialize vault** command. It opens the preview directly; **Back**
leads to the folder names.

The preview lists every folder, template and the home note, each marked **create** (missing, will be created),
**keep** (already there) or **conflict** (something else is in the way; it is skipped). Nothing is written until you
choose **Create** (the button shows the number of items). When everything exists already, the button says **Finish**.

![The "Initialize vault: preview" dialog: every folder, the templates and the home note are marked "keep" because they already exist, with the buttons Back, Cancel and Finish](images/setup-preview.png)

*The setup preview: each item is marked create, keep or conflict before anything is written.*

After the run, the dialog shows how many items were created, kept or in conflict. For each conflict it says what to
rename before you run **Initialize vault** again. From here, **Open home** opens the home note and **Create your
first vocab** opens the vocab form.

The folder names can be changed later in Manabi's settings; see [Settings](configuration.md).

## Create your first vocab note

There are several ways to start a new note:

- the **New vocab** command (each note type has its own command, for example **New book**),
- the **New note…** command, which opens the type picker,
- the ribbon icon **New note** (shown while **Ribbon icon** is on in the settings), which also opens the type picker,
- **New Manabi note here** in the menu of a folder in the file explorer (right-click the folder). In a Manabi folder or
  one of its sub-folders, the picker shows that folder's note type first; a personal note created from the notes folder
  or one of its sub-folders is saved in that folder,
- **Create your first vocab** in the setup report, or on the home note while you have no Manabi notes yet.

The type picker lists all note types. Type to filter, then pick one with the mouse or the arrow keys and Enter.

![The type picker with the note types Vocab, Kanji, Grammar, Collection, Note, Book, Chapter and Exercise, each with a short hint](images/type-picker.png)

*The type picker: type to filter, then pick a note type.*

The form opens in its own tab. Enter the word, choose its type (verb, noun, adjective, adverb or other) and fill in
what you know:

- **Reading** appears when the word contains kanji. Enter it in kana.
- **Romaji** is filled in from the reading. A field you type in yourself is marked "edited" and keeps your text.
- The meaning fields (English and your native language) can get suggestions from the
  [Translate](https://community.obsidian.md/plugins/translate) plugin when it is installed and set up; otherwise you type
  the meaning.
- For kanji that have no kanji note yet, you can tick **Create kanji note** to create one at the same time.
- **More** holds the description and the flashcard line.

![The "New vocab" form for 飲む: type Verb, the reading のむ, the romaji nomu filled in automatically, empty meaning fields, the verb class and a "Create kanji note 飲" option](images/form-new-vocab.png)

*The new vocab form: the reading and romaji are filled in, the meanings are still empty.*

Keyboard use in forms:

- **Ctrl+Enter** (**Cmd+Enter** on macOS) creates the note, as the **Create** button does.
- **Enter** in a one-line field moves to the next field. In a multi-line field it starts a new line.
- **Esc** in a field closes the form without creating anything, as **Cancel** does.
- While you type with a Japanese input method, Enter confirms your input and does nothing else.

When you choose **Create**, Manabi writes the note into the vocab folder and opens it in a new tab. The setting
**Open after create** changes where it opens.

[Note kinds](note-kinds.md) describes every note type and its fields.

## Add a book

A book note stands for a textbook or another study resource. Create it with the **New book** command, the type
picker, or **Add a book** on the home note while you have no Manabi notes yet.

The book form asks for its name, type (study, work or utility), family and level (for example "Genki" and "Vol 1"),
and a book code. Manabi proposes a free code from the family, type and level; you can type your own. The book code
starts the names of the book's chapters. The preview at the bottom shows the folder the book goes into.

The new book note has buttons to add notes to the book and a list of its chapters:

![The book note "Genki Vol 1" with the buttons Add chapter, Add collection, Add note and Add vocab, followed by its learning material](images/note-book.png)

*A book note: the add buttons at the top, its learning material below.*

## Add a chapter

Create a chapter from its book: choose **Add chapter** in the book note, or open the book note and choose
**＋ Add chapter** in the side panel. While a book has no chapters, its chapter list shows another **Add chapter**
button.

> [!NOTE]
> Do not use the **New chapter** command for now: it does not take the open book, so the form cannot create the
> chapter ([issue #26](https://github.com/MMoMM-org/obsidian-manabi/issues/26)).

The chapter form shows the book as locked. **Number** is the next free number in this book; change it if you want.
Enter the chapter's title. The preview shows the file name: the book code, `C`, the two-digit number and the title,
for example `GenSV1C01 - New Friends`.

![The "New chapter" form: the book "Genki Vol 1 · GenSV1" is locked, the number 1 is filled in automatically, the title is "New Friends", and the preview shows the chapter's path in the books folder](images/form-new-chapter.png)

*The new chapter form: the book is locked and the next free number is filled in.*

The chapter appears in the book note's chapter list right away.

## Add notes to the chapter

The chapter note has buttons for the notes that belong in a chapter: **Add vocab**, **Add grammar**, **Add exercise**,
**Add collection** and **Add note**. A form opened from these buttons, or from the side panel while the chapter is
open, is linked to the chapter: the new note gets the chapter's tags. The commands **New vocab**, **New kanji**,
**New grammar**, **New collection** and **New personal note** do the same while the chapter note is the active note.

Under **Notes of this chapter**, the chapter lists its notes grouped by type. A new note shows up there as soon as it
is created.

![The chapter note "GenSV1C00 - Greetings and Numbers": a box naming the book Genki Vol 1, the add buttons, the chapter information, and under "Notes of this chapter" one grammar note](images/note-chapter.png)

*A chapter note: its book, the add buttons and the notes of the chapter.*

## Views and the side panel

Manabi shows your notes in views inside the notes themselves. They update when you add, change or remove notes.

- **Book note**: the add buttons and the list of chapters, by number.
- **Chapter note**: the add buttons and the notes of the chapter, by type. It also points out a missing book and
  links in the chapter to notes that no longer exist.
- **Home note**: how many notes of each type you have, **Continue with** (the chapter of the last changed note that
  belongs to a chapter) and the notes you changed recently (books and chapters not included). Open it with the
  **Open home note** command. While you have no Manabi notes, it shows a welcome with **Create your first vocab** and
  **Add a book**. The view is the `manabi-home` code block in the home note.

The side panel follows the note you are reading. Open it with the **Open side panel** command; it opens in the right
sidebar. For a Manabi note it shows:

- the actions for this note, for example **＋ Add vocab to GenSV1C00** for a chapter (with the chapter's code, or
  just **＋ Add vocab** when it has none), or **✎ Edit vocab** for a vocab note,
- **Where this note belongs**: book, chapter and the note itself,
- for a chapter, its neighbours (with **＋ Add** for the next chapter when there is none yet) and the notes in it,
- **＋ New Manabi note…**, **Continue with** and the recently changed notes (collapsed).

![The side panel for the chapter GenSV1C00: add buttons for vocab, grammar and exercise, the book and chapter it belongs to, "no next chapter yet" with an Add button, the grammar note in this chapter, and Continue with](images/side-panel.png)

*The side panel for a chapter: its actions, where it belongs, its neighbours and its notes.*

## Next

- [Note kinds](note-kinds.md): every note type, its form fields and what Manabi writes.
- [Flashcards and review](flashcards-and-review.md): turn your notes into flashcards and review them.
- [Migrating an existing vault](migrating-an-existing-vault.md): if you already have Japanese study notes.
