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

A copyable **setup prompt** (button in the settings tab / help): it asks the user to connect a
filesystem tool to the vault (e.g. the official filesystem MCP server), checks that the skill folders
exist, reads the `SKILL.md` files and saves a short rule set to the assistant's memory ("for Manabi
requests, follow the skill; write only proposal files into the inbox"). The prompt is a static text
file in the plugin; copying it is the only plugin action.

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

## Next step

`/xdd` with this idea as input once spec 001 is released: PRD for "AI proposals + import" with
skill 1 only; skills 2 and 3 as follow-ups after the import path is proven.
