# Domain Memory

## Note schema (2026-11-07, ADR-11)
- Source of truth: `docs/XDD/specs/001-manabi-core/solution.md` → "Data Storage Changes". Do not restate it here.
- Notes are identified by **kind tags under the configurable tag root** (default `manabi`), never by folder.
- The old vault schema (`nihongo/`, `gakushuu/`, `goishuu/`, `Nihongo*` properties) is **not** read by the plugin; the one-off migration script in manabi-privat maps it.

## Phase 2 domain decisions (2026-11-08)
- Details: spec README Decisions Log (2026-11-08 rows) and the SDD. Pointers only:
- Romaji: input NFKC-folded (matching keys stay NFC only); `{ok:false}` → romaji left empty, no error; kana assist = wanakana IME mode, ん before a vowel needs `nn`.
- 々/〻 are not kanji. Book-code family: Latin letters + digits only, fallback `Bk`; collection fallback `collection`.
- Last chapter = newest study note **with** a chapter tag (AC-14.1 refinement).
- Sentence reading line: fixed icon あ; `Settings.icons` has no reading entry.
- Template status: no manifest entry → modified, unless file hash = bundled hash (adopt as default).
- Keyboard: plain Enter → next field; only Cmd/Ctrl+Enter or the Create button submits.

## Templates (2026-11-11, T4.4)
- Placeholder catalogue (`src/services/TemplateCatalogue.ts`) is static and settings-independent, so the generated help header and the bundled hash never change with settings. A new kind placeholder must be added there (test enforces it).
- `render` injects only kind-derived keys (kind tags, `out.tag`, `out.property`, contributed aliases); context tags, `computed`, banners and the card tag come from the caller via `opts.systemKeys`. `{{card_line}}` and `{{created}}` are caller-supplied values.
- YAML guard (`core/yaml.ts` `guardedYaml`) quotes YAML-1.1 words/numbers (`no`, `off`, `1_000`, `1:20`) but leaves ISO dates plain, as Obsidian writes date properties.

## Note creation (2026-11-11, T4.5)
- NoteCreator never derives primary values (no romaji, no Translate); kanji companion meanings come from the request (form prefetch, T5.1). Companions get only the kind's sync derivations for empty fields (description, card toggle).
- `flashcards.followSr` defaults to true; `cardFormat(settings, shim)` returns SR's format only while followSr is on and SR is readable.
- Card tag: kinds are built with `flashcards.tag = cardFormat().tag`, because system-key lists merge and could not remove a hard-coded tag.
- "Create anyway" numbers the primary only and only on a real path collision (NFC + case-insensitive); a companion collision aborts in preflight.
- Frontmatter patches never roll back notes: vanished or `handsoff` target → skipped; failure → warning. Rollback only for folder/file write errors.
- Any failure before the first write that is not a preflight Abort (unreadable template, throwing kind callback) → stage `template`, code `template-yaml`; an unknown kind id throws (caller bug).
- Shared write helpers: `kinds/systemKeys.ts` (`typedValue`, `definedValues`, `isAutoKey`, `contextSystemKeys`, `cardLine`); `core/text.ts` (`errorText`, `isoDate`, `WHOLE_NUMBER`); `core/plan.ts` (`joinPath`, `splitPath`); `core/schema.ts` (`isHandsoffTag`).

## Initialisation (2026-11-11, T4.7)
- Pure preview `planInit` in `core/init.ts`; `services/Initializer.ts` probes the vault (FolderRoles NFC lookup) and applies. Ancestor folders are their own items; home note `Manabi.md` in the home folder.
- Conflicts: a file where a folder is needed, a folder where a file is needed, a file or folder name differing only in case (NFC + lowercase); a conflicting folder passes its reason to everything below it.
- Apply re-checks each item live with a fresh `InitPlanner` (same rules and wording as the preview), never overwrites, no rollback (re-run completes); templates via `TemplateStore.restore` (manifest W = hash of what was written); home note via `render("home", …, { notify: false })`. Files go into the folder's on-disk (maybe NFD) spelling: never pass that joined path through `normalizePath` (it folds to NFC).
- `initState`: `dismissed` saved before the first-run modal/notice shows; `done` whenever apply finishes with no failure (also 0 creates, all kept, conflicts only); a failure leaves it unchanged. `nothingToDo` = plan had 0 creates (conflicts still reported).

## Note editing (2026-11-11, T4.6)
- `NoteEditor.open` → `OpenedNote` (EditSession + `kind`, `values` by field id); handsoff → `{readOnly, values}`; throws for no cache / non-Manabi / unregistered kind. `save` takes the `OpenedNote` (needs `kind`).
- Baseline = managed properties (edit-mode fields with `out.property`) + kind-derived `tags`; contributed `aliases` stored too but merged, never conflict-checked. Vocab `type` is read back from its kind tag (option-specific tags, shared ones ignored).
- Save order: collision check (NFC + case, same folder) → cache precheck (handsoff incl. inline; properties-only save: conflict or no change → no write) → `processFrontMatter` (handsoff, conflict, write) → `renameFile` on a title change → card line via `vault.process` (current SR + default separators to find, current format to write). Card miss after saved properties → `card-not-found`/`card-ambiguous` "Properties saved; flashcard line not updated."
- `insertSentence` replaces the selection; lines always land on their own lines.

## Forms (2026-11-11, T5.1)
- `src/ui/forms/`: `FormView` (view + `openForm`), `session.ts` (one open form), `render.ts`, `input-guard.ts`, `duplicates.ts`, `prefetch.ts`, `banners.ts` (`rollbackBanner` is the swap point for T5.2's RollbackReport).
- View-only flags (`locked`, `touched`, `needsDupAck`, `plannedPath`) and the dynamic kanji toggles live in the session, never in the store; toggles go into the draft values.
- Create stays disabled while a duplicate is unacknowledged; "Create anyway" acks + `allowDuplicate`; a kanji `char` duplicate offers Open existing only. Card miss on save = success: close + Notice.
- Kanji meanings prefetched only for ticked toggles, once per char per form. `translationDerivation` rejects (`TranslationUnavailable`) on missing/failed Translate → store `failed` flag → "Translation unavailable, enter manually."
- Verb class is a `combobox allowNew:false` (dropdown); combobox FieldDef has optional `display` and `newLabel`.
- Method names must not be `request`/`fetch` etc.: the network lint rule matches member names (`prefetch.request` failed; renamed `track`).

## Flashcard format (2026-11-11)
- Default separators stay `:::` / `:=:`: `::` collides with Dataview inline fields. Spaced Repetition is the only review plugin in the MVP; format profiles + rewrite command are post-MVP (requirements "Could Have").

## Review tags (2026-11-21, spec 002, #16)
- One rule `reviewTags` (src/core/review.ts): kind tag mirrored under the review root + `<root>/chapter/<code>` per chapter. Used by create (NoteCreator via `reviewSystemKeys`, src/kinds/systemKeys.ts), edit (NoteEditor `alignReviewTags`), the toggle (ReviewTagToggle) and the demo build. Never a second derivation.
- Root via `reviewRoot` (src/adapters/SrSettings.ts): Manabi's `reviews.tag`, or SR's first `tagsToReview` entry while `flashcards.followSr` and SR is enabled; no root → no tags. The review root must not be or lie under the tag root (an SR tag that does → Manabi's, `sr-collides`). Manabi never writes SR settings.

## Demo vault build (2026-11-27, spec 003)
- `npm run demo:build` copies notes whose `tags` property holds `manabi/demo` (scripts/demo-vault/copy.ts); no old-format conversion. Removes `banner*`, `sr-*`, the demo tag and stale book/chapter/collection tags, then a strict check from Manabi's own definitions (`AUTO_KEYS`, placeholders, `demoSettings()`); any finding refuses the whole build, nothing written. Shipped plugins: `PLUGINS` + `VENDORED_PLUGINS` in config.ts; `NEVER_SHIP` blocks the rest.
