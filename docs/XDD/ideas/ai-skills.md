# Idea: AI skills for Manabi

**Status:** idea, not specified · **Date:** 2026-11-11 · **Target:** a later spec (002 or after), not spec 001

## Summary

Manabi ships a small set of AI skills (instruction files for coding agents such as Claude Code, Codex,
Gemini CLI) inside the plugin and installs them into the vault on request. The AI runs in the tool
the user already has. **Manabi itself never calls an AI or a network API** — the privacy statement
("Manabi makes no network requests") stays true.

The AI does not write Manabi notes directly. It writes an **import proposal** (a JSON file in the
inbox). A Manabi command reads the proposal, shows it for review, and creates the notes through the
same code path as the existing forms (templates, romaji, flashcard line, kanji notes, tags). The
note format therefore exists once, in the plugin, and the skills only need to know the proposal
format.

## Why

- Capturing vocabulary from a textbook chapter is the most frequent flow and the most typing.
  An AI can read a chapter (pasted text, photo, PDF page) and propose all words at once.
- Users already pay for an AI tool; no extra subscription, no API key in Manabi, no per-token cost.
- The constraint "no own network calls, no built-in translation service" is kept: the AI is outside
  the plugin, the user starts it, the user decides what it may read.

## The pattern

```
user ──asks──▶ AI tool (Claude Code / Desktop / Codex …)
                 │ reads: the skill, chapter/book notes, source material the user gives it
                 ▼
          <Inbox>/manabi-import-<yyyy-mm-dd-hhmm>.json      ← proposal, nothing else
                 │
user ──runs──▶ "Manabi: Import proposals"
                 │ validates, shows review modal (tick/untick, edit fields)
                 ▼
          NoteCreator / NoteEditor (same path as the vocab form)
                 → vocab + kanji notes, flashcard line, tags, aliases
```

### Rules

1. **The AI never writes or edits Manabi notes.** It writes only proposal files into the inbox
   folder. Exception: none in v1. (Keeps `handsoff`, Spaced Repetition review data, template
   output and romaji under the plugin's control.)
2. **The plugin computes what it can compute.** Romaji comes from `core/romaji.ts`, not from the
   AI; the flashcard line from `core/flashcard.ts`; aliases from `core/aliases.ts`. The proposal
   carries only what the plugin cannot derive: the word, its reading, meanings, word type,
   verb/adjective class, description, example sentence, forms.
3. **Review before create.** The import modal lists every entry with its action: create,
   skip (note exists), update (only for empty fields on an existing note), invalid (with reason).
   Nothing is written before the user confirms. Duplicate detection: title, `reading`, `aliases`.
4. **Proposals are disposable.** After a successful import the file is moved to the trash (or
   marked imported) — setting. A failed or partial import leaves it in place.
5. **Context comes from the vault, not the AI.** If the proposal names a chapter, the plugin
   resolves it to the chapter note and applies the same inherited tags (`R/book/<code>`,
   `R/chapter/<code>`) and banner properties as "Add vocab" from the chapter note does.

## Proposal format (draft)

One JSON file per AI run. Versioned so the skill and the plugin can drift safely.

```json
{
  "manabi_proposal": 1,
  "created": "2026-11-11T14:30:00",
  "source": "Genki I, chapter 3 (photo of p. 86)",
  "context": { "chapter": "[[Genki 1 - Kapitel 3]]" },
  "entries": [
    {
      "kind": "vocab",
      "word": "見る",
      "reading": "みる",
      "type": "verb",
      "verb_class": "ichidan",
      "meaning_en": "to see; to look at; to watch",
      "meaning_native": "sehen; anschauen",
      "description": "Transitive. Takes を.",
      "example": { "jp": "テレビを見ます。", "native": "Ich sehe fern." },
      "forms": { "masu": "見ます", "te": "見て", "ta": "見た", "nai": "見ない" },
      "kanji": ["見"]
    },
    {
      "kind": "vocab",
      "word": "あさごはん",
      "reading": "あさごはん",
      "kanji_form": ["朝ご飯"],
      "type": "noun",
      "meaning_en": "breakfast",
      "meaning_native": "Frühstück"
    }
  ]
}
```

Field names follow the note schema in spec 001 (SDD, "Data Storage Changes") so mapping is 1:1:
`reading`, `kanji_form`, `meaning_en`, `meaning_native`, `description`, `verb_class`
(`godan|ichidan|irregular`), `adjective_class` (`i|na`), `forms_*` (proposal uses the suffix only).
Not in the proposal, computed by the plugin: `romaji`, `aliases`, `created`, all tags, the
flashcard line. `kind` is `vocab` in v1; `grammar` and `example` (sentence for an existing note)
are candidates for later. `kanji` lists characters for which kanji notes should be offered
(ticked by default only if no note exists).

The plugin ships a JSON Schema for this format; the skill references it, the import validates
against it.

## Installing the skills

Same mechanics as "Initialize vault" and the template update check, reused:

- Skills are markdown files bundled into the plugin build (like the default templates).
- Command **"Manabi: Install AI skills"** with a target picker:
  Claude Code → `.claude/skills/manabi-<name>/SKILL.md`;
  Codex / Antigravity → `.agents/skills/…`; Gemini CLI → `.gemini/skills/…`.
  The vault root is the agent's working directory (`cd <vault> && claude`).
- Preview before writing: per file *create / unchanged / update available*.
- **Never overwrite.** A newer bundled skill is written as `SKILL.new.md` next to the existing one,
  with a notice — exactly like templates (`manabi-skill-version` in the frontmatter).
- Each skill folder is self-contained: `SKILL.md`, `references/` (proposal format, schema,
  note-schema excerpt, vault layout), no references into other skill folders.
- At install time, write the configured folder names (inbox, vocabulary, books) into the skill's
  `references/vault-layout.md`, so the AI does not have to guess localised folder names like
  `受信箱 - じゅしんばこ (Inbox)`.

### Claude Desktop (no terminal)

A copyable **setup prompt** (button in the settings tab / help): it checks which vault tool the
assistant has — the MiYo Kado tools (`kado-read`, `kado-search`, `kado-write`) or a filesystem tool —
and asks the user to connect one if neither is there (MiYo Kado or the official filesystem MCP
server, see below). It then checks that the skill folders exist (with Kado in the visible AI skills
folder, otherwise in `.claude/skills/`), reads the `SKILL.md` files and saves a short rule set to
the assistant's memory ("for Manabi requests, follow the skill; write only proposal files into the
inbox"). The prompt is a static text file in the plugin; copying it is the only plugin action.

### Alternative vault access: MiYo Kado

Added 2026-11-12. The Claude Desktop path above was written for the filesystem MCP server.
[MiYo Kado](https://github.com/MMoMM-org/miyo-kado) (Obsidian plugin `miyo-kado`, an MCP server on
`127.0.0.1:23026` with per-key, per-folder permissions) can take its place. It is offered **next to**
the filesystem server, not instead of it: the user picks one. Checked against Kado 1.4.1.

#### Comparison

| | Filesystem MCP server | MiYo Kado |
|---|---|---|
| **What the AI can reach** | Everything below the configured folder, read and write — including `.obsidian/`, the Spaced Repetition data and every other note | Only the folders the key lists, with read / create / update / delete set separately per folder and per data type |
| **Rule 1 "the AI never writes Manabi notes"** | A request in the skill and the memory rules; nothing stops a write | Enforced: vocab, kanji and book folders read-only, inbox create-only |
| **Audit** | None | Audit log of every access (paths, operation, decision — no content) |
| **How writes reach Obsidian** | From outside; Obsidian sees them through its file watcher | Through the Obsidian vault API; the new proposal is in the vault index at once |
| **Duplicate check (titles, `reading`, `aliases`)** | The AI opens and parses every vocab note | `kado-read` with `operation: "frontmatter"` returns parsed JSON; `kado-search` lists a folder |
| **Skill location** | `.claude/skills/` works | **`.claude/` is invisible to Kado** — needs a visible skills folder (see below) |
| **Proposal files (`.json`)** | Written as plain text | **Only via `operation: "file"` with the whole content base64-encoded by the AI** — error-prone for a long vocabulary list; needs a Markdown wrapper (see below) |
| **Obsidian must be running** | No | **Yes** — Kado is an Obsidian plugin; with Obsidian closed the tools fail |
| **Extra install** | None besides Node | **The Kado plugin**, plus global scope, an API key and its paths |
| **Secret in the Desktop config** | None | **The Kado API key, in plain text** in `claude_desktop_config.json` |
| **Source material outside the vault (photo, PDF)** | Readable if its folder is allowed | **Not reachable** — attach it to the chat instead, or put it into the vault first |
| **When a permission is missing** | Clear OS error | **`FORBIDDEN` with one fixed message**, by design; the reason shows only in Kado's Permission Test tab |
| **Node.js needed for Claude Desktop** | Yes (`npx @modelcontextprotocol/server-filesystem`) | Yes (`npx mcp-remote`) |
| **Coupling** | None | Depends on a second plugin and its version; Kado changes can affect the setup |

In short: Kado turns rule 1 into an enforced permission and keeps the AI away from the review data
and everything else in the vault. It costs more setup, a running Obsidian, a key on disk, and two
plugin-side changes.

#### Plugin changes the Kado path needs

1. **Installer target "Claude Desktop via Kado".** Obsidian does not index dot-folders and Kado
   additionally treats every dot-prefixed path segment as missing, so `.claude/skills/` cannot be
   read through Kado. This target writes the same skill folders into a visible folder (setting;
   default to decide in the spec, e.g. `Manabi/AI skills/manabi-<name>/`). Same rules as the other
   targets (preview, never overwrite, `manabi-skill-version`).
   *Downside:* the `SKILL.md` and `references/` files show up in search, graph and quick switcher —
   and must never be picked up as vocab notes or flashcards. Mitigation to verify: adding the folder
   to Obsidian's *Excluded files* should hide it from those views while it stays in the vault index
   Kado reads; the Spaced Repetition plugin's own folder exclusions need checking separately.
   *Downside:* a user who runs both Claude Code and Claude Desktop gets two copies; the installer
   must update both and report drift between them.
2. **Proposal files as Markdown.** For Kado, a proposal is written as
   `manabi-import-<yyyy-mm-dd-hhmm>.proposal.md`: a short heading plus the proposal JSON in one
   ` ```json ` fenced block. "Manabi: Import proposals" accepts `.json` and `.proposal.md` (exactly
   one JSON block, same JSON Schema). Skills write `.proposal.md` whenever the access tool is Kado.
   The `.proposal.md` file must not carry tags or frontmatter that would make it look like a vocab
   note.
3. **Settings section "Kado setup".** Generated from the current settings: the folder / permission
   table below with the real (possibly localised) folder names, and the Claude Desktop snippet with
   a key placeholder, each with a copy button. Manabi never reads or writes Kado's settings — the
   user creates the key in Kado.
4. **Docs page** "Using MiYo Kado instead of the filesystem MCP server" with the steps below.

#### Setting up Kado for Manabi

1. Install and enable MiYo Kado (community plugin `miyo-kado`), keep the default server address
   `127.0.0.1:23026`.
2. **Global Security** (access mode *Whitelist*, Kado's default): add the folders Manabi works
   with — vocabulary, kanji, books / chapters, grammar (if used), the AI skills folder, the inbox.
   Nothing else; in particular not the folder holding Spaced Repetition data.
3. **Create an API key**, e.g. "Claude Desktop – Manabi", and give it these paths:

   | Path | Note | Frontmatter | File (binary) |
   |---|---|---|---|
   | Vocabulary, kanji, grammar | R | R | – |
   | Books / chapters | R | R | – |
   | AI skills folder | R | R | – |
   | Inbox (or a dedicated proposals folder) | **C** | – | – |

   No update, no delete anywhere; binary files off. Leave search on (duplicate check by title);
   `kado-open-notes` is not needed. Check the key in Kado's **Permission Test** tab: a read in the
   vocabulary folder must be allowed, a write there denied, a create in the inbox allowed.
4. Create-only on the inbox means the AI cannot fix a proposal it already wrote — it writes a new
   file. That matches "one file per AI run"; the import marks the older one as superseded.

#### Connecting Claude Desktop to Kado

Config file: macOS `~/Library/Application Support/Claude/claude_desktop_config.json`, Windows
`%APPDATA%\Claude\claude_desktop_config.json`.

```json
{
  "mcpServers": {
    "kado-manabi": {
      "command": "npx",
      "args": ["-y", "mcp-remote", "http://127.0.0.1:23026/mcp",
               "--header", "Authorization:Bearer kado_YOUR_KEY"]
    }
  }
}
```

Restart Claude Desktop, start Obsidian, then paste the setup prompt. `mcp-remote` bridges Claude
Desktop's stdio servers to Kado's HTTP endpoint — the same shape as the filesystem server entry
(`command` + `args`), so the user effort is comparable. Not the "Add custom connector" dialog: it
has no field for a Bearer header. Kado's own `docs/client-setup.md` currently leads with a
`"type": "sse"` + `url` entry for Claude Desktop; that form is unverified and has been handed to
Kado for checking — document `mcp-remote` until it is confirmed.

## Skill ideas

### 1. `manabi-chapter-vocab` — vocabulary from a chapter (first skill)

- **Trigger:** "extract the vocabulary from this chapter", "make vocab notes for chapter 3",
  user pastes text / a photo / a PDF page of a textbook chapter.
- **Inputs the AI reads:** the source material; the chapter note (to name it in `context`);
  existing vocab notes (titles, `reading`, `aliases`) to leave out words the user already has —
  or mark them, the import skips them anyway.
- **Output:** one proposal file with all words, readings, meanings in English and the user's native
  language, word type, verb/adjective class, optional description and one example sentence from
  the source.
- **Quality rules in the skill:** take the reading from furigana/vocabulary lists in the source
  when present; do not invent readings for rare kanji — leave `reading` empty and the import marks
  the entry invalid; one entry per dictionary form (no conjugated duplicates); meanings short,
  separated by `; `; match the user's native language from settings in `references/`.

### 2. `manabi-verb-forms` — fill conjugated forms

- **Trigger:** "fill in the verb forms", "complete the forms of my verbs in chapter 3".
- **Relation to spec 001:** overlaps with the Could-Have "Suggest conjugated forms". If that
  ships as deterministic plugin logic (from dictionary form + `verb_class`), this skill is only
  needed for irregular cases and adjectives — decide in the spec, avoid two sources of truth.
- **Inputs:** vocab notes of type verb/adjective with empty `forms_*` fields (the AI may read notes).
- **Output:** a proposal with `kind: "vocab"` entries that carry only `word` + `forms`;
  the import fills **empty** fields only and marks them as automatic, never overwrites user values.
- **Quality rules:** require `verb_class`; skip entries where it is unknown and list them in the
  proposal's `source` note for the user.

### 3. `manabi-examples-grammar` — example sentences and grammar explanations

- **Trigger:** "add example sentences to my words from chapter 3", "explain the grammar point
  〜てもいい and make a grammar note".
- **Output:** proposal entries of a new kind:
  - `example` — `{ "kind": "example", "target": "見る", "jp": "…", "native": "…", "level": "N5" }`,
    added to the existing note through the same code as "sentence from selection";
  - `grammar` — `pattern`, `jlpt`, `description`, two or three examples; created via the grammar
    template.
- **Quality rules:** sentences use only grammar up to the note's or chapter's level; vocabulary
  preferably from the user's existing vocab notes (the AI reads titles), so examples reinforce
  what is already learned; one example per entry unless asked otherwise.

## Related idea without AI: context hint on flashcards

Each vocab note already knows its book, chapter and example sentence. The flashcard back (or a
hint line) could show "first met in: Genki I, ch. 3 — テレビを見ます。". Recalling *where* a word
was learned is a strong retrieval cue. Needs a check of what the Spaced Repetition plugin renders
and how it treats extra lines — must not create junk cards.

## Out of scope

- Manabi calling an AI or translation API itself (would need a decision record; spec 001 Won't-Have).
- An own review/scheduling system — the Spaced Repetition plugin stays the review tool.
- Generated interactive lessons, quizzes or games (separate product, not Manabi's core).
- The AI editing notes directly, including "just this once" fixes.
- Bundling an AI client, API keys, or model choice in Manabi settings.

## Open questions

- Inbox folder or a dedicated `Manabi/proposals/` folder? The inbox is visible and already a
  "to process" place; a dedicated folder keeps the inbox clean.
- Should the import also accept a proposal pasted into a modal (no file), for Claude Desktop users
  without file access?
- Photo/PDF sources: the AI reads them, but the source file stays where the user put it —
  should the proposal record its path so the vocab note can link to it?
- Skill install on mobile: `.claude/` folders sync to mobile vaults via Obsidian Sync; harmless,
  but hide the command on mobile (`Platform.isMobile`)?
- Which skill targets to support in v1 — Claude Code only, or all three from the start
  (same files, different folders, so the cost is low)?
- Licence of the skill texts (same as the plugin).
- Kado target in v1, or after the filesystem path is proven? Default name of the visible AI skills
  folder, and does *Excluded files* really hide it without hiding it from Kado?
- Proposal wrapper: is `.proposal.md` the only format (one code path for both access tools), or
  keep `.json` for the filesystem path?

## Next step

`/xdd` with this idea as input once spec 001 is released: PRD for "AI proposals + import" with
skill 1 only; skills 2 and 3 as follow-ups after the import path is proven.
