# scripts/

Dev-only scripts, run with vite-node or node. None of them is part of the plugin bundle.

| Script | npm | Purpose |
| --- | --- | --- |
| `build-demo-vault.ts` | `npm run demo:build` | Builds the committed demo vault `manabi-demo/` (below) |
| `seed-test-vault.ts` | `npm run vault:seed` | Sample notes into the dev vault `test/Manabi-Test` |
| `live-open.ts` | `npm run live:open` | Opens a live-test Obsidian session (`docs/live-testing.md`) |
| `fetch-obsidian-asar.mjs` | | Downloads an Obsidian app asar for live tests |

## build-demo-vault

```bash
npm run demo:build                                   # ../manabi-privat/vault → manabi-demo/
npm run demo:build -- --vault <vault> --out <dir>    # other paths (e.g. from a git worktree)
```

Notes from the private vault reach `manabi-demo/` only through this script. It reads every `.md` file of the
source vault outside dot folders (it never enters `.obsidian/`, which holds a plugin API key, and never reads
PDFs, images or other files), converts the notes tagged `kinko/demo` and writes the vault. The target is
emptied first; only `.obsidian/plugins/manabi/{main.js,manifest.json,styles.css}` (copied in by hand) are
kept. Before that, `writeVault` refuses the filesystem root, the home folder, the repository root, the source
vault, a folder inside it or one of its ancestors, and any non-empty directory that is not a demo vault built
by this script (it needs `.obsidian/plugins/manabi/data.json` and a `README.md` starting with
`# Manabi demo vault`). An empty or missing directory is fine; there is no force flag. The output is deterministic (sorted paths, no timestamps besides the notes' own `created`), so a
rebuild without source changes gives a clean diff. The build refuses to write a vault that fails the guards
(`demo-vault/guards.ts`): a non-text file, `banner:`, `kinko/demo`, a `nihongo/`, `gakushuu/` or `goishuu/`
tag, unparsable frontmatter, or a link to a note that is not in the vault.

Modules (`demo-vault/`): `build.ts` (read, build, write), `legacy.ts` (old schema → kind, tags, form
values), `convert.ts` (Manabi rendering and section placement), `cleanup.ts` (body clean-up), `vault.ts`
(config, data.json, templates, home note, README), `guards.ts`, `markdown.ts`, `report.ts` (change counts,
printed after each run). Tests: `test/scripts/demo-vault/`, golden fixtures (synthetic notes) in
`test/fixtures/demo/vault` → `test/fixtures/demo/expected`. After changing the conversion, rebuild the
expected vault with `npm run demo:build -- --vault test/fixtures/demo/vault --out test/fixtures/demo/expected`
and review its diff.

### The old format (survey of the 136 demo notes, 2026-11-17)

| Kind (old tags) | Notes | Old properties |
| --- | --- | --- |
| Vocab `nihongo/vocab/{noun,verb,adverb,other}` (+ `linker-include`, `ankikaado`) | 110 (73 noun, 15 verb, 6 adverb, 16 other) | `NihongoDictionary`, `NihongoRomaji`, `NihongoKanji` (list), `NihongoMasu/Te/Ta/Nai/Ba/Volitional`, `NihongoVerbType` (15: Godan, Ichidan, Irregular), `TranslationEnglish`, `TranslationNative`, `EnglishEnabled`, `RomajiEnabled`, `NativeLanguage` (all `de`), `NativePreferred`, `aliases`, `description`, `Created`, `VaultVersion`, `obsidianUIMode`; one stray empty `th:` |
| Grammar `nihongo/grammar` (+ `linker-include`) | 8 | `description`, `aliases`, `Created`, `VaultVersion`, `obsidianUIMode` |
| Collection `nihongo/collection` + `goishuu/<code>` | 5 | `CollectionCode` (one capitalised: `Countries`), `description`; context tags `gakushuu/chapter/…`, `gakushuu/book/…` |
| Book `gakushuu/book/<family>/<code>` | 2 (Marugoto Rikai A1, Katsudoo A1) | `BookType` (Study/Work), `BookLevel`, `BookName`, `BookFamily`, `BookCode`, `NextBookChapter` (string), `description`, `banner`, `banner-display/height/x/y` |
| Chapter `gakushuu/book/…` + `gakushuu/chapter/<family>/<code>` | 5 (MSA1C01–02, MWA1C01–02, GenSV1C00) | `Book` (link), `BookFamily`, `BookCode`, `BookChapter` (`C01`), `ChapterCode`, `description`, `aliases`, banners |
| Own note `manabi` + `manabi/<sub>` | 5 (4 × `manabi/grammar`, 1 × `manabi/tips_tricks` with two chapter tags) | `description`, `aliases` |
| Support note `kinko/documentation` | 1 | tags only |

Body constructs: Dataview `dataviewjs` blocks (147, also inside callouts: `dv_vocabMain`, `dv_vocabForms`,
`dv_chapterNotes`, `dv_book*`, `dv_collectionNotes`); inline `` `=this.description` `` (12); Meta Bind buttons
`` `BUTTON[…]` `` (228); callouts `[!vocab]`, `[!flashcard]`, `[!bookref]`, `[!description]`, `[!info]`;
template boilerplate callouts (“Referencing this Chapter/Collection.”, “You might want to add references.”,
the flashcard help); flashcard lines `<word>:=:<back>` under `## Flashcards` (114 lines, no `:::`, no SR
review data; 3 notes have more than one); inline membership tags `#goishuu/<code>` and
`#gakushuu/chapter/…`; wiki links (with `\|` inside tables), embeds `![[Note#Heading]]`,
`![[Note#^block]]`; PDF links `[[x.pdf]]` (10); one `file:///` Markdown link to a local image; no image
embeds in bodies (covers only in `banner`).

### Mapping

Rendering follows NoteCreator: the form values below go through the kind's `kindSystemKeys`,
`contextSystemKeys` and the bundled template (`renderTemplate`, `PROPERTY_RULES`), so tags, properties and
the frame (`manabi-vocab`, `manabi-forms`, `manabi-actions`, `manabi-chapters`, `manabi-collection`,
`manabi-chapter-notes`) are what the forms write. Hand-written aliases are kept next to the contributed ones.

- Vocab: title = file name, `type` from the tag, `reading` = title (all titles are kana), `kanji_form` ←
  `NihongoKanji`, `romaji` ← `NihongoRomaji`, `meaning_en/native` ← `Translation*`, `verb_class` ←
  `NihongoVerbType` lowercased, `forms_*` ← `Nihongo<Form>`, `description`. The user's card lines are kept
  as written (they are already in Manabi's `:=:` format) under `## Flashcard`, with the `ankikaado` tag.
- Grammar: title, `description`. Collection: title, `collection_code` = `CollectionCode` lowercased
  (Manabi's code pattern), `description`. Own note: title, personal tag `manabi/note/<sub>` from
  `manabi/<sub>`, `description`.
- Book: title, `book_type` lowercased, `book_family`, `book_level`, `book_code`, `next_chapter` (number),
  `description`; `book_name` is the title (Manabi derives it), so `BookName` is dropped.
- Chapter: title = file name after `<code> - `, `book_code`, `chapter_no` from `BookChapter`, the book as
  context when it is in the demo set (`book` link, `R/chapter/<code>`), `description`. The chapter code must
  equal `chapterCode(book code, number)`.
- Context tags: `gakushuu/chapter/<f>/<c>` → `manabi/book/<book>` + `manabi/chapter/<c>`,
  `gakushuu/book/<f>/<c>` → `manabi/book/<c>`, `goishuu/<c>` → `manabi/collection/<c>` when that collection
  is in the demo set, else dropped. Inline body tags the same (a chapter tag becomes the chapter tag only).
- Dropped: `kinko/demo`, `VaultVersion`, `EnglishEnabled`, `RomajiEnabled`, `NativeLanguage`,
  `NativePreferred`, `obsidianUIMode`, `banner*`. The demo's settings take German as the native language
  (all notes had `NativeLanguage: de`, `NativePreferred: true`).
- Folders: Manabi's default folders (data.json = defaults). They equal the source folders except
  collections: `コレクション - (Collections)` → `語彙集 - ごいしゅう (Collections)`. The support note keeps its path.
- Sections: the old template sections are placed into the Manabi template's sections (`convert.ts`
  `PLANS`), e.g. vocab “Example Sentences” → “Example sentences”, grammar “General Usage” → “Usage”,
  chapter “Own Material” → “Own material”; other sections keep their heading. Empty old vocab sections
  (“Related Words”, …) are dropped.

### Clean-up

Dataview blocks are removed; inline `` `=this.x` `` becomes the property value (else it is removed); Meta
Bind buttons and the old boilerplate callouts go, as do callouts this clean-up left without a body (a callout
that had only a title keeps it). PDF and image links and embeds are removed (a line left with only a label
goes too); a `file:` link becomes its text; web links stay. Links to notes outside the demo set become their visible text, embeds of them are removed; links
between demo notes stay.

### Open questions (first build, 2026-11-17)

Decisions taken in the build that the user should confirm:

- The support note `How-To AI Prompt` has no Manabi kind; it keeps its path and its `kinko/documentation` tag.
- `BookName` is dropped: Manabi's `book_name` is the title (`Marugoto Rikai A1`, was `Marugoto Rikai`).
- `CollectionCode: Countries` becomes `countries` (Manabi's code pattern is lowercase).
- `#goishuu/particles` (6 grammar notes) is removed: the Particles collection is not in the demo set.
- Chapter `GenSV1C00` has no `book` link: its book `Genki Vol 1` is not in the demo set.
- Collections move from `コレクション - (Collections)` to Manabi's default `語彙集 - ごいしゅう (Collections)`.
- Card lines are kept as written. Three notes have several (`ありがとう`, `ください`, `さき`) and
  `いただく`'s line starts with `いただきます`; Manabi's edit form updates a card only when exactly one line
  starts with the title, so editing these notes leaves their cards alone.
- Web links to PDFs (one in `Kana Tips & Tricks`) stay; only links to PDF files in the vault are removed.
- The stray empty `th:` property (`おはようございます`) is dropped; `はなす` had `NihongoDictionary: はなする`
  (the reading is taken from the title).
- `とけい` keeps a `[!vocab]` callout with its description (the old callout had a body line).
