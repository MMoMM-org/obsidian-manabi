# Research — 001-manabi-core

Agent-team research, 2026-11-06. Four read-only researchers: **inventory** (source vault), **platform**
(Obsidian API/guidelines/build), **integrations** (other plugins), **ux** (flows/states).
Source vault: `../manabi-privat/vault/` (abbrev. T/ = Support/Templates/Templater,
MB/ = Scripts/Metabind, DV/ = Scripts/Dataview, US/ = Scripts/Templater, CFG = VaultConfiguration.md).
`[inferred]` = not read directly.

> **Sensitive:** `vault/.obsidian/plugins/translate/data.json` holds a live DeepL API key in plaintext.
> Never copy it into this repo, fixtures, or the demo vault.

---

## 1. Inventory — what the source vault does today

### 1.0 Creation machinery (all types)
- New files land in Inbox (`app.json newFileFolderPath`). Templater folder template Inbox → `_NewNote`,
  which picks `t_<type>` by substring match on the folder path (Collections, Vocabulary, Support→_Sumimasen,
  Kanji→**t_kanji missing**, Grammar, Exercises, Spaced→**t_flashcard missing**), else `j_getTemplate`
  (two suggesters over `#kinko/type/*` tags and `Alias::` comments; cancel → t_note).
- `t_<x>` includes `u_<x>` (user override) if present else `v_<x>`; every `v_` appends `c_<x>`. **No u_/c_ files exist.**
- `x_frontmatter` writes `Created` and `VaultVersion`.
- Second path: Meta Bind buttons `MB/create*.js` read raw `v_` text, replace `// variable: X … // end` blocks
  with injected values, create the file in Inbox and run `templater.parse_template`. Fails: cancelled prompt
  leaves `null.md`; `"` in input breaks the JS; string-valued `tags` crashes `.filter`; trailing `, ` → empty tag.
- `j_getPathByString`: regex over folder paths by English "(…)" part (Templates, Books, Book, Exercises,
  Collections, Grammar, Notes, Vocabulary); throws if none.
- Every catch uses undefined `NotificationType.Error` → the error handler itself throws.

### 1.1 Vocab (verb/noun/adjective/adverb/other) — 111 notes
- Inputs (v_vocab): title → **moved to Vocabulary immediately** → type suggester → kanji check (**not awaited →
  always returns early** for kanji titles; kana prompt unreachable) → English (auto/prompt) → native (auto/prompt)
  → romaji (j_kanaToRomaji/prompt) → verb type (Godan/Ichidan/Irregular).
- Frontmatter: Created, VaultVersion, tags `[nihongo/vocab/<type>, linker-include, ankikaado?, book/chapter tags]`,
  per-note copies of EnglishEnabled/RomajiEnabled/NativeLanguage/NativePreferred, NihongoDictionary, NihongoRomaji,
  NihongoKanji (always empty), NihongoVerbType, TranslationEnglish, TranslationNative, aliases, description
  (native if NativePreferred), obsidianUIMode: source. All 111 notes also carry 0.1-era NihongoMasu/Te/Ta/Nai/Ba/Volitional.
- Body: `[!vocab]` + dv_vocabMain; per type x_verb (BUTTON with undefined id `verbForms`; existing 17 verb notes use
  `vocabForms`) + forms callout / x_adjective (forms) / x_noun "Related Words" / x_adverb "Related Forms" /
  x_other "Expressions…"; then Example Sentences (BUTTON addSentence), Notes, Flashcards (`[!flashcard]-` help,
  link typo `]]]`), last line `<title><:::|:=:><description>`.
- Button context: chapter → `gakushuu/chapter/*` tags, else book tags.
- vocabMain: pick field → prompt; translation edit offers updating description; editing Kanji appends to aliases (never removes).
- vocabForms: verb Masu/Te/Ta/Nai/Ba/Volitional(**writes `NihongoVol`**); adjective 9 keys
  `NihongoAdj{Pres,Past}{Aff,Neg}{Plain,Pol}` + `NihongoAdjAdv`. Swaps old→new value in **aliases** (bug: arrays never removed).
- dv_vocabMain: table Description, Romaji, Kanji, Translation, English, Verb type with config icons (image icons supported).
  dv_vocabForms reads `NihongoVol` — **data has `NihongoVolitional` (6 notes), so never shown.** Populated: Masu 13, Te 13, Ta 8, Nai 6, Ba 6. **0 adjective notes.**
- addSentence → `a_translateContent`: selection or prompt → lines Japanese / native / English / romaji with icons;
  ignores Translate* flags; romaji wrong for kanji text.

### 1.2 Kanji — never implemented
- Spec `Kanji Structure.md`: frontmatter aliases (incl. okurigana), description, onReading[], kunReading[];
  body reading table, Kanji|Kana|Meaning|Native table, `[!kanji]` mnemonic, Radicals::, `[!description]`,
  `[!bookref]`, Okurigana / Examples / Look-a-Likes, flashcards. Readings before first heading for hover preview.
- Only `漢字/文.md`, hand-made: kunReading ["[[ぶん]]"], Radicals::, KLC::, GenkiLook:: (book index numbers);
  no tags; flashcard line is an unfilled placeholder (junk SR cards).

### 1.3 Grammar — 8 notes
- Inputs: title, description. Frontmatter tags `"nihongo/grammar, linker-include"` (string), description; aliases by hand.
- Body: `[!info]-` help (links missing How-To), General Usage, Use Cases and Examples (BUTTON tableGrammar — undefined),
  Rules, References `[!bookref]-`. Example tables Kana and Kanji | Kana Only | Romaji | English | Translation.
  Inline `#goishuu/particles` puts a grammar note in a collection.

### 1.4 Collection — 7 notes
- Inputs: title, CollectionCode (default title), description. Tags `goishuu/<code lc>`, book/chapter tags, `nihongo/collection`
  (space in code → invalid tag). Codes: countries, goodbye, namesuffix, particles, question, time, wenig.
- Body: help, Other Information + `[!bookref]-` naming the tag, two dv_collectionNotes views (classifier manabi, nihongo), References.
  Content: hand tables with [[vocab]] links; block refs embedded into chapters (`![[Countries#^5f9265]]`).
- dv_collectionNotes: notes whose tags contain the code as **substring** (over-match), shows names not links.

### 1.5 Book — 3 notes
- Inputs: name (+confirm), description, BookType Study/Work/Utility, BookFamily (existing or new), BookLevel (within family or new),
  BookCode = family[0..3]+type[0]+level[0]+level digits (+A/B suffix), OK/manual (manual loop can't accept existing code),
  first chapter 0/1.
- Folders from `BookPath:: bookFamily - bookLevel` (split on " - "), creates Books/… **and an empty Exercises/… mirror**.
- Title adjust: name=family → append type+level; else append level if missing. Move path has `//`.
- Frontmatter: tags `[gakushuu/book/<family>/<code>]`, BookType, BookLevel, BookName (trailing space), BookFamily, BookCode,
  NextBookChapter, description, obsidianUIMode: preview; banner* by hand.
- Body: Learning Material, Get working (BUTTON newChapter/newCollection/newNote), Chapters (dv_bookChapters),
  Collections (dv_bookCollections), Notes (dv_bookNotes; never shows vocab/grammar/exercises).

### 1.6 Chapter — 5 notes
- Inputs: title, description, pages; book from button context or suggester (list includes chapters); number NextBookChapter or other.
  Sets book `NextBookChapter = n+1`. `v_chapter` standalone: **bookFamily undefined → ReferenceError**.
- BookChapter `C`+pad2, ChapterCode = BookCode+BookChapter, tag `gakushuu/chapter/<family>/<chaptercode>`; title `<ChapterCode> - <name>` in book folder.
- Frontmatter: book tags + chapter tag, `Book: "[[…]]"`, BookFamily, BookCode, BookChapter, ChapterCode, description,
  aliases (string), **all banner* keys copied from book**, obsidianUIMode: preview.
- Body: Chapter Information `[!description]` (Pages, `=this.description`), BUTTON newVocab/newCollection/newNote/newExercise,
  Notes which Reference this Chapter (dv_chapterNotes: #manabi notes with ChapterCode tag/property — **vocab and collections not listed**), Own Material.

### 1.7 Exercise — 0 notes
- Inputs: title, description; book + chapter (chapter list = whole family). Moved to Exercises/<Family>/<Level>/, title `<ChapterCode> - <title>`.
- Frontmatter: tags `manabi/excercise` (typo), aliases, `Chapter "[[… ]]"` (trailing space), ChapterCode. No book/chapter tag;
  banner **not** copied (contrary to design). Body: help, Examples (BUTTON tableVocab — undefined), References.

### 1.8 Own note — 5 notes
- Inputs: title, description, own tag yes/no → existing `#manabi/*` or new. Subfolder-of-Notes → `manabi/<subfolder>` feature
  **broken** (TDZ). Tags `manabi[, context][, own]`. Existing: manabi/grammar ×4, manabi/tips_tricks.
- dv_verbListByType("Godan|Ichidan|Irregular"): vocab with that NihongoVerbType — link, dictionary form, romaji, masu.

### 1.9 Other
- Home (Homepage plugin): `[!ganbarou]` dv_homeNote (version notice / "Let's learn Japanese!"), "First time user" callout,
  Recent Work (dataview TABLE LIMIT 10 unsorted), CALENDAR on ctime, dv_nextup (**missing**). `i_nextUp` key "Next Up::" vs doc "Next-Up::".
- Welcome placeholder, Scrap paper empty, Inbox orphans `Masu-Form.md`, `null.md`.
- Versioning: `VaultVersion.md` (0.2); 129 notes at 0.2, 14 at 0.1; ChangeLog buttons bulk-update VaultVersion; dv_notesWithOldVersion; `dv_changelog` vs `dv_changeLog.js` case mismatch.

### 1.10 VaultConfiguration options → readers
| Option | Value | Read by |
|---|---|---|
| EnglishEnabled, RomajiEnabled, NativeLanguage, NativePreferred | true/true/de/true | v_vocab (copied per note), a_translateContent, dv_vocabMain/vocabMain (per-note copy), dv_verbListByType |
| TranslateEnglish/Native/Romaji | true | v_vocab only |
| IconEnabled, IconJapanese/Romaji/English/Native | 🇯🇵 🎌 🇬🇧 🇩🇪 | a_translateContent, dv_vocabMain |
| FlashCardsAuto, FlashCardsBiDi | true/true | v_vocab (tag ankikaado + line, `:=:` vs `:::`) |
| BookPath | bookFamily - bookLevel | v_book |
| TableGrammar, TableVocab | single colon → not parsed | nothing (unfinished table buttons) |

### 1.11 Tags and properties in use
- Tags: kinko/demo 136 (hand), linker-include 119, ankikaado 111, nihongo/vocab/{noun 73, verb 16, other 16, adverb 6, adjective 0},
  nihongo/grammar 8, nihongo/collection 7, goishuu/<code> 7 (+inline), gakushuu/book/<family>/<code> (gensv1, msa1, mwa1),
  gakushuu/chapter/<family>/<chaptercode> (5), manabi 5 (/grammar 4, /tips_tricks 1), kinko/documentation 2, kinko/note 2;
  template-only kinko/template, kinko/type/*.
- Inconsistent roots (kinko/type/… vs gakushuu/, nihongo/, manabi/, goishuu/); doc examples differ from reality.
- Properties: tags 144, Created 143, VaultVersion 143, description 140, obsidianUIMode 139 (source 130 / preview 9),
  aliases 127; vocab block ×111; NihongoVerbType 16 (Godan 9, Irregular 5, Ichidan 2); book/chapter keys ≤8;
  banner 9; CollectionCode 7; onReading/kunReading 1; NextBookChapter once as string "3"; stray empty `th:`.
  Defined but unused: NihongoVol, 9× NihongoAdj*.

### 1.12 Romaji / translate helpers
- `j_kanaToRomaji`: っ only for hiragana; っ+combined kana loses a char; no small ぁ…, ヴ, extended katakana; ー combining macron, dropped word-final;
  no ん' disambiguation; kanji pass through. Existing data uses doubled vowels (Oosutoraria, koohi).
- `j_translateString`: crashes without Translate plugin; reads `detect().detected_language` but API returns `detected_languages[]` → shortcut never fires.
- Dead: `j_romajiString - Copy.js` (romaji2kana.com network call), `j_setPropertyValue - Copy.js` (needs MetaEdit).

### 1.13 Consolidated bug / dead-code list
Missing templates t_kanji, t_flashcard, all c_/u_; missing How-To notes and other link targets; undefined buttons verbForms/tableVocab/tableGrammar;
dv_nextup missing; NihongoVol vs NihongoVolitional; v_vocab kanji early return; v_chapter bookFamily; v_note TDZ + suggester arg order;
v_exercise typo/trailing space/family filter/no tags/no banner; v_book manual-code loop, `//`, empty exercise tree, code formula drift;
Meta Bind injection failures; NotificationType; a_translateContent flags/romaji; substring over-matching in views;
unused QuickAdd, CustomJS (missing folder), js-engine, MetaBind Buttons.md, missing custom-buttons snippet;
designed-not-built: flashcard sub-tags, QuickAdd flows, link-existing action, location-based tags, CHANGEME onboarding, Publish tagging.

---

## 2. Platform — Obsidian constraints

- Installed typings **obsidian 1.14.4**. Public releases: 1.13 (2026-07-30), 1.14 (2026-10-05), **1.15 current (2026-11-02)**.
- **Declarative settings** `getSettingDefinitions()` @since 1.13.0 (d.ts:7443): control/render/action/group/list/page items,
  `update()`, `refreshDomState()`, `getControlValue/setControlValue`; shows in global settings search. `display()` deprecated,
  not called when definitions are non-empty. Migration guide recommends minAppVersion 1.13 + definitions only.
  Lint: `prefer-setting-definitions` (warn), `require-display` (error if min < 1.13 and no display), `no-unsupported-api`
  flags @since > minAppVersion. Field reports: custom DOM outside `render` items disappears → HeaderSection must be a `render` item.
  Mock `PluginSettingTab` needs getSettingDefinitions/update/getControlValue/setControlValue.
- APIs (all ≤ 1.13): processFrontMatter 1.4.4; Vault.create 0.9.7 / createFolder 1.4.0 (**throw if exists**);
  getFileByPath/getFolderByPath 1.5.7; MetadataCache changed/deleted/resolved (changed not on rename → also vault rename;
  resolved fires after every modify → never full rebuild on it); registerMarkdownCodeBlockProcessor + MarkdownRenderChild/ctx.addChild;
  SuggestModal/FuzzySuggestModal/Modal; workspace `file-menu` (narrow TFolder) / `files-menu`; onUserEnable 1.7.2;
  onExternalSettingsChange 1.5.7; debounce; Platform.
- `app.plugins` is **not in public typings** → only optional, feature-detected, behind a typed shim; never a hard dependency.
- Guidelines/lint: no default hotkeys; no plugin name/id or "command" in command names/ids; checkCallback for conditional
  commands; sentence case; setHeading/groups, no "settings" in headings; no innerHTML; Vault API not adapter; Vault.process /
  processFrontMatter; getFileByPath not iteration; normalizePath; fileManager.trashFile; vault.configDir; no inline styles;
  this.app not global app; quiet console; register* cleanup. Auto-creating content on install: guidelines silent →
  **create only on user action** (command, settings action, onUserEnable confirm). Only main.js/manifest.json/styles.css ship.
- `.md` bundling: esbuild `loader {".md":"text"}` + **`charset: "utf8"`** (else Japanese escaped, 2–3× size);
  `declare module "*.md"`; vitest currently **fails** on .md imports → `md-as-text` load plugin in vitest.config.ts (verified). Not `?raw`.
- **wanakana 5.3.1** (MIT, WaniKani, last push 2026-06-29; no Node APIs, no lookbehind; ~12.5 KB min / 4.8 KB gz).
  Measured: wapuro style without macrons (toukyou, ookii, sensei; ラーメン→raamen, コーヒー→koohii); **particles not handled**
  (watashiha, honwo); trailing/lone っ dropped; kon'ya ok; ヴァ→vua; kanji pass through → romanise only from the kana reading.
  customRomajiMapping is global (は→wa breaks はな). Alternatives: kuroshiro (12–20 MB dict, no), `hepburn` npm (macrons).
  Recommend: wanakana pinned exact + tested post-processor (particles field-driven, trailing っ, optional macron style) + frontmatter romaji override; no bind().
- Mobile: no Node imports (lint guards), no regex lookbehind (iOS < 16.4). **NFC/NFD**: `語彙 - ごい (Vocabulary)` NFD ≠ NFC;
  Obsidian 1.13.5/1.13.6 NFD regression; normalizePath applies NFC per 1.14.4 d.ts (since-version unverified) → normalise both sides,
  identify note kinds by frontmatter, NFD test fixtures. Links via fileManager.generateMarkdownLink. Test with emulateMobile.
- Performance (5–20k notes): one plugin-owned **index** — time-sliced build after onLayoutReady + first resolved; maps
  type→paths, book→chapters, path→summary (frontmatter fields only); incremental changed/deleted/rename; debounced, diffed
  change event; views are MarkdownRenderChild subscribers re-rendering only when affected; capped/paginated lists; index unit-tested as pure logic.

---

## 3. Integrations — contracts with other plugins

- **translate** (fevol, 1.4.9, in community list, **unmaintained since 2024-07-02**, 45 open issues): `app.plugins.plugins.translate.api`:
  `canTranslate`, `canDetectLanguage`, `translate(text, from="auto", to?, opts?) → {status_code, translation, detected_language?}`,
  `detect(text)` (first 20 words) `→ {status_code, detected_languages[]}`; errors as values `{status_code>=400, message}`;
  from==to → input unchanged. Providers incl. DeepL (detect costs DeepL quota), Google, Azure, … local bergamot/fasttext.
  Vault config: DeepL, `security_setting: none` (key plaintext). Contract: lazy lookup per call
  (`enabledPlugins.has("translate") && api?.canTranslate`), skip detect, timeout, any non-200/missing/throw → manual entry with message.
  Manual path is first-class. PRIVACY.md: delegated network path.
- **Spaced Repetition** (vault 1.13.3, upstream 1.15.4 maintained): flashcardTags `#ankikaado` but **convertFoldersToDecks = true**
  (deck = folder; every `:::`/`:=:` line in the vault is a card); multiline `?`/`??`; `==…==` → cloze; SR writes
  `<!--SR:!date,interval,ease-->` at line end. Contract: single line `front<sep>back`; preserve SR comment when rewriting;
  never emit bare `?`, `==…==` or example separator lines (docs and `文.md` currently produce junk cards); read separators/tag
  from SR settings with fallbacks `:::` `:=:` `#ankikaado`; keep tag (covers convertFoldersToDecks=false). Optional.
- **Banners**: Pixel Banner (`pexels-banner` 3.5.5) reads banner, banner-x/-y/-height/-display/-content-start/-repeat/-fade/-radius/…,
  icon*; Graph Banner reads no frontmatter. Contract: copy **every `banner*` key** book → chapter/exercise (configurable prefix list). Optional.
- **Virtual Linker** (1.5.2, **not in community list**): only `linker-include` tag makes notes link targets (folder setting broken by
  unescaped parentheses); `includeAliases: true` → **conjugated forms in aliases auto-link to the base word** (core UX).
  Contract: write `linker-include` on vocab/kanji/grammar; write conjugations into aliases, deduplicated.
- folder-notes (templatePath → `_NewNote.md`, breaks without Templater — migration note); supercharged-links (empty, optional);
  view-mode-by-frontmatter (`obsidianUIMode` existed for dataviewjs/Meta Bind → drop or setting); homepage (README);
  various-complements (dictionary placeholder; possible later export); iconic (English substrings in folder names; tag `handsoff` = red lock
  → never rewrite such notes); custom-sort (suspended); **callout-manager** defines callouts vocab, kanji, grammar, flashcard, bookref,
  description, ganbarou (icons only) → **ship callout CSS in styles.css**.
- Snippets: MetaBind.css (obsolete), supercharged-links-gen (empty), Vault_Japanese_Icon/Logo (vault branding), custom-buttons (missing file).
- README "works well with": Spaced Repetition (strongly), Translate, Pixel Banner, Virtual Linker, Folder Notes, Iconic, Homepage. None required.

---

## 4. UX — flows and states

### Frictions found (F1–F10)
F1 kanji check bug / t_kanji missing · F2 cancel doesn't cancel · F3 up to 8 sequential vocab dialogs · F4 book flow 8+ dialogs and trapping
code loop · F5 chapter/exercise book picker ignores context · F6 broken error notices · F7 edit = one field at a time; 6 verb + 9 adjective forms
· F8 `u_` "your copy wins" model worth keeping · F9 "applies to new content only" · F10 hand-deleted first-time/changelog callouts.

### First run
Empty vault → one-time "Set up Manabi" modal (Initialize / Choose folder names first / Not now); non-empty vault → one clickable Notice,
then never again; `initState never|done|dismissed`. Init preview grouped Create / Already exists / Conflict → report modal (no file, Copy report,
next-step buttons); idempotent. One notice per plugin version when bundled templates are newer (toggle).

### Creation modals (shared contract)
One form, title first/focused/prefilled; Esc/Cancel creates nothing; inline validation (required title, filename sanitising preview,
duplicate → Open existing / Create anyway); Location line with change; auto-filled fields badged, editable, never overwritten once edited;
async translation (debounce, spinner, failure hint, never blocks); open note after create (setting); write failure keeps modal + input.
Per type: vocab (type segmented, reading required only with kanji + romaji→kana assist, romaji, English, native, description, verb type optional
"Unknown", adjective i/na, context chip, flashcard toggle + preview, per-kanji "create kanji note"), kanji (single CJK char, meaning, on'yomi,
kun'yomi, optional strokes/JLPT, flashcard), grammar (pattern, JLPT optional), collection (code `[a-z0-9-]+` auto), book (family/level comboboxes,
live unique code, no loop, preview of title/path), chapter (book locked from context, number from NextBookChapter, duplicate warning), exercise
(cascading book/chapter, table type), own note (tag combobox).
Entry points: commands per type + "New note…" picker; one ribbon icon (toggle); folder context menu "New Manabi note here" (type preselected by role);
editor selection "Create vocab/kanji from selection"; `manabi-actions` block in book/chapter; no default hotkeys.

### Editing, views, templates, settings, a11y
- Edit vocab modal: Main + Forms (verb 6 / adjective 9), frontmatter only, type change moves tag, optional flashcard line update,
  external-change guard. v1.x: "Suggest forms" (only empty fields).
- Views (vocab card, forms, book chapters, chapter notes, collection notes, home): normal / empty (with action buttons) / missing-reference
  states; errors rendered inside the block; debounced re-render; home welcome replaces the hand-deleted callout.
- Templates: HTML-comment help header (placeholders, auto-injected keys, stripped on create); settings list with status chips
  (default/modified/update available/missing), Restore default; update check: unmodified (hash) → Update in place, modified → `.new.md` / diff / skip;
  error handling: unknown placeholder → created + Notice; invalid YAML → not created, modal shows error; missing template → bundled default + Notice;
  required system keys always injected; "Validate templates" command; "Insert placeholder" command.
- Settings sections: top actions; Languages and translation; Flashcards; Folders (rename existing folder offer); Books (path pattern preview);
  Templates; Creation; Display (icons).
- IME: never submit on Enter while composing (`isComposing || keyCode 229`, compositionend next-tick flag); auto-fill on compositionend/debounced;
  wanakana romaji assist only on reading fields with toggle. Keyboard: Tab order, Cmd/Ctrl+Enter, Esc, arrow keys on segmented controls,
  aria-describedby, role=alert. Mobile: Obsidian Modal, collapsed optional fields, sticky action bar, 44 px targets, unified diff.
- 40 candidate user stories US-01…US-72 (Given/When/Then) — adopted into requirements.md.

---

## 5. Follow-up — translation alternatives (integrations, 2026-11-06)

- **Other plugins:** none of ~80 translate/dictionary/japanese plugins exposes a callable API (deepl, language-translator,
  obsidian-translator, translate-inline: commands only; selection-translator and japanese-popup-dictionary are GPL-3.0,
  interoperate only, never reuse code). Fevol's Translate is the only programmatic API.
- **Dropping Translate support loses:** auto-fill of TranslationEnglish/TranslationNative/description and sentence translation,
  and its ~13 providers (incl. offline Bergamot). Keeping it costs a ~50-line adapter; the manual fallback is needed anyway.
- **Own provider via `requestUrl`:** easy; key in `app.secretStorage` (@since 1.11.4, keeps it out of data.json).
  DeepL Free 500k chars/month, ja/de supported, Free tier may train on content → PRIVACY warning. LibreTranslate self-hosted
  needs no key but weaker ja↔de (unverified); Google Cloud needs billing (unverified). Developer policies require README
  disclosure of network use; opt-in, disclosed calls pass review. Contradicts "no network calls" → needs an ADR.
- **Offline JMdict:** EDRDG licence = CC BY-SA 4.0 on the data only; "Software using these files does not have to be under any
  form of open-source licence." Obligations: attribution, licence link, update procedure. Bundling impractical (German 76 MB JSON).
  User-imported file (jmdict-simplified 3.6.2: ger 7.0 MB gz / 129k entries, eng-common 1.4 MB gz) into IndexedDB = no network,
  nothing distributed. Single words only; conjugated forms need deinflection.
- **Recommendation:** v1 Translate adapter + manual (zero network calls). v1.x optional user-imported JMdict lookup.
  Later, only with an ADR: direct DeepL/LibreTranslate client, off by default.

---

## 6. SDD research extracts (2026-11-07)

Condensed from the four SDD research reports; referenced by plan tasks.

### 6.1 Mock additions (T1.3)
- Events/Component: real emitter (`on` → EventRef, `off`, `offref`, `trigger`); `load`, `unload`, `addChild`, `register*` that bind; `_runCleanup` on every Component.
- FakeVault: Map-backed; `create`/`createFolder` throw if the path exists; atomic `process`; `modify`, `read`, `cachedRead`, `rename`, `delete`, `trash`, `getFileByPath`, `getFolderByPath`, `getMarkdownFiles`, `getAllLoadedFiles`; events; `failNext(op, err)`; `normalizePath` applies NFC (switchable).
- TFile/TFolder: real `parent`/`children`, `basename`/`extension` from path, `stat.mtime` changes on modify.
- MetadataCache: `getFileCache` parses frontmatter (dev dep `yaml`); `changed`/`deleted`/`resolved`; `getFirstLinkpathDest`, `fileToLinktext`.
- fileManager: `processFrontMatter`, `renameFile` (emits rename), `trashFile`, `generateMarkdownLink`.
- Workspace: `onLayoutReady`, `file-open`, `active-leaf-change`, `file-menu`, `editor-menu`; `getLeaf`, `ensureSideLeaf`, `getLeavesOfType`, `revealLeaf`, `setActiveLeaf`, `getActiveFile`, `openLinkText`, `requestSaveLayout`, `updateOptions`, `trigger`.
- WorkspaceLeaf/ItemView: `setViewState`/`getViewState`, `view`, `detach`; `contentEl`, `getViewType`, `getDisplayText`, `getIcon`, `onOpen`/`onClose`, `navigation`; `registerView`.
- Modal, SuggestModal, FuzzySuggestModal; MarkdownRenderChild, MarkdownRenderer.render, code-block and post-processor registries; editor (`getCursor`, `replaceRange`, `getSelection`, `somethingSelected`); commands with `checkCallback`/`editorCheckCallback` and `executeCommandById`.
- Settings: `getSettingDefinitions`, `update`, `refreshDomState`, `get/setControlValue`, `SettingGroup`, `controlEl`, `addExtraButton`, `setDisabled`, a definitions renderer.
- Misc: `Scope`, `Keymap.isModEvent`, writable `Platform`, `debounce` (fake timers), `setIcon`, `Notice` with `noticeEl`, `requestUrl` spy failing the test, `app.plugins` with fake translate / spaced-repetition / virtual-linker.

### 6.2 Romaji golden table (T2.3) — default (doubled) / macron
とうきょう toukyou / tōkyō · コーヒー koohii / kōhī · おおきい ookii / ōkii · おかあさん okaasan / okāsan · ゆうびん yuubin / yūbin · きって kitte · がっこう gakkou / gakkō · ざっし zasshi · こんや kon'ya · ほんい hon'i · ほんの honno · しんにち shinnichi · きょう kyou / kyō · しゅくだい shukudai · じゃあ jaa / jā · ティ ti · ファイル fairu · ヴァイオリン vaiorin · ヴ vu · ビール biiru / bīru · ラーメン raamen / rāmen · あっ a' · つづく tsuzuku · ちぢむ chijimu · はな hana · かな kana · こんにちは konnichiwa · こんばんは konbanwa · sentence わたし は がくせい です → watashi wa gakusei desu · ほん を よむ → hon o yomu · がっこう へ いく → gakkou e iku / gakkō e iku · 食べる → `{ok:false, reason:"kanji"}` · "" → `{ok:false, reason:"empty"}`.

### 6.3 Live test list (T7.2/T7.3)
Fresh vault: setup dialog once, no writes before action · init on empty vault, report, idempotent re-run · vocab with kanji through the real form (file, frontmatter, tags, `linker-include`, kanji companion) · "Create anyway" suffix · form tab survives opening other notes · edit conflict via external write · linker in Live Preview and Reading view, not in code/links/properties/cursor line; hover preview and click · folder rename with link update · view refresh after another note changes · NFD folder on disk found by NFC setting · settings search finds Manabi · `emulateMobile(true)` form layout · IME via CDP `Input.imeSetComposition` + Enter does not submit · perf smoke on 5k notes (no main-thread frame > 50 ms). Run on Obsidian 1.13.4 and latest.
