---
tags: []
---
# Look & Feel
- I will not remove the showing of the notename in the note as first line
- I will a clean design, only highlighting important information
	- looking at minimal, anupuccin and catpuccin as theme
- I will use some custom callouts to add structure and color

# Documentation
- The vault's own notes on structure and names: this note, [[Folder Structure]], [[Naming Conventions]], [[Manabi vs Gakushuu]]
- How Manabi works: [[How to use Manabi]], [[Romaji input table]], [[How-To AI Prompt]]

# Behavior
Since 2026-11 the vault runs on the [Manabi plugin](https://github.com/MMoMM-org/obsidian-manabi). It replaces Templater, QuickAdd, Dataview, Meta Bind and CustomJS, and the old `VaultConfiguration` and `VaultVersion` notes.

- Settings → Manabi holds the configuration: folders, languages (German as native language), romaji, flashcards, review tags, links
- Manabi's forms (**New note…**, ribbon icon, right-click on a folder) create every note kind
	- translate Japanese to English and the native language (with the Translate plugin)
	- fill in Romaji (if enabled)
	- check titles and aliases for duplicates
	- copy `banner` and `icon` from a book note to its chapter and exercise notes
	- write the flashcard line for vocabulary and kanji notes (both ways)
	- add the tags based on the kind of note and its context (book, chapter, collection)
- Created inside a book or chapter, a note gets that book and chapter as its context
- Live views (vocab card, word forms, chapters of a book, notes of a chapter or collection) replace the Dataview scripts
- Words that have a note are linked automatically while reading, without changing the note text
- Folders can be renamed; then change the folder in Settings → Manabi → Folders

# Naming Conventions
- Folders
	- Kanji - Kana (English)
		- to support immersion
	- Books
		- Bookname
			- Volume
	- Exercises
		- Bookname
			- Volume
- Filename
	- BookReference - A short to the point name for the Book
		- the shorter the better
		- should be easy to remember
		- in this vault:
			- GenSV1 for Genki Volume 1
			- MSA1 and MWA1 for the two Marugoto Starter (A1) books
	- BookChapters - `BookReference`Cxx - Title
		- xx is the chapter number
		- e.g. `GenSV1C00 - Greetings and Numbers`
	- BookExercises - `BookReference`Cxx - Title
		- xx is the chapter number
	- Vocab / Kanji - just the vocab / kanji
- Aliases
	- Vocab / Kanji - the other spellings (kanji, kana) and forms
	- BookChapters - Title and chapter code
	- BookExercises - Title

# Templates
- Manabi's templates are in `サポート - (Support)/テンプレート - (Templates)/`, one per note kind (vocab, kanji, grammar, collection, note, book, chapter, exercise, home)
- they can be changed; Manabi tells when a newer version of a template is available

# Folder Structure
- the folder names follow the pattern Kanji - Kana (English), see [[#Japanese Names used in this vault]]
- the folders can be renamed, see [[#Behavior]]

- 受信箱 - じゅしんばこ (Inbox)
	- where new notes go that have no place yet
- 個人学習 - こじんがくしゅう (Personal Learning)
	- the location for your personal notes
	- ノート - (Notes)
		- where your own notes go
	- 復習カード - ふくしゅうカード (Spaced Repetition Cards)
		- where your own Spaced Repetition Cards go
	- メモ用紙 - めもようし (Scrap paper)
		- a note for quick notes
- 学習資料 - がくしゅうしりょう (Learning Materials)
	- where all your learning material goes
	- 本 - ほん (Books)
		- where the books you use to study Japanese go, as Book family / Level (e.g. `Genki/Vol 1`)
		- the chapter notes are in the book's folder
	- 練習 - れんしゅう (Exercises)
		- where the exercise notes of your study go, as Book family / Level
	- メディア - (Media)
		- where your study media should go (which is used in the notes)
		- バナー - ばなー (Banners)
			- drop your banners in here, they will then show up in the book, chapter and exercise notes
		- 動画 - どうが (Video)
			- videos you want to include in your notes
		- 画像 - がぞう (Images)
			- images you want to include in your notes, also the vault logo (Notebook Navigator's banner)
		- 音声 - おんせい (Audio)
			- audio you want to include in your notes
		- 文書 - ぶんしょ (Documents)
			- documents which you want to store here, e.g. the PDFs of the books
- 日本語の柱 - にほんごのはしら (Pillars of Japanese)
	- the location for all things related to Japanese
	- 語彙集 - ごいしゅう (Collections)
		- where the collections notes go
			- e.g. numbers, counters, directions etc.
	- 語彙 - ごい (Vocabulary)
		- where the vocabulary notes go
	- 文法 - ぶんぽう (Grammar)
		- where the grammar notes go
	- 漢字 - かんじ (Kanji)
		- where the kanji notes go
- サポート - (Support)
	- everything which supports this vault
	- テンプレート - (Templates)
		- Manabi's templates
	- ドキュメント - (Documentation)
		- here is the documentation of the vault
	- 設定 - せってい (Configuration)
		- here is some configuration of the vault stored (e.g. the dictionary of Various Complements)
- Manabi.md
	- the home note

Folder notes are possible with Notebook Navigator (on, named like the folder), the vault has none yet.

```
//Folder Structure for Copy / Paste
受信箱 - じゅしんばこ (Inbox)
個人学習 - こじんがくしゅう (Personal Learning)
個人学習 - こじんがくしゅう (Personal Learning)/ノート - (Notes)
個人学習 - こじんがくしゅう (Personal Learning)/復習カード - ふくしゅうカード (Spaced Repetition Cards)
学習資料 - がくしゅうしりょう (Learning Materials)
学習資料 - がくしゅうしりょう (Learning Materials)/メディア - (Media)
学習資料 - がくしゅうしりょう (Learning Materials)/メディア - (Media)/バナー - ばなー (Banners)
学習資料 - がくしゅうしりょう (Learning Materials)/メディア - (Media)/動画 - どうが (Video)
学習資料 - がくしゅうしりょう (Learning Materials)/メディア - (Media)/画像 - がぞう (Images)
学習資料 - がくしゅうしりょう (Learning Materials)/メディア - (Media)/音声 - おんせい (Audio)
学習資料 - がくしゅうしりょう (Learning Materials)/メディア - (Media)/文書 - ぶんしょ (Documents)
学習資料 - がくしゅうしりょう (Learning Materials)/本 - ほん (Books)
学習資料 - がくしゅうしりょう (Learning Materials)/練習 - れんしゅう (Exercises)
日本語の柱 - にほんごのはしら (Pillars of Japanese)
日本語の柱 - にほんごのはしら (Pillars of Japanese)/語彙集 - ごいしゅう (Collections)
日本語の柱 - にほんごのはしら (Pillars of Japanese)/文法 - ぶんぽう (Grammar)
日本語の柱 - にほんごのはしら (Pillars of Japanese)/漢字 - かんじ (Kanji)
日本語の柱 - にほんごのはしら (Pillars of Japanese)/語彙 - ごい (Vocabulary)
サポート - (Support)
サポート - (Support)/テンプレート - (Templates)
サポート - (Support)/ドキュメント - (Documentation)
サポート - (Support)/設定 - せってい (Configuration)
```

# Tag Structure

Manabi sets the tags from the kind of note and its context. All its tags are below one root, `manabi`.

e.g. `manabi/collection/particles` for the notes in the collection `Particles` in `語彙集 - ごいしゅう (Collections)`

- `manabi`
	- `vocab`
		- `noun`, `verb`, `adjective`, `adverb`, … (the type of word)
	- `kanji`
	- `grammar`
	- `collection`
		- the collection note itself
		- `collection/<name>` on the notes of a collection, e.g. `manabi/collection/particles`
	- `book`
		- the book note itself
		- `book/<code>` on the notes of a book, e.g. `manabi/book/gensv1`
	- `chapter`
		- the chapter note itself
		- `chapter/<code>` on the notes of a chapter, e.g. `manabi/chapter/gensv1c00`
		- add it to any note to show it under the chapter
	- `exercise`
	- `note`
		- own notes, with a personal sub tag, e.g. `manabi/note/tips_tricks`
	- `demo`
		- set by hand: the note goes into Manabi's demo vault (`npm run demo:build` in obsidian-manabi); Manabi itself ignores it
- `ankikaado`
	- base tag for flashcards (Spaced Repetition)
- `fukushuu`
	- for the note review of Spaced Repetition
	- Manabi adds `fukushuu/<kind>` (e.g. `fukushuu/vocab/noun`) and `fukushuu/chapter/<code>` to vocab, kanji, grammar and own notes
- `linker-include`
	- from Virtual Linker (now off, Manabi links the words itself)

Until 2026-11 the vault had the roots `kinko` (vault), `nihongo` (Japanese), `gakushuu` (books, chapters) and `goishuu` (collections); the migration to Manabi moved them below `manabi`.

# Translations

- Translations are normally done by Translate
- Kana to Romaji translations are done by Manabi

# Obsidian Publish
- Obsidian Publish could demonstrate the vault
- I would include the following
	- Documentation
	- One Chapter of a Book
	- The necessary links to these notes
- This would be done by the `publish: true` setting in the Frontmatter ??
- Manabi's live views will not show in Publish

# Japanese Names used in this vault

## Vault Name

日本語学び (にほんごまなび) - Nihongo Manabi

This phrase can be translated as "Japanese Language Learning." It represents:
1. 日本語 (にほんご) - Japanese language
2. 学び (まなび) - learning, study

This compact phrase encapsulates the idea of cognitive learning of the Japanese language. It's short, meaningful, and easy to remember for Japanese learners. The use of まなび (manabi) instead of がくしゅう (gakushuu) gives it a more native Japanese feel and connects to the broader concept of learning from various sources, including experiences

## Tag Names

- 学び (まなび) - Manabi
	- Learning  / own
	- the root of all of Manabi's tags
- 暗記カード (あんき かーど) - Anki kādo
	- This term is commonly used to refer to flashcards, especially in the context of memorization and learning vocabulary
- 復習 (ふくしゅう) - Fukushuu
	- This word means "review" or "to review," and it is commonly used in the context of studying or revisiting previously learned material.

Former tag roots (until 2026-11):

- 学習 (がくしゅう) - Gakushuu
	- study / books
- 日本語 (にほんご) - Nihongo
	- Japanese
- 金庫 (きんこ) - Kinko
	- This term is commonly used to mean "safe" or "vault" in Japanese. It's composed of two kanji:
		- 金 (きん) meaning "gold" or "money"
		- 庫 (こ) meaning "storehouse"
- 語彙集 (ごいしゅう) - Goishuu
	- collection of words; still the name of the collections folder

## File Names

- ホーム  (ほーむ) - Hōmu
	- This is a simple and straightforward term that's commonly used in Japanese for "home" in digital contexts.
	- the old home note; since 2026-11 the home note is `Manabi.md`
- メモ用紙  (めもようし) - Memo yōshi
	- This term combines メモ (memo) with 用紙 (yōshi), which means "paper for use". It accurately describes the purpose of "scrap paper" for jotting down quick notes or ideas
- ようこそ - Yōkoso
	- This is the standard Japanese word for "welcome". It's written in hiragana as it's a native Japanese word, and it's commonly used to greet people or introduce them to new places or concepts.
	- the welcome note was removed in 2026-11

## Folder Names

- 受信箱 (じゅしんばこ) - Jushinbako
	- This term literally translates to "inbox" or "receiving box" in Japanese, which perfectly fits the purpose of a folder for collecting new notes.
- バナー ( ばなー) - Banaa
	- The Japanese Katakana adoption of "banner"
- メディア (めでぃあ) - Medeia
	- The Japanese Katakana adoption of "Media"
