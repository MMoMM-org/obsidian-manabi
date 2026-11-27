# scripts/

Dev-only scripts, run with vite-node or node. None of them is part of the plugin bundle.

| Script | npm | Purpose |
| --- | --- | --- |
| `build-demo-vault.ts` | `npm run demo:build` | Builds the committed demo vault `manabi-demo/` (below) |
| `vendor-plugins.ts` | `npm run vendor` | Downloads the pinned plugin releases the demo vault ships into `vendor/` (below) |
| `check-demo-links.ts` | `npm run demo:check-links` | Reports dead and redirected web links in `manabi-demo/` (below) |
| `seed-test-vault.ts` | `npm run vault:seed` | Sample notes into the dev vault `test/Manabi-Test` |
| `live-open.ts` | `npm run live:open`, `npm run demo:open` | Opens a live-test Obsidian session, with `demo:open` on a copy of the demo vault (`docs/live-testing.md`) |
| `fetch-obsidian-asar.mjs` | | Downloads an Obsidian app asar for live tests |

## build-demo-vault

```bash
npm run vendor                                       # once: pinned plugin releases into vendor/ (gitignored)
npm run demo:build                                   # ../manabi-privat/vault → manabi-demo/
npm run demo:build -- --vault <vault> --out <dir>    # other paths
npm run build && npm run demo:open                   # inspect it in a throw-away Obsidian (macOS host)
```

`demo:open` opens a copy of `manabi-demo/` with the built plugin in its own Obsidian instance, like the live tests
(temp profile; `docs/live-testing.md`, "Inspect by hand").

The default source is `manabi-privat/vault` next to the main checkout, also when the script runs in a git
worktree (found with `git rev-parse --git-common-dir`). Notes from the private vault reach `manabi-demo/` only
through this script. It reads every `.md` file of the
source vault outside dot folders and lists its image files (it never reads PDFs or other files), converts the
notes tagged `kinko/demo` outside `サポート - (Support)/` and writes the vault, with the images the notes embed or
link and the allowlisted theme, snippets and plugins (below). The target is emptied first; only
`.obsidian/plugins/manabi/{main.js,manifest.json,styles.css}` (copied in by hand) are kept. Before that, `writeVault` refuses the filesystem root, the home folder, the repository root, the source
vault, a folder inside it or one of its ancestors, and any non-empty directory that is not a demo vault built
by this script (it needs `.obsidian/plugins/manabi/data.json` and a `README.md` starting with
`# Manabi demo vault`). An empty or missing directory is fine; there is no force flag. The output is deterministic (sorted paths, no timestamps besides the notes' own `created`), so a
rebuild without source changes gives a clean diff. The build refuses to write a vault that fails the guards
(`demo-vault/guards.ts`): a file that is not a note, a settings file, an image a note embeds or links, or an
allowlisted theme, snippet or plugin file; a PDF; an image from a banner or cover folder; `banner:`,
`manabi/demo`, a `kinko/`, `nihongo/`, `gakushuu/` or `goishuu/` tag; a note that is neither selected nor one
the repo provides (home note, templates, documentation notes, README, notices); an e-mail address, absolute or
`file://` path or token shape in a note outside code blocks and inline code (`demo-vault/scan.ts`, the rules of
the settings scan); unparsable frontmatter; or a link to a note or image that is not in the vault. Third-party code (`main.js`, `theme.css`, …) is checked by path only.

#### Images

An image (`jpg`, `jpeg`, `png`, `gif`, `webp`, `svg`) is copied only when a demo note embeds it (`![[x.png]]`,
`![](path/x.png)`) or links it (`[[x.png]]`, `[x](path/x.png)`). It is found as Obsidian finds it: by file
name anywhere in the vault (the note's folder first), by vault path when a path is given, or for Markdown
links relative to the note; a target that leaves the vault (`../`, also percent-encoded, or `/../`) finds
nothing. Nothing below a banner or cover folder (`バナー`, `Banner`, `Cover`, `表紙`, compared in NFC) is ever
copied. The exclusion goes by folder name only: a cover image kept in an ordinary folder would ship if a demo
note embedded or linked it, so keep covers in a banner or cover folder. The image keeps its source path, so wiki links stay as written; Markdown destinations become
the vault path (`![x](<path>)`), since the note may move. A link to a missing image is removed as before and
a `file:` link is left in the note, where the note scan refuses the build. Copied `icons8-*` images add an Icons8 credit to the vault README.

Some files are denied by file name, in any folder (`DENIED_FILES` in `images.ts`): they are never copied, a link
to them is treated as missing, and the guards report them with the reason if they ever appear in the vault.
Today: `RomajiEquivalents.jpg`, a screenshot of Apple's Japanese Input Method guide (copyrighted), replaced by
the generated note `Romaji input table`.

#### Theme, snippets and plugins (`demo-vault/config.ts`, `demo-vault/notices.ts`)

Below the source vault's `.obsidian/` the build opens exactly these paths and nothing else (the folder holds
a plugin API key; the plugins folder is never listed). Every path segment is checked with `lstat` and the real
path must equal the vault's real path plus the relative path (`demo-vault/safefs.ts`): a symbolic link
anywhere on the way (for example `plugins/homepage -> translate`) stops the build. The same check runs on every
file `writeVault` copies, before the target is emptied. The ids are checked when the module loads (one plain
segment, never `translate`).

- `appearance.json`, `themes/{Catppuccin,Minimal}/{theme.css,manifest.json}`;
- `snippets/{Vault_Japanese_Icon,supercharged-links-gen}.css`, and `snippets/Vault_Japanese_Logo.css`, read for the
  logo only and never shipped (below);
- `plugins/<id>/{main.js,manifest.json,styles.css,data.json}` for `obsidian-spaced-repetition`,
  `obsidian-style-settings`, `obsidian-minimal-settings`, `iconic`, `homepage`, `supercharged-links-obsidian`.

Code, themes and snippets are copied as they are; a plugin without `main.js` or `manifest.json` is not
shipped (the build prints why). `community-plugins.json` is `manabi` plus the shipped plugins;
`appearance.json` keeps the shipped theme and enables only the shipped snippets (`MetaBind` and
`custom-buttons` go). Each `data.json` is adapted and then scanned (`settingsFindings`), and the guards scan
every `.obsidian/**/*.json` of the built vault again. A finding stops the build: a value under a key whose
camelCase, snake or kebab words include `key`, `token`, `secret`, `password`, `auth`, `private`, `access`,
`pat`, `credential` or `cookie` (so `apiKey`, `private_key`, `accessToken`, but not `hotkey`); an absolute or
`file:` path; an email address; or a value shaped like a token (`sk-…`, `ghp_…`, `github_pat_…`, `xoxb-`/`xoxp-`,
a JWT, 32+ hex characters, or a 32+ character run with letters and digits). Hex digests under a `…Hash` key
(Manabi's template hashes) pass. The adaptations:

- Spaced Repetition: Manabi's flashcard tag (`#ankikaado`) and separators (`:::`, `:=:`); `tagsToReview` is
  Manabi's review tag `#fukushuu` (`DemoFacts.reviewTag`), which the vocab, grammar and own notes carry; no
  bury state.
- Homepage: every homepage opens `Manabi.md`.
- Iconic: only rules whose conditions match a demo note, folder or tag; icons only for existing paths and tags.
- Style Settings: only the sections of the shipped themes (`catppuccin-…`, `minimal-…`).
- Minimal Settings: unchanged. Supercharged Links: the source has no `data.json`; its generated snippet is empty.

Notebook Navigator (user decision, 2026-11-19, replacing File Tree Alternative and the logo snippet) is not in
the source vault: it ships from its GitHub release 3.5.1 (`main.js`, `manifest.json`, `styles.css`,
`languages.json`), pinned by SHA-256 in `demo-vault/vendor.ts`. `npm run vendor` downloads it into `vendor/`
(gitignored; a file with another hash is not saved); the build reads it from there, checks every hash again
and stops when a file is missing or differs. Its files are checked by hash, so the guards do not scan them for
secrets (its UI strings name "keys"); its `data.json` is scanned like every other. The logo snippet drew the
vault logo, a base64 JPEG, over an empty folder `0-Vault-Logo`; the build extracts it to
`学習資料 - がくしゅうしりょう (Learning Materials)/メディア - (Media)/画像 - がぞう (Images)/Vault Logo.jpg`
(`demo-vault/navigator.ts`) and makes it Notebook Navigator's navigation banner. The guards count that banner
as a used image and report a banner the vault lacks. Notebook Navigator's `data.json` holds only the author's
choices (start view navigation, tooltips and indent guides on, root folder, tags and properties hidden, dates
`D MMM YYYY` / `hh:mm`, rainbow folder text colours); the plugin fills in its defaults for everything else. The
same settings and pins are used by the migration of the author's vault in manabi-privat. `--vendor <dir>` reads
the releases from another folder without checking the pins (only for the golden fixture's synthetic plugin,
`test/fixtures/demo/vendor`).

`THIRD-PARTY-NOTICES.md` lists name, version, repository (at the version's tag),
licence and copyright of each shipped theme and plugin, followed by its upstream LICENSE text, kept in
`demo-vault/licenses/`. The repositories come from `obsidianmd/obsidian-releases`
(`community-plugins.json`, `community-css-themes.json`); a component without a licence entry is never
shipped. Licences (checked 2026-11-17, Notebook Navigator 2026-11-20): MIT, except Iconic (MIT-0), Style Settings
and Notebook Navigator (GPL-3.0; the notices point to their source at the shipped tag; shipping Style Settings
was approved by the user on 2026-11-17, Notebook Navigator came with the decision of 2026-11-19). The notices also
credit the vault icon embedded in `Vault_Japanese_Icon.css` and the logo image as the author's own work
("© the author, included with permission"). The root `.gitignore` re-includes the plugins' `main.js` and
`data.json`; `manabi-demo/.gitignore` keeps ignoring Manabi's own hand-copied files.

#### Support notes

Source notes below `サポート - (Support)/` are not converted. The repo-authored notes in
`demo-vault/notes/` (`How-To AI Prompt`, rewritten for Manabi's property names, and `How to use Manabi`) go to
`サポート - (Support)/ドキュメント - (Documentation)/`; links in them to notes the source does not provide
become text. Edit them there, not in `manabi-demo/`. Demo notes may link these notes.

`Romaji input table` is generated (`demo-vault/romaji-table.ts`): the kana layout (rows あ…ん; base, voiced,
semi-voiced, yōon, small and extended kana) is fixed, and the inputs per kana come from running Manabi's
`kanaAssist` (`src/core/romaji.ts`) over generated candidates, so the table always matches Manabi. Tests
check that every listed input turns into its kana. `romajiGaps()` compares Manabi with the macOS romaji
input table as commonly documented and must stay empty (a test checks it). Kana assist added the
macOS inputs `wyi` (ゐ), `wye` (ゑ), `hwa`/`hwi`/`hwe`/`hwo` (ふぁ…ふぉ) and `dzu` (づ) on 2026-11-17.

Modules (`demo-vault/`): `build.ts` (read, build, write), `legacy.ts` (old schema → kind, tags, form
values), `convert.ts` (Manabi rendering and section placement), `cleanup.ts` (body clean-up), `images.ts`
(embedded and linked images), `config.ts` (theme, snippets, plugins, settings), `notices.ts` (licences),
`vault.ts` (Manabi's data.json, templates, home note, README, support notes), `guards.ts`, `markdown.ts`,
`report.ts` (change counts, shipped components and adapted settings, printed after each run), `links.ts`
(the link check), `navigator.ts` (logo and Notebook Navigator settings), `vendor.ts` (pinned releases). Tests: `test/scripts/demo-vault/`, golden fixtures (synthetic notes) in
`test/fixtures/demo/vault` → `test/fixtures/demo/expected`. After changing the conversion, rebuild the
expected vault with `npm run demo:build -- --vault test/fixtures/demo/vault --out test/fixtures/demo/expected --vendor test/fixtures/demo/vendor`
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
`![[Note#^block]]`; PDF links `[[x.pdf]]` (10); one `file:///` Markdown link to a local image (since
replaced by the user with `[[RomajiEquivalents.jpg]]`); no image embeds in bodies (covers only in `banner`).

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
- Review tags (spec 002): vocab, kanji, grammar and own notes get Manabi's review tags through the app's
  `reviewSystemKeys` (`fukushuu/<kind>[/<type>]` plus `fukushuu/chapter/<c>` per chapter tag), with the root
  from `reviewRoot` (Manabi's `reviews.tag`; the build has no Spaced Repetition to follow) and `reviews.enabled`
  / `reviews.kinds` of the demo settings. Collections, books, chapters and plain notes get none.
- Dropped: `kinko/demo`, `VaultVersion`, `EnglishEnabled`, `RomajiEnabled`, `NativeLanguage`,
  `NativePreferred`, `obsidianUIMode`, `banner*`. The demo's settings take German as the native language
  (all notes had `NativeLanguage: de`, `NativePreferred: true`).
- Folders: Manabi's default folders (data.json = defaults). They equal the source folders except
  collections: `コレクション - (Collections)` → `語彙集 - ごいしゅう (Collections)`.
- Sections: the old template sections are placed into the Manabi template's sections (`convert.ts`
  `PLANS`), e.g. vocab “Example Sentences” → “Example sentences”, grammar “General Usage” → “Usage”,
  chapter “Own Material” → “Own material”; other sections keep their heading. Empty old vocab sections
  (“Related Words”, …) are dropped.

### Clean-up

Dataview blocks are removed; inline `` `=this.x` `` becomes the property value (else it is removed); Meta
Bind buttons and the old boilerplate callouts go, as do callouts this clean-up left without a body (a callout
that had only a title keeps it). PDF links and embeds, and links and embeds of images the vault cannot copy,
are removed (a line left with only a label goes too); a `file:` link is left in the note and refuses the build (note scan); web links stay. Links to notes outside the demo set become their visible text, embeds of them are removed; links
between demo notes stay.

### Decisions (first build, confirmed by the user 2026-11-17)

- Support notes: only newly written ones (above); `How-To AI Prompt` stays, rewritten for Manabi.
- `BookName` is dropped: Manabi's `book_name` is the title (`Marugoto Rikai A1`, was `Marugoto Rikai`).
- `Genki Vol 1` is now tagged `kinko/demo`, so chapter `GenSV1C00` links to its book.
- Collections follow Manabi's default folder `語彙集 - ごいしゅう (Collections)`.
- `CollectionCode: Countries` becomes `countries` (Manabi's code pattern is lowercase).
- `#goishuu/particles` (6 grammar notes) is removed: the Particles collection is not in the demo set.
- Card lines are kept as written. Three notes have several (`ありがとう`, `ください`, `さき`) and
  `いただく`'s line starts with `いただきます`; Manabi's edit form updates a card only when exactly one line
  starts with the title, so editing these notes leaves their cards alone.
- Web links to PDFs (one in `Kana Tips & Tricks`) stay; only links to PDF files in the vault are removed.
- The stray empty `th:` property (`おはようございます`) is dropped; `はなす` had `NihongoDictionary: はなする`
  (the reading is taken from the title).
- `とけい` keeps a `[!vocab]` callout with its description (the old callout had a body line).

### Reuse by the migration of the author's vault

`manabi-privat/scripts/migrate-to-plugin.ts` imports these modules (only through its `scripts/migrate/upstream.ts`)
and calls `convertNote` per note; keep the names it imports exported and their signatures stable
(`test/scripts/demo-vault/migration.test.ts` guards them). Its additions, all off for the demo build:

- `ConvertEnv.options` (`ConvertOptions`): `keepFileLinks` (PDF and attachment links and embeds stay; images the
  vault cannot copy still go), `keepUnresolvedLinks` (links to notes outside the set stay links, embeds stay),
  `keepBannerProps` (`banner*` stay unchanged after Manabi's keys, also on plain notes). `DEMO_OPTIONS` is the default.
- `convertNote(note, env, mapped)`: a caller-built `MappedNote` replaces `mapNote`. This is how the old kanji note
  is converted (`kanji` target kind, folder role `kanji`, template sections Notes and Flashcard); `targetKind` never
  detects kanji and `mapNote` refuses them.
- `convertNote` writes review tags as configured in `env.settings.reviews` (on by default); a caller turns them
  off with `reviews.enabled: false`.
- `DemoFacts.reviewTag` is optional: without it Spaced Repetition's `tagsToReview` keeps the entries a note
  has, else its default `#review` (the behaviour before spec 002); the demo build always sets it.
- `AdaptContext` is exported; `keepReviewState` keeps Spaced Repetition's `buryDate` / `buryList` (the demo resets
  them). Iconic entries for paths and tags outside `facts` are removed, so the facts must name the converted paths.
- `romajiTableFile()`: path and text of the generated romaji input table.

## check-demo-links

```bash
npm run demo:check-links                     # manabi-demo/
npm run demo:check-links -- --vault <dir>
```

Lists every external http(s) link in the vault's notes (outside code), checks each once with HEAD, falling
back to GET when HEAD is refused or fails, with a 10 s timeout and four requests at a time, and prints the
dead and redirected links per note and a summary. Requests carry the User-Agent `manabi-demo-link-check/1.0`;
response bodies are cancelled unread. It only reports and exits 0. It is not part of
`demo:build`, which stays deterministic and offline. A 429 means the site rate-limited the check, not
necessarily a dead link.
