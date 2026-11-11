# Specification: 001-manabi-core

## Status

| Field | Value |
|-------|-------|
| **Created** | 2026-11-06 |
| **Current Phase** | Ready |
| **Decomposition tier** | Incremental |
| **Model tier** | hard |
| **Last Updated** | 2026-11-11 |

## Documents

| Document | Status | Notes |
|----------|--------|-------|
| requirements.md | completed | 22 features (18 Must, 4 Should), 113 acceptance criteria (count corrected 2026-11-07); approved 2026-11-06 |
| solution.md | completed | 15 ADRs confirmed; 113 EARS criteria, 1:1 with PRD |
| mockups/ | in_progress | Clickable prototype v3 (15 screens, 68 states); approved 2026-11-07 |
| plan/ | completed | Incremental tier: 7 phases, 51 tasks, all 113 ACs traced |

**Status values**: `pending` | `in_progress` | `completed` | `skipped`

**Decomposition tier**: `Direct` (no plan) | `Incremental` (phase plan). Set by the classifier at the decomposition step and confirmed by the user; leave the placeholder until then. Read back by `spec.py --read`, which treats anything it does not recognise as absent.

**Model tier**: `routine` | `hard` | `frontier`. The classifier recommends it at the decomposition step and the user confirms it; leave the placeholder until then. `spec.py --read` treats anything it does not recognise as absent.

## Decisions Log

| Date | Decision | Rationale |
|------|----------|-----------|
| 2026-11-06 | Plugin owns the core: no Templater, Dataview, Meta Bind, CustomJS or QuickAdd | Source vault breaks on Templater internals and install order; one plugin is easier to use |
| 2026-11-06 | No migration of old vaults inside the plugin | New users start fresh; the author's vault gets a one-off script in manabi-privat |
| 2026-11-06 | Bundled default templates, initialised into the vault, user-editable, never overwritten; version check offers updates | Users who install only the plugin still get a working setup and keep their customisations |
| 2026-11-06 | v1 covers all existing note types plus kanji | Kanji creation was referenced (`t_kanji`) but never implemented in the source vault |
| 2026-11-06 | Romaji via wanakana (MIT) | Handles っ, long vowels, ん+vowel and katakana correctly; the custom converter has known bugs |
| 2026-11-06 | Translation via the optional `translate` plugin API, prompt otherwise | Manabi makes no network calls of its own |
| 2026-11-06 | Default folder names Japanese as in the source vault, renamable per role | Immersion is part of the vault's concept |
| 2026-11-06 | Dev vault `test/Manabi` stays empty; demo vault is separate (`demo-vault/`) | The empty vault exercises the plugin-only install path |
| 2026-11-06 | Research mode: Agent Team (inventory, platform, integrations, ux) | User choice; findings in research.md |
| 2026-11-06 | Keep the existing tag/property schema (nihongo/, gakushuu/, goishuu/, manabi/; Nihongo*/Translation*/Book*), fix typos only (`manabi/excercise`, `NihongoVol`→`NihongoVolitional`) | Familiar to the author; keeps the one-off vault migration small |
| 2026-11-06 | Romaji: doubled vowels by default (toukyou, koohii), Hepburn macrons as a setting; particles は/へ/を → wa/e/o | Matches existing data; wanakana does not handle particles |
| 2026-11-06 | v1 also includes: edit vocab incl. 6 verb + 9 adjective forms, add example sentence, home dashboard, in-note views | All exist (partly broken) in the source vault |
| 2026-11-06 | Unmodified templates (content hash) may be updated in place; modified ones never overwritten (`.new.md` / diff / skip) | User choice; refines "never overwrite" |
| 2026-11-06 | Translation: v1 optional Translate adapter + manual entry (zero network calls); v1.x optional user-imported JMdict offline lookup; direct DeepL only later with an ADR | No other plugin exposes a translation API; Translate unmaintained since 2024-07 |
| 2026-11-06 | Defaults accepted without objection: minAppVersion 1.13 (declarative settings only); verb type optional ("Unknown"); duplicate check type-wide incl. aliases; drop VaultVersion, obsidianUIMode and per-note config copies; ship callout CSS; SR separators read from SR settings; never rewrite notes tagged `handsoff`; write `linker-include` and conjugations into aliases | Research recommendations (research.md §2–§4) |
| 2026-11-06 | UI follows the Story Forge pattern: overview in a side panel, creation/edit forms in a main-area tab | Large forms must not block the vault; details in the SDD |
| 2026-11-06 | Own automatic linking (titles + aliases, longest match, render-only) in v1, replacing Virtual Linker; keep writing `linker-include` | Virtual Linker is not in the community list; linking conjugated forms is core UX |
| 2026-11-06 | Disabling romaji stops new generation only; existing romaji is kept and shown; re-enabling does not backfill | User choice; matches current vault behaviour |
| 2026-11-06 | No romaji backfill command for now | User choice; not needed yet |
| 2026-11-06 | PRD written in one pass instead of per-section review cycles | Research and user decisions already covered every section; user reviews the full draft |
| 2026-11-06 | PRD approved; transition to SDD | User review complete |
| 2026-11-06 | SDD research mode: Agent Team | User choice; complex Obsidian API surface (views, linker, templates, romaji) |
| 2026-11-07 | Code structure: schema-driven NoteKind definitions over a pure-TS core, plugin-owned VaultIndex, generic services | One generic form/creator avoids 9 hand-written flows, where the source vault's bugs came from |
| 2026-11-07 | UI rendering: vanilla Obsidian DOM + small typed form store (no Svelte/Preact) | Zero runtime dependency, native look and mobile CSS, existing mock covers Setting components |
| 2026-11-07 | Linker matching: character trie, longest-match scan over visible text | Simple, fast for viewport-only scanning, easy to test longest-match cases |
| 2026-11-07 | Templates: own minimal {{placeholder}} engine with {{#if}} sections, no expressions | Safe (no eval); unknown placeholders detectable exactly as the PRD requires |
| 2026-11-07 | **Supersedes 2026-11-06 schema decision:** all Manabi tags under a configurable tag root (default `manabi`), language-neutral snake_case properties (`reading`, `kanji_form`, `romaji`, `meaning_en`, `verb_class`, `forms_*`, `book_code` …); other plugins' tags unchanged; PRD AC-3.7 and AC-17.1 updated | User choice: one namespace, room for other languages, schema can grow while learning; old vault mapped by the one-off migration script |
| 2026-11-07 | Vocab file name = title as typed; `reading` = kana; `kanji_form` can be added later and becomes an alias | Learners start with kana and learn kanji later |
| 2026-11-07 | Matching keys NFC + Latin lowercase (no NFKC); template hash canonical = NFC, LF, no BOM, exactly one trailing newline stripped; minAppVersion 1.13.1; form drafts persist in view state | User choices (ADR-3, ADR-8, ADR-10, ADR-9) |
| 2026-11-07 | Romaji: Revised Hepburn post-processing (n' before vowel/y, zu/ji, trailing っ → ', particles only in sentences, fixed greetings) | User choice (ADR-12) |
| 2026-11-07 | Form rules: clearing an auto field re-enables auto-fill; Esc closes without confirm; duplicate suffix ` 2`; last chapter = chapter tag of most recently modified study note; Cancel disabled while writing; kanji written before vocab, created files trashed on failure | Defaults accepted by user |
| 2026-11-07 | ADR-4, 5, 6, 7, 13, 14 confirmed (linker widgets, structured YAML, create plan + rollback, edit guard, plugin shim + zero network, test strategy) | Research synthesis; user confirmation |
| 2026-11-07 | PRD acceptance-criteria count corrected from 103 to 113 | Counted per feature during SDD research |
| 2026-11-07 | Decomposition tier: Incremental | Classifier recommended Incremental (18 Must features, 113 ACs, >10 new components; no parallel markers). Accepted. |
| 2026-11-07 | Spec validation (agent team: completeness, consistency, alignment, coverage): 7 FAIL, 33 WARN, all fixed in the documents | Shared types moved to core/types.ts; supporting types and property rules defined; romaji ん rule fixed; tooling (coverage-v8, Stryker, test:perf) added to the plan |
| 2026-11-07 | Romaji-to-kana typing help on reading fields in v1, optional, off by default; icons text/emoji only in v1 | User choice (PRD flow step 5) |
| 2026-11-07 | Additions beyond the PRD text, accepted: `open-home` command, linker off above 500 KB per note, form drafts survive restart | Small, justified by performance and mobile reliability |
| 2026-11-07 | ADR-15: clickable HTML mockups for every UI surface and state (`mockups/index.html`, published as a private artifact) are the visual contract; Phase 5 waits for user approval; live screenshots are compared in Phase 7 | User request: without mockups it is hard to judge the result |
| 2026-11-07 | Mockups v1 published for review | https://claude.ai/artifact/1PR32eiQgekezQ15bdM7D2 |
| 2026-11-07 | Mockup review round 1 → v2: form labels English + Japanese form name/pattern (verbs and adjectives); kanji form explains on'yomi/kun'yomi and takes example word + meaning per reading (readings table in the note); own-note tag picker with "create new"; optional reading line for example sentences; guide link on the home welcome; side panel shows book › chapter › note and neighbours; all folder roles in settings with folder suggester; Translate link to its plugin page; Manabi linking can be turned on despite Virtual Linker (warning); template-update dialog lists all pending templates with scrollable diff; init preview has Back; pill alignment fixed. PRD AC-1.4, 4.2, 10.6, 11.2, 12.2, 14.2, 14.4, 16.3, 17.3 updated | User review |
| 2026-11-07 | Mockup review round 2 → v3: side panel without counts, actions for the active note first, recent list collapsed by default (AC-14.4 updated). **Mockups approved** ("der rest ist gut"); Phase 5 gate open | User review |
| 2026-11-07 | Implementation deviation T1.1: scaffold settings tab moved to a minimal `getSettingDefinitions()` in Phase 1 | `lint --max-warnings 0` failed on `display()`; obsidianmd rules may not be suppressed (inline disable forbidden by the plugin config, config override blocked by the repo hook); T5.6 extends the tab |
| 2026-11-07 | Phase 1 checks: runtime/static network guards stricter than ADR-13 (also EventSource, sendBeacon, electron) accepted; manual ACs count only via recorded manual rows (T7.6); mutation testing needs Node 22+ | Drift and alignment check findings |
| 2026-11-07 | Model tier: hard | Classifier recommended hard (high_risks=3, adr_count=14; novel_pattern undeterminable → false). Accepted. |
| 2026-11-07 | Specification finalized — readiness HIGH | PRD, SDD (14 ADRs) and plan complete; validation findings resolved; next: /implement 001 |
| 2026-11-08 | Phase 2 parallel tasks run in isolated worktrees and are cherry-picked onto `feat/001-manabi-core` | Parallel implementers share no index, lint or test state; each task branched from 87ce0cb because the harness creates worktrees from main |
| 2026-11-08 | T2.2: `TemplateManifest.entries` is `Partial<Record<…>>`; defaults where the SDD is silent: languages.native "", translate on, flashcards {enabled, both, ankikaado, followSr false}, icons 🇯🇵 🎌 🇬🇧, openAfterCreate tab, lastVocabType noun, initState never | A total Record contradicts "only templates Manabi has written have an entry"; defaults follow research.md and the mockups. Open: `templateFolder` duplicates `folders.templates` (settle in T5.6); confirm `followSr` default in T3/T4 |
| 2026-11-08 | T2.3: `RomajiResult` gains reason `unsupported` (iteration mark with nothing to repeat); romaji input is NFKC-folded; kana assist uses wanakana IME mode, so ん before a vowel needs `nn` | AC-7.3 forbids dropping characters; ADR-3's no-NFKC rule covers matching keys only; IME mode is what makes as-typed conversion work. Callers (T4/T5) must handle `unsupported`; the kana-assist help text must mention `nn` |
| 2026-11-08 | T2.5: reading line uses a fixed icon あ (mockup v3); no `parseCardLine` (YAGNI); shared linear `oneLine` in core/text.ts | `Settings.icons` has no reading entry; nothing consumes a parser; the earlier regexes were quadratic |
| 2026-11-08 | T2.6: book/chapter/collection code patterns are injected by the caller as `pattern` rules; diff uses Myers with a 4M-cell trace budget and a coarse fallback | Patterns live in core/codes.ts; one side of the diff is an arbitrary vault file. T4.4 must pass the code rules |
| 2026-11-08 | T2.5 escalated opus → opus@max after two consecutive code-quality FAILs (flaky 50 ms timing asserts) | Model ladder rule (two FAILs at the same rung). Root cause: container CPU quota 2 CPUs per 100 ms period; recorded in docs/ai/memory/troubleshooting.md |
| 2026-11-08 | T2.11: per-glob Stryker gates use config files (`stryker.core.config.mjs` break 85, `stryker.modules.config.mjs` break 90 for romaji, codes, aliases, flashcard, template engine) instead of per-run CLI flags; coverage thresholds stay aggregate per glob (no `perFile`) | Stryker 10 has no `--thresholds.*` CLI flag; the SDD states coverage targets per glob. Phase 2 result: core coverage 99.85 % lines / 97.9 % branches, Stryker core 92.9 %, every 90 % module ≥ 97.3 %. Files without their own target (trie 82, form/store 79, diff 83, hash 88, overview 86) are noted for later hardening |
| 2026-11-08 | Keyboard: plain Enter in a single-line form field never submits; `keyAction` returns `next` (focus moves to the next field); only Cmd/Ctrl+Enter submits; the primary "Create ⌘↵" button stays visible as the explicit submit (approved mockup); field-local Enter actions stay with the view (e.g. the tag picker's "new tag" row). SDD Interaction Design and AC-18.2 updated | User decision |
| 2026-11-08 | `CardReplaceResult` aligned to the core result convention: `{ok:true, value: text} \| {ok:false, reason: "card-not-found" \| "card-ambiguous"}` | User decision; one result shape across core. NoteEditor maps `reason` to ErrorCode |
| 2026-11-08 | Core lint rule: `src/core` must not import `kinds/`, `services/`, `ui/` or `adapters/` (relative); lint-enforced alongside the `obsidian` ban | User decision; enforced in eslint.config.mts |
| 2026-11-08 | Last chapter (overview) = chapter tag of the newest study note that has a chapter tag; accepted refinement of AC-14.1 (SDD AC-14.1 updated) | User decision: a newer untagged note must not blank the home view |
| 2026-11-08 | Accepted refinements: 々/〻 do not count as kanji; book-code family uses Latin letters and digits only (fallback `Bk`), collection-code fallback `collection`; `replaceCardLine` throws on a multi-line `newLine` (caller bug); Phase 4 adds a combined index + trie patch < 5 ms budget test | User decision (Phase 2 drift check) |
| 2026-11-08 | Phase 2 drift check: SDD, plan and memory synced with the Phase 2 code (15 ADRs, ADR-14/15 order, romaji NFKC scope, `kanaAssist`, template status table, injected ports, supporting types); downstream tasks T3.2, T3.6, T4.1, T4.4–T4.6, T5.1, T5.6, T6.2, T6.4 updated | Drift check before Phase 3 |
| 2026-11-08 | `kun_readings` holds plain hiragana: the okurigana dot and affix dashes (た.べる, -まみれ) are stripped from the property and kept in the `{{reading_rows}}` table | User decision: the SDD says hiragana, and search, Dataview and linking need plain readings; the dot stays visible where it teaches |
| 2026-11-08 | Translation suggestions (AC-8.1) are wired in the kinds via the shared `translationDerivation` (vocab from the title, kanji from the character, sentence from the Japanese line); T4.1 only supplies the adapter | User decision: plan gap — the SDD runtime flow requires them, but no task wired them |
| 2026-11-11 | `flashcards.followSr` default changed from `false` to `true` (T4.1) | User decision: AC-9.2 reads as automatic; the author's SR already uses `:::` / `:=:` / `#ankikaado`, so output is unchanged; a fresh SR install's `::` / `:::` / `#flashcards` is followed |
| 2026-11-11 | Card format wiring: `cardFormat()` (T4.1, `src/adapters/SrSettings.ts`) reaches card lines through T4.5 NoteCreator and T4.6 NoteEditor; plan text of T4.5/T4.6 updated | User decision: plan gap — the kinds used hard-coded separators and `settings.flashcards.tag`, no task wired the SR format |
| 2026-11-11 | T4.3: folder settings and the book folder pattern are rejected with `path-invalid` when sanitising would change them (`a:b`, trailing space, `CON`); kind sub-folders stay as core renders them; a failed folder rename removes only the empty parent folders it created | Code-quality review: late failures at `createFolder`; never silently rename a folder the user typed. Templates role reads `templateFolder` until T5.6 settles the duplicate |
| 2026-11-11 | T4.2: VaultIndexService adds `whenReady()` and readonly `lastBuild`; single-use (no rebuild after unload); no `rebuild()` on `tagRoot`/`templateFolder` change (open for T5.6); `propWhitelist` supplied by the caller (T7 wiring); perf test asserts medians (longest slice ≤ 16 ms, build < 1.5 s), the 8 ms slice rule is pinned with a deterministic clock | Container CPU quota makes single-sample timing flaky (troubleshooting.md) |
| 2026-11-11 | T4.4: `render(id, kind \| null, values, root, opts?: {useDefault, systemKeys})` — render injects kind tags, `out.tag`, `out.property` and contributed aliases; context tags, computed values, banners and the card tag come from the caller via `systemKeys`; `card_line` placeholder (vocab, kanji) filled by the caller with `cardFormat()`; extra API `bundledText`, `notifyUpdatesOnce`, `onCheckUpdates`; `CHAPTER_CODE_PATTERN` in core/codes; YAML-1.1 quoting guard `guardedYaml` in core/yaml (ISO dates stay unquoted); help header generated from the static placeholder catalogue; `TemplatePathError` keeps `path-invalid` | SDD render signature has no context; SDD line 702 asks for a quoting guard when stringify does not quote; Obsidian's YAML quoting is unverified. T4.5 must pass `{{created}}` and typed `next_chapter` |
| 2026-11-11 | Kanji companion meanings (AC-4.4) are prefetched by the form while typing (T5.1); NoteCreator uses only the request's values and never calls Translate | User decision: AC-8.3 forbids delaying Create, the adapter waits up to 8 s |
| 2026-11-11 | A failing frontmatter patch after create (e.g. book `next_chapter`) keeps the created notes and returns a warning; vanished or `handsoff` targets are skipped; rollback only for write errors (SDD Complex Logic step 5/6 updated) | User decision: losing a chapter because the book patch failed is worse than a stale `next_chapter` |
| 2026-11-11 | T4.5: pre-write failures that are not template errors (unreadable vault template, throwing kind callback) return stage `template` with code `template-yaml` and the cause in `detail`; only an unknown kind id throws (caller bug); "Create anyway" suffixes only the primary and only on an actual path collision; "Use default once" applies to every template of the plan; `files` = primary first, then companions; pure helpers shared with NoteEditor live in `kinds/systemKeys.ts`, `isoDate`/`errorText`/`WHOLE_NUMBER` in core/text, `joinPath`/`splitPath` in core/plan, `isHandsoffTag` in core/schema | No ErrorCode for an internal failure; a dedicated code may follow if the form must not offer "Open template" for kind bugs |
| 2026-11-11 | `KIND_FACTORIES` (empty, no task registered the kinds) is filled in T4.8 with a test that every schema kind id is registered | User decision; plan gap found in T4.5, Phase 5 builds on the real registry |
| 2026-11-11 | Edit vocab: a changed title renames the file via `fileManager.renameFile` (links updated by Obsidian); name collision (exact, NFD, case-only) → `path-blocked`, nothing written; order frontmatter → rename → card line; card line and contributed aliases follow the new title | User decision (T4.6); AC-11.4 "only properties change" refers to the note content |
| 2026-11-11 | Add example sentence with a selection: the selection is replaced by the formatted lines, and the Japanese line is the selected text verbatim (the selected sentence stays, now formatted); without a selection the lines go on their own lines at the cursor | User decision (T4.6), matches the author's copy-format-paste habit |
| 2026-11-11 | Initializer: `initState` becomes `done` whenever apply finishes without failures (also for an all-existing vault or conflicts only); failures leave it unchanged for a re-run; no rollback | Orchestrator decision (T4.7); the mockup shows "set up" with a remaining conflict |
| 2026-11-11 | T4.6 NoteEditor: managed fields = edit-mode fields with `out.property` (computed keys not managed, revisit before other kinds become editable); a cache pre-check before any write catches inline `#handsoff`, unchanged saves (0 writes) and conflicts, the `processFrontMatter` callback check stays authoritative; a failed rename returns `write-failed` and skips the card update so the card front keeps matching the file name; new shared helpers `hasHandsoffTag` (core/schema), `withCardTag` (adapters/SrSettings), `pathKey` (core/text) | Spec and code-quality reviews (AC-10.9, AC-11.4, recoverability) |
| 2026-11-11 | Performance tests are indicators: budget misses are logged as warnings and never fail a gate, build, CI run or task review; `npm run test:perf:strict` (`PERF_STRICT=1`) fails on misses and is run only on a quiet machine on request; T7.4 updated | User decision: the host is shared (other sessions, Ollama, user work, Stryker) and the container has a CPU quota, so timings swing 5–10× without code changes |
| 2026-11-11 | Follow-up: `test/helpers/makeVault.ts` tags vocab with a bare `manabi/vocab`, which classify rejects, so only ~13k of 20k generated notes get a kind | Found in T4.8 review; fix with a real vocab type tag before T7.4 |
| 2026-11-11 | `NoteEditor.open` contract: the caller checks `index.state === "ready"` first; `open` on an unindexed or non-Manabi note throws (caller bug); edit commands are offered only for indexed vocab notes (T5.3 checkCallback) | Drift check (D-3); SDD NoteEditor comment and T5.3 updated |
| 2026-11-11 | Spec sync after the Phase 4 drift check: SDD (NoteCreator steps, TemplateStore.render, CreateResult, EditSession, first run, Directory Map), AC-4.4/11.4/12.2, T4.1/T4.6/T4.8/T5.1/T5.3/T5.6/T7.1/T7.4 aligned with the 2026-11-11 decisions | Consistency check F1–F15 |
| 2026-11-11 | Phase 4 mutation results: core 92.87 % (break 85), modules 98.47 % (break 90); weakest core files `yaml.ts` 72.95 % (T4.4 quoting guard: 30 survivors), `trie.ts` 82.19 %, `diff.ts` 82.74 % | Recorded for later hardening; no gate failed |

## Context

Turns the Templater/Dataview/Meta Bind-scripted Manabi vault (mirror: `../manabi-privat/vault/`) into a self-contained plugin.
Approved plan: `../MiYo/Kouzou/.claude/plans/sequential-stirring-dahl.md` (host path; not mounted in the container).

---
*This file is managed by the xdd-meta skill.*
