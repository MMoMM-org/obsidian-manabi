# Configuration

Open **Settings → Manabi**. Every setting is saved as soon as you change it,
in `<vault>/<config folder>/plugins/manabi/data.json`. The key in backticks is
the name of the setting in that file; you never need to edit the file by hand.

Most settings apply to the notes you create from then on and leave existing
notes unchanged. Two settings need a reload: after changing them, turn Manabi
off and on under **Settings → Community plugins**, or restart Obsidian.

| Needs a reload | Why |
|----------------|-----|
| Tag root (`tagRoot`) | Manabi recognises its notes by tags with this root; the note index reads it once when Manabi loads. |
| Template folder (`folders.templates`) | The note index leaves the template folder out; it reads the folder once when Manabi loads. |

If the settings were written by a newer version of Manabi, the settings tab
shows them read-only and saves nothing: update Manabi to change them.

## Notes

| Setting | Key | Default | What it does |
|---------|-----|---------|--------------|
| Tag root | `tagRoot` | `manabi` | The first segment of every Manabi tag, for example `#manabi/vocab`. One segment, without `#`, `/` or spaces. Existing notes keep their old root when you change it. Needs a reload. |
| Open after create | `openAfterCreate` | New tab | Where a new note opens: in a new tab, in a split view, or not at all. |
| Copy book properties | `copyBookProperties` | `banner, icon` | New chapters and exercises get the properties of their book whose names start with one of these prefixes, for example the banner. Separate prefixes with commas. |
| Template update notices | `templateNotices` | On | Show a notice when a Manabi update brings a newer version of a bundled template. |
| Ribbon icon | `ribbon` | On | Show the ribbon icon that opens the note type picker. |

## Languages and translation

| Setting | Key | Default | What it does |
|---------|-----|---------|--------------|
| Native language | `languages.native` | None | Your native language. When set, forms show native-language meaning fields next to English. Applies to new notes. |
| English | `languages.english` | On | Show English meaning fields. Applies to new notes. |
| Native description first | `languages.preferNativeDescription` | Off | Use the native-language meaning as the note description when both meanings exist. Applies to new notes. |
| English suggestions | `translate.english` | On | Suggest English meanings through the Translate plugin. Available only while Translate is installed and configured. |
| Native-language suggestions | `translate.native` | On | Suggest native-language meanings through the Translate plugin. Available only while Translate is installed and configured. |

Suggestions are only offered, never written without you: you accept or edit
them in the form. Translate may send the text to the translation service you
configured in it; see [PRIVACY.md](../PRIVACY.md).

## Romaji

| Setting | Key | Default | What it does |
|---------|-----|---------|--------------|
| Generate romaji | `romaji.enabled` | On | Fill in romaji from the reading. Romaji you typed yourself is always kept. |
| Style | `romaji.style` | Doubled vowels | Long vowels as doubled vowels (`toukyou`) or macrons (`tōkyō`). |
| Romaji-to-kana typing help | `romaji.kanaAssist` | Off | In reading fields, romaji you type turns into kana. Type ん before a vowel as `nn` (`kinnenn` → きんえん). |

## Flashcards

| Setting | Key | Default | What it does |
|---------|-----|---------|--------------|
| Flashcard line | `flashcards.enabled` | On | Add one flashcard line to new vocab and kanji notes. Manabi only writes the line; reviewing is done by the Spaced Repetition plugin. |
| Direction | `flashcards.direction` | Both ways | One-way asks for the meaning; both ways also asks for the word. |
| Follow Spaced Repetition | `flashcards.followSr` | On | Use the separators, the first flashcard tag and the first review tag set in Spaced Repetition. Available only while Spaced Repetition is enabled; otherwise the toggle shows off. |
| Flashcard tag | `flashcards.tag` | `ankikaado` | The tag of new flashcard lines while Spaced Repetition is not followed. One tag without spaces or `#`. |

Without Spaced Repetition, Manabi writes lines with the separators Spaced
Repetition uses by default (`:::` one-way, `:=:` both ways), so they work as
soon as you install it. The settings show the format in use.

## Reviews

| Setting | Key | Default | What it does |
|---------|-----|---------|--------------|
| Note review | `reviews.enabled` | On | Add a review tag to new notes so Spaced Repetition's note review lists them. |
| Vocab | `reviews.kinds.vocab` | On | Gets review tags when created. |
| Kanji | `reviews.kinds.kanji` | On | Gets review tags when created. |
| Grammar | `reviews.kinds.grammar` | On | Gets review tags when created. |
| Personal notes | `reviews.kinds.note` | On | Gets review tags when created. |
| Review tag | `reviews.tag` | `fukushuu` | Root tag for new review tags. Used only while Spaced Repetition is not followed. No spaces, no `#`, no `/` at the start or end and no `//`; not the tag root or a tag under it. |

## Linking

| Setting | Key | Default | What it does |
|---------|-----|---------|--------------|
| Automatic links | `linker.enabled` | Automatic | Link words, forms and readings to their notes while you read. Automatic means on, but off while the Virtual Linker plugin is enabled. If you turn it on while Virtual Linker is enabled too, a warning explains that words may be linked twice. |
| Excluded folders | `linker.excludedFolders` | None | Notes in these folders get no automatic links and are not linked to from other notes. Add folders with **Add folder**. |

Automatic links are only shown; they never change the text of your notes.

## Folders

Each role has a **Change folder** button. Changing a folder offers to rename
the existing folder too, and links are updated. The defaults are the Japanese
folder names Manabi was built with; the setup dialog lets you choose your own
names before anything is created.

| Setting | Key | What goes there |
|---------|-----|-----------------|
| Vocab | `folders.vocab` | Vocab notes. |
| Kanji | `folders.kanji` | Kanji notes. |
| Grammar | `folders.grammar` | Grammar notes. |
| Collections | `folders.collections` | Vocab collections. |
| Notes | `folders.notes` | Free study notes. |
| Books | `folders.books` | Books and their chapters. |
| Exercises | `folders.exercises` | Exercise notes. |
| Template folder | `folders.templates` | The note templates. Needs a reload. |
| Home note | `folders.home` | The folder of the Manabi home note; empty means the vault root. |
| Book folder pattern | `bookFolderPattern` | Sub-folders inside the books folder, default `{family}/{level}` (for example `Genki/Vol 1`). |

## Display

| Setting | Key | Default | What it does |
|---------|-----|---------|--------------|
| Sentence icons | `icons.enabled` | On | Show an icon in front of each example sentence line. Applies to new lines. |
| Japanese icon | `icons.ja` | 🇯🇵 | Icon of the Japanese line. |
| Romaji icon | `icons.romaji` | 🎌 | Icon of the romaji line. |
| English icon | `icons.english` | 🇬🇧 | Icon of the English line. |
| Native-language icon | `icons.native` | (empty) | Icon of the native-language line. |
| Sentence line order | `sentenceOrder` | Japanese, reading, native language, English, romaji | Order of the lines the example sentence command adds. Drag to reorder. |

An icon is text, an emoji or a one-line image embed such as `![[jp.svg|16]]`.
An image from your vault also works offline; an image link from the web is
loaded every time the note is shown. A vault embed whose file is missing shows
a warning, but the value is still saved. The reading line always uses あ.

## Templates

The **Templates** page lists every note template (vocab, kanji, grammar,
collection, note, book, chapter, exercise, home) with its status: default,
modified, update available or missing. **Open** opens a template, **Restore**
writes a missing one again. **Validate templates** checks all templates, and
**Check for updates** offers newer bundled versions without overwriting your
changes. The page has no stored settings of its own.
