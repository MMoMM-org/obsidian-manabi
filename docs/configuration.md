# Settings

This page is for Manabi users who want to change how it works: at the end you know every section of **Settings →
Manabi**, in the order the tab shows them, with each setting, its default, and the help lines and notices you may see
there.

Every setting is saved as soon as you change it, in `<vault>/<config folder>/plugins/manabi/data.json`. The key in
backticks is the name of the setting in that file; you never need to edit the file by hand.

At the top, the tab shows Manabi's version, its author and a **Documentation** link.

Most settings apply to the notes you create from then on and leave existing notes unchanged ("Applies to new notes;
existing notes are not changed."). Two settings need a reload; their rows say "Takes effect after you reload Manabi or
restart Obsidian." To reload, turn Manabi off and on under **Settings → Community plugins**, or restart Obsidian.

| Needs a reload | Why |
|----------------|-----|
| Tag root (`tagRoot`) | Manabi recognises its notes by tags with this root; the note index reads it once when Manabi loads. |
| Template folder (`folders.templates`) | The note index leaves the template folder out; it reads the folder once when Manabi loads. |

**Read-only settings.** If the settings were written by a newer version of Manabi, a warning at the top says so, the
tab shows the stored values read-only and saves nothing. Update Manabi to change them.

## Languages and translation

![The Languages and translation section: native language German, English and Native description first on, the Translate plugin help line, and both suggestion toggles off](images/settings-languages.png)

*Languages and translation: the native language, the meaning fields and the suggestion toggles.*

| Setting | Key | Default | What it does |
|---------|-----|---------|--------------|
| Native language | `languages.native` | None | Your native language. When set, forms show native-language meaning fields next to English. Applies to new notes. |
| English | `languages.english` | On | Show English meaning fields. Applies to new notes. |
| Native description first | `languages.preferNativeDescription` | Off | Use the native-language meaning as the note description when both meanings exist. Applies to new notes. |
| English suggestions | `translate.english` | On | Suggest English meanings through the Translate plugin. |
| Native-language suggestions | `translate.native` | On | Suggest native-language meanings through the Translate plugin. |

While the Translate plugin is not installed or not configured, a help line says "Install and configure the Translate
plugin (opens its community plugin page) to get suggestions.", and both suggestion toggles show off and cannot be
changed ("Available when Translate is installed and configured."). Your stored choice is kept.

Suggestions are only offered, never written without you: you accept or edit them in the form. Translate may send the
text to the translation service you configured in it; see [PRIVACY.md](../PRIVACY.md).

## Romaji

![The Romaji section: Generate romaji on, style Doubled vowels, Romaji-to-kana typing help off](images/settings-romaji.png)

*Romaji: generation, style and the romaji-to-kana typing help.*

| Setting | Key | Default | What it does |
|---------|-----|---------|--------------|
| Generate romaji | `romaji.enabled` | On | Fill in romaji from the reading. Existing romaji is always kept. |
| Style | `romaji.style` | Doubled vowels | Long vowels as doubled vowels (`toukyou`) or macrons (`tōkyō`). |
| Romaji-to-kana typing help | `romaji.kanaAssist` | Off | In reading fields, romaji you type turns into kana. Type ん before a vowel as `nn` (`kinnenn` → きんえん). |

### What romaji generation does

Manabi writes romaji from kana, in Revised Hepburn:

- **Where it comes from.** A vocab note takes the **Reading**, or the word itself when there is no reading. The **Add
  example sentence** command takes the sentence when it is all kana, and its reading when the sentence has kanji.
  Kanji notes have no romaji field.
- **Long vowels.** **Style** decides: `とうきょう` → `toukyou` or `tōkyō`. `いい` and `えい` stay `ii` and `ei`
  in both styles.
- **ー** repeats the vowel before it: `コーヒー` → `koohii` or `kōhī`.
- **Small っ** doubles the next consonant (`きって` → `kitte`), before ch it is written t (`まっちゃ` → `matcha`).
- **ん** is always `n`, also before b, m and p. Before a vowel or y it is `n'`: `こんや` → `kon'ya`.
- **Katakana** is read like hiragana, including sounds such as `ティ` (`ti`), `ファ` (`fa`) and `ヴァ` (`va`).
- **Particles.** In example sentences, は, へ and を written as their own word (with a space, 、 or 。 around them)
  become `wa`, `e` and `o`: `わたし は がくせい です` → `watashi wa gakusei desu`. In a vocab reading they stay
  `ha`, `he` and `wo`. こんにちは and こんばんは are always `konnichiwa` and `konbanwa`.
- Latin letters, digits and punctuation are kept as they are.

**When it is filled.** The romaji field fills in while you type the reading, in the form for a new note and in the edit
form. Once you type romaji yourself, Manabi no longer changes it. Romaji already in a note is kept; if you clear the
field, it fills in again from the reading. With **Generate romaji** off, the field is hidden and nothing is filled in;
romaji a note already has stays visible in the edit form.

**What it cannot do.**

- It cannot read kanji. Text with any kanji (`食べる`, `たべ物`) gets no romaji, and the field stays empty without an
  error. Give the word a kana reading.
- It does not know where words end. Put spaces between the words of a sentence reading to get spaces in the romaji.
- It does not know from context whether は, へ or を is a particle. It decides only by the spaces: `はは は` →
  `haha wa`.

## Linking

![The Linking page: Automatic links on, the excluded folders, Target order with Vocab, Grammar and Kanji, and Numbered targets off](images/settings-linking.png)

*The Linking page: automatic links, excluded folders, target order and numbered targets.*

The linking settings live on their own **Linking** page. Earlier versions showed them on the main settings page; there
is now one **Linking** entry, which opens the page and shows the current state: "On", "Off", or "Off — Virtual Linker"
while the Virtual Linker plugin keeps automatic links off. While automatic links are off, **Target order** and
**Numbered targets** are disabled. Drag the kinds in **Target order** to reorder them.

| Setting | Key | Default | What it does |
|---------|-----|---------|--------------|
| Automatic links | `linker.enabled` | Automatic | Link words, forms and readings to their notes while you read. Automatic means on, but off while the Virtual Linker plugin is enabled. |
| Excluded folders | `linker.excludedFolders` | None | Notes in these folders get no automatic links and are not linked to from other notes. Add folders with **Add folder**; the list shows "No excluded folders." while it is empty. |
| Target order | `linker.kindOrder` | Vocab, grammar, kanji | When one word belongs to several notes, notes that have it as title come before notes that have it as alias; among those, this order of note kinds decides which note the link opens first. Any other value than an order of all three kinds falls back to the default. |
| Numbered targets | `linker.numberedTargets` | Off | Show small numbers `[1\|2]` after a word that links to several notes, one per note. |
| Word type colours | `linker.wordTypes.enabled` | On | Colour automatic links by the word type of their vocab note. |
| Verbs, Nouns, Adjectives, Adverbs | `linker.wordTypes.verb.enabled`, `linker.wordTypes.noun.enabled`, `linker.wordTypes.adjective.enabled`, `linker.wordTypes.adverb.enabled` | On | Colour links of this word type. |
| Colour per word type | `linker.wordTypes.verb.color`, `linker.wordTypes.noun.color`, `linker.wordTypes.adjective.color`, `linker.wordTypes.adverb.color` | Theme colour | A `#rrggbb` colour, or unset (`null`) for the theme's colour; showing the theme colour in the picker does not store it. Any other stored value reads as the theme colour. See [Word type colours](#word-type-colours). |

Automatic links are only shown; they never change the text of your notes.

A word that links to several notes has a double underline; hover over it for a strip of all its notes, right-click it
for a menu, or run **Show all targets of the link at the cursor** in the editor. See
[Words with several notes](note-kinds.md#words-with-several-notes).

The description of **Automatic links** depends on the Virtual Linker plugin:

- Virtual Linker not enabled: "Link words, forms and readings to their notes while reading."
- Virtual Linker enabled, Manabi's links off: "Off by default because Virtual Linker is enabled. You can turn it on."
- Both on: "On. Virtual Linker is enabled too, so words may be linked twice." A **Double linking** warning then asks
  you to turn off linking in Virtual Linker, or Manabi's links again, and offers **Open virtual linker settings**.

### Word type colours

Automatic links to vocab notes are coloured by the word type of the note: verbs, nouns, adjectives and adverbs each
have their own colour. You see the sentence structure at a glance, for example 食べます in the verb colour and さん in
the noun colour. The colours show wherever automatic links show: in Live Preview and the Reading view, not on the line
your cursor is on, not in notes inside an excluded folder, and not while **Automatic links** is off.

**Where the word type comes from.** Manabi reads it from the vocab note's type tag `R/vocab/<type>` (`manabi/vocab/verb`
with the default tag root); the vocab form writes this tag from its **Type** field. Forms, readings and kanji forms of
the note get the same colour: 食べます is coloured like 食べる. Exactly one type counts:

- A note tagged with the same type twice counts once.
- A note tagged with several different types has no word type and keeps the link colour until you fix its tags.
- Vocab notes of type "other" or without a type tag, kanji notes and grammar notes keep the normal link colour.

When you change a note's type, in the form or in its tags, open notes show the new colour without a reload.

**Words with several notes.** A word that links to several notes is coloured only when all its vocab notes with a word
type agree. Kanji and grammar notes, and vocab notes without a type, do not count.

- さん links to two noun vocab notes and a kanji note: it is shown in the noun colour.
- 上 links to a noun and an adverb vocab note: it keeps the link colour.
- A word type you switched off still counts here. A word with a noun and a verb note stays in the link colour while
  **Verbs** is off; it does not turn noun-coloured.

The strip and the menu name the type next to the kind of each vocab note, for example `1 食べる · vocab · verb`.

**Settings.** The **Word type colours** section on the Linking page has a main toggle with a one-line legend in the
current colours, and one row per word type with a toggle, a colour picker and a reset button (**Restore default**).

- By default all four types are on. Their colours come from your theme: verbs from its blue, nouns from its orange,
  adjectives from its purple and adverbs from its cyan, each mixed 50 % with the text colour so it stays readable in
  light and dark themes. A theme without these colours uses the link colour in the same mix.
- Pick a colour to replace the theme colour for one type; open notes change at once. **Restore default** goes back to
  the theme colour.
- Turn off one type, and its words keep the link colour while the other types stay coloured.
- Turn off **Word type colours**, and no word is coloured. The per-type rows are disabled but keep their values.
- While **Automatic links** is off, the whole section is disabled.

The command **Toggle word type colours** turns **Word type colours** on or off and keeps the per-type settings.

**Turning colours off in one note.** Add `manabi-plain` to the note's `cssclasses` property, for example for an exam
sheet:

```yaml
cssclasses:
  - manabi-plain
```

The links, underlines and targets stay; only the colours go. Remove `manabi-plain` and the colours return.

**What stays the same.** Colour never changes which note a click opens, the order of the targets or the underline: one
target keeps its dotted underline, several targets their double one, both in the word's colour. Hovering a coloured
word shows a shade of the same colour, not the general link hover colour. Hand-made `[[links]]` and plain text are
never coloured.

**Without colour.** Screen readers announce the word type as the link's description: "食べる" with the description
"verb", or "さん, 3 targets" with the description "noun". This also works with the colours switched off. Hovering shows
no tooltip for it. The strip and the menu name the type too.

**CSS snippets.** A coloured link has the attribute `data-mnb-word-type` with the value `verb`, `noun`, `adjective` or
`adverb`. A colour you picked is set on the link as the CSS property `--mnb-word-type-color`; without it, the theme
colour applies. A snippet can target one type, for example to make verbs bold:

```css
a.mnb-auto-link[data-mnb-word-type="verb"] {
	font-weight: 600;
}
```

A note with `manabi-plain` in its `cssclasses` carries that class, so a snippet can leave such notes out with
`.manabi-plain`.

Words without a vocab note have no word type and are not coloured. An optional tagger that guesses word types for them
is planned in [issue #48](https://github.com/MMoMM-org/obsidian-manabi/issues/48).

## Flashcards

![The Flashcards section with Spaced Repetition enabled: Flashcard line on, direction Both ways, Follow Spaced Repetition on, the format line, and the Flashcard tag field disabled](images/settings-flashcards.png)

*Flashcards: the flashcard line, its direction and the format in use.*

| Setting | Key | Default | What it does |
|---------|-----|---------|--------------|
| Flashcard line | `flashcards.enabled` | On | Add one flashcard line to new vocab and kanji notes. Manabi only writes the line; reviewing is done by the Spaced Repetition plugin. |
| Direction | `flashcards.direction` | Both ways | One-way asks for the meaning; both ways also asks for the word. |
| Follow Spaced Repetition | `flashcards.followSr` | On | Use Spaced Repetition's separators, its first flashcard tag and its first "Tags to review" entry. |
| Flashcard tag | `flashcards.tag` | `ankikaado` | The tag of new flashcard lines while Spaced Repetition is not followed. One tag without spaces or `#`. |

The line below **Follow Spaced Repetition** shows the format Manabi writes, for example "Lines are written as: `:::`
one-way · `:=:` both ways · tag `#ankikaado`". Its start and end say where the format comes from:

| Start of the format line | End of the format line | When |
|--------------------------|------------------------|------|
| Format in use: | (from Spaced Repetition) | **Follow Spaced Repetition** is on and Spaced Repetition is enabled. **Flashcard tag** is disabled. |
| Lines are written as: | (Manabi's settings) | Spaced Repetition is enabled, but not followed. |
| Lines are written as: | (Spaced Repetition defaults Manabi expects) | Spaced Repetition is not installed or not enabled. |

While Spaced Repetition is not installed or not enabled, a **Spaced Repetition missing** notice says there is no
flashcard review yet and links to its community plugin page. **Follow Spaced Repetition** then shows off and cannot be
changed ("Available when Spaced Repetition is enabled.").

What Manabi takes from Spaced Repetition, and what it falls back to:
[Following Spaced Repetition](flashcards-and-review.md#following-spaced-repetition). How the line looks and what an
edit keeps: [The flashcard line](flashcards-and-review.md#the-flashcard-line).

## Reviews

![The Reviews section: Note review on, all four kinds on, the "Tags in use" line, and the Review tag fukushuu](images/settings-reviews.png)

*Reviews: note review, the kinds that get review tags and the review tag.*

| Setting | Key | Default | What it does |
|---------|-----|---------|--------------|
| Note review | `reviews.enabled` | On | Add a review tag to new notes so Spaced Repetition's note review lists them. |
| Vocab | `reviews.kinds.vocab` | On | Gets review tags when created. |
| Kanji | `reviews.kinds.kanji` | On | Gets review tags when created. |
| Grammar | `reviews.kinds.grammar` | On | Gets review tags when created. |
| Personal notes | `reviews.kinds.note` | On | Gets review tags when created. |
| Review tag | `reviews.tag` | `fukushuu` | Root tag for new review tags. Used only while the root does not come from Spaced Repetition; the field is disabled then. No spaces, no `#`, no `/` at the start or end and no `//`; not the tag root or a tag under it. |

The kind toggles are disabled while **Note review** is off. "Follow Spaced Repetition" is in the Flashcards section:
one switch for both.

The line above **Review tag** shows the tags in use, for example "Tags in use: `#fukushuu/<type>` and
`#fukushuu/chapter/<code>` (from Manabi's settings). Spaced Repetition lists new notes after its next sync." It
ends with "(from Spaced Repetition)" while the root is Spaced Repetition's first "Tags to review" entry. While
Spaced Repetition is followed but Manabi's review tag is used, the line says why. Where the root comes from:
[Set up the review in Spaced Repetition](flashcards-and-review.md#set-up-the-review-in-spaced-repetition).

If neither your review tag nor the default is valid with the tag root, the line says "No review tags are added" and
asks you to choose another review tag.

How the review tags are built: [Review tags](flashcards-and-review.md#review-tags).

## Notes

![The Notes section: tag root manabi, open after create New tab, copy book properties "banner, icon", and two toggles on](images/settings-notes.png)

*Notes: the tag root and how new notes are created and opened.*

| Setting | Key | Default | What it does |
|---------|-----|---------|--------------|
| Tag root | `tagRoot` | `manabi` | The first segment of every Manabi tag, for example `#manabi/vocab`. One segment, without `#`, `/` or spaces. Existing notes keep their old root when you change it, and Manabi no longer recognizes them until their tags use the new root. Needs a reload. |
| Open after create | `openAfterCreate` | New tab | Where a new note opens: in a new tab, in a split view, or not at all. |
| Copy book properties | `copyBookProperties` | `banner, icon` | New chapters and exercises get the properties of their book whose names start with one of these prefixes, for example the banner. Separate prefixes with commas. |
| Template update notices | `templateNotices` | On | Show a notice when a Manabi update brings a newer version of a bundled template. |
| Ribbon icon | `ribbon` | On | Show the ribbon icon that opens the note type picker. |

## Display

![The Display section: sentence icons on, the four icon fields, the icon help line, the sentence line order list and the reading icon note](images/settings-display.png)

*Display: the sentence icons and the order of sentence lines.*

| Setting | Key | Default | What it does |
|---------|-----|---------|--------------|
| Sentence icons | `icons.enabled` | On | Show an icon in front of each example sentence line. Applies to new lines. |
| Japanese icon | `icons.ja` | 🇯🇵 | Icon of the Japanese line. |
| Romaji icon | `icons.romaji` | 🎌 | Icon of the romaji line. |
| English icon | `icons.english` | 🇬🇧 | Icon of the English line. |
| Native-language icon | `icons.native` | (empty) | Icon of the native-language line. |
| Sentence line order | `sentenceOrder` | Japanese, reading, native language, English, romaji | Order of the lines the **Add example sentence** command adds. Drag to reorder. |

An icon is text, an emoji or a one-line image embed such as `![[jp.svg|16]]`. An image from your vault also works
offline; an image link from the web is loaded every time the note is shown. A vault embed whose file is missing shows
a warning under the field, but the value is still saved. The reading line always uses the icon あ.

## Folders

![The Folders section: one row per folder role with its path, the book folder pattern {family}/{level}, and the Templates entry below](images/settings-folders.png)

*Folders: the folder of each note type and the book folder pattern.*

Each folder row shows its path; click the folder name to choose another folder. Changing a folder offers to rename
the existing folder too, and links are updated. The defaults are the Japanese folder names Manabi was built with; the setup dialog
lets you choose your own names before anything is created.

| Setting | Key | What goes there |
|---------|-----|-----------------|
| Vocab | `folders.vocab` | Vocab notes. |
| Kanji | `folders.kanji` | Kanji notes. |
| Grammar | `folders.grammar` | Grammar notes. |
| Collections | `folders.collections` | Vocab collections. |
| Notes | `folders.notes` | Personal notes. |
| Books | `folders.books` | Books and their chapters. |
| Exercises | `folders.exercises` | Exercise notes. |
| Template folder | `folders.templates` | The note templates. Needs a reload. |
| Home note | `folders.home` | The folder of the Manabi home note; empty means the vault root. |
| Book folder pattern | `bookFolderPattern` | Sub-folders inside the books folder, default `{family}/{level}` (for example `Genki/Vol 1`). |

### Book folder pattern

The pattern decides the folder of a new book inside the books folder. Its chapters go in the same folder, and its
exercises go in the same sub-folders inside the exercises folder. Each `{placeholder}` is replaced with a property of
the book:

| Placeholder | Book property | Value |
|-------------|---------------|-------|
| `{family}` | `book_family` | The family, for example `Genki`. |
| `{level}` | `book_level` | The level, for example `Vol 1`. |
| `{type}` | `book_type` | The type as shown in the form: `Study`, `Work` or `Utility`. Another value is used as written. |
| `{code}` | `book_code` | The book code, for example `GenWV1`. |
| `{name}` | `book_name` | The book's title. |

A `/` in the pattern starts a sub-folder; a `/` inside a value does not, and characters not allowed in folder names
are left out (family `A/B` gives the folder `AB`). A placeholder Manabi does not know, such as `{unknown}`, stays in
the folder name as written.

If a folder level comes out empty, for example `{level}` for a book without a level, Manabi cannot build the folder,
and the book note goes directly in the books folder. The book form shows the folder before you create the note.

Examples, with the books folder `B`:

| Pattern | Book | Folder |
|---------|------|--------|
| `{family}/{level}` | family `Genki`, level `Vol 1` | `B/Genki/Vol 1/` |
| `{type}/{family} {code}` | type work, family `Genki`, code `GenWV1` | `B/Work/Genki GenWV1/` |

The field rejects a pattern that is empty, starts with `/`, `\` or a drive letter such as `C:`, contains a folder
named `.` or `..`, contains an empty level (`{family}//{level}`), or contains a folder name Manabi would have to change
(characters such as `:` or `?`, a space or dot at the start or end, or a reserved name such as `CON`). The message under
the field says which rule applies.

## Templates

![The Templates page: every template with its path, the status "default" and an Open button, and the Validate templates and Check for updates buttons](images/settings-templates.png)

*Templates: each template's status, with buttons to validate and check for updates.*

The **Templates** entry at the end of the tab opens its own page. The entry shows a summary ("All default", or for
example "1 update available, 2 modified") and a warning while a template has an update or is missing.

The page lists every note template (vocab, kanji, grammar, collection, note, book, chapter, exercise, home) with its
path and status: default, modified, update available or missing. **Open** opens a template; a missing one has
**Restore** instead, which writes it again. **Validate templates** checks all templates (the same as the **Validate
templates** command), and **Check for updates** offers newer bundled versions without overwriting your changes (the
same as the **Check for template updates** command). The page has no stored settings of its own. Editing templates,
placeholders and updates are explained in [Templates](templates.md).

## Next

- [Getting started](getting-started.md): set up Manabi and create your first notes.
- [Note kinds](note-kinds.md): what each kind of note holds.
- [Templates](templates.md): edit templates and take over template updates.
- [Documentation index](README.md): every page.
