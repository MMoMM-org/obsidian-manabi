---
title: "Manabi core — Japanese study notes plugin v1"
status: approved
version: "1.0"
---

# Solution Design Document

## Validation Checklist

### CRITICAL GATES (Must Pass)

- [x] All required sections are complete
- [x] No [NEEDS CLARIFICATION] markers remain
- [x] Architecture pattern is clearly stated with rationale
- [x] **All architecture decisions confirmed by user**
- [x] Every interface has specification

### QUALITY CHECKS (Should Pass)

- [x] All context sources are listed with relevance ratings
- [x] Project commands are discovered from actual project files
- [x] Constraints → Strategy → Design → Implementation path is logical
- [x] Every component in diagram has directory mapping
- [x] Error handling covers all error types
- [x] Quality requirements are specific and measurable
- [x] Component names consistent across diagrams
- [x] A developer could implement from this design
- [x] Implementation examples use actual schema column names (not pseudocode), verified against migration files
- [x] Complex queries include traced walkthroughs with example data showing how the logic evaluates

---

## Output Schema

### SDD Status Report

| Field | Type | Required | Description |
|-------|------|----------|-------------|
| specId | string | Yes | Spec identifier (NNN-name format) |
| architecture | ArchitectureSummary | Yes | Architecture overview |
| sections | SectionStatus[] | Yes | Status of each SDD section |
| adrs | ADRStatus[] | Yes | Architecture decision statuses |
| validationPassed | number | Yes | Validation items passed |
| validationPending | number | Yes | Validation items pending |
| nextSteps | string[] | Yes | Recommended next actions |

### ArchitectureSummary

| Field | Type | Required | Description |
|-------|------|----------|-------------|
| pattern | string | Yes | Selected architecture pattern |
| keyComponents | string[] | Yes | Main system components |
| externalIntegrations | string[] | No | External services integrated |

### SectionStatus

| Field | Type | Required | Description |
|-------|------|----------|-------------|
| name | string | Yes | Section name |
| status | enum: `COMPLETE`, `NEEDS_DECISION`, `IN_PROGRESS` | Yes | Current state |
| detail | string | No | What decision is needed or what's in progress |

### ADRStatus

| Field | Type | Required | Description |
|-------|------|----------|-------------|
| id | string | Yes | ADR identifier (e.g., ADR-1) |
| name | string | Yes | Decision name |
| status | enum: `CONFIRMED`, `PENDING` | Yes | Confirmation state |

---

## Constraints

- **CON-1 Platform.** Obsidian community plugin, TypeScript strict (`noUncheckedIndexedAccess`), esbuild CJS bundle, target ES2018/`chrome 114`. `minAppVersion` **1.15.0** (declarative settings, group search, page status). Desktop and mobile (`isDesktopOnly: false`): no Node imports, no regex lookbehind (iOS < 16.4), no `requestIdleCallback` dependency.
- **CON-2 Review rules.** Must pass `eslint-plugin-obsidianmd` 0.4.1 and community review: no default hotkeys, sentence case, no innerHTML, no inline styles, no view references on the plugin, no `detachLeavesOfType` in `onunload`, Vault API instead of adapter, `normalizePath`, `this.app`, quiet console (warn/error/debug). Only `main.js`, `manifest.json`, `styles.css` ship.
- **CON-3 Privacy.** Manabi makes **zero** network calls. Translation is delegated to the user's optional Translate plugin. No telemetry. Nothing is written to the vault without a user action.
- **CON-4 Optional integrations.** Translate, Spaced Repetition, Virtual Linker and banner plugins are never required; `app.plugins` is not in the public typings and is accessed only through one feature-detected shim.
- **CON-5 Team.** Single maintainer; TDD (`src/CLAUDE.md`); one feature per change; the source vault `../manabi-privat/vault/` is read-only reference material, its translate plugin folder is never read or copied.
- **CON-6 Data licences.** No share-alike dictionary data is bundled; wanakana (MIT) is the only runtime dependency.

## Implementation Context

### Required Context Sources

#### Documentation Context
```yaml
- doc: docs/XDD/specs/001-manabi-core/requirements.md
  relevance: CRITICAL
  why: "PRD — 22 features, 115 acceptance criteria (AC-N.k = Feature N, bullet k)"

- doc: docs/XDD/specs/001-manabi-core/research.md
  relevance: HIGH
  why: "Source-vault inventory, platform constraints, integration contracts, UX flows"

- doc: docs/XDD/specs/001-manabi-core/README.md
  relevance: HIGH
  why: "Decisions Log — binding product decisions"

- doc: src/CLAUDE.md, test/CLAUDE.md
  relevance: HIGH
  why: "TDD rules, thin main.ts, register* cleanup, mock conventions"

- url: https://docs.obsidian.md/Plugins/Releasing/Plugin+guidelines
  relevance: HIGH
  why: "Community review rules (CON-2)"
```

#### Code Context
```yaml
- file: node_modules/obsidian/obsidian.d.ts (1.14.4)
  relevance: CRITICAL
  why: "API surface; line refs in this SDD point here"

- file: src/main.ts, src/settings/SettingsTab.ts, src/settings/HeaderSection.ts, src/types/index.ts
  relevance: HIGH
  why: "Scaffold to be replaced; HeaderSection becomes a render item"

- file: test/__mocks__/obsidian.ts
  relevance: HIGH
  why: "Mock must grow into a behavioural fake (see Testing strategy)"

- file: esbuild.config.mjs, vitest.config.ts, vitest.live.config.ts, eslint.config.mts, manifest.json, package.json
  relevance: MEDIUM
  why: "Build changes: .md text loader, charset utf8, md-as-text vitest plugin, minAppVersion"
```

#### External APIs
```yaml
- service: Translate plugin (id `translate`, fevol 1.4.9, unmaintained since 2024-07)
  doc: research.md §3
  relevance: MEDIUM
  why: "Optional translation suggestions via plugins.translate.api.translate()"

- service: Spaced Repetition plugin (id `obsidian-spaced-repetition`)
  doc: research.md §3
  relevance: MEDIUM
  why: "Separator and flashcard-tag settings; <!--SR:…--> review data must survive edits"

- service: Virtual Linker (id `virtual-linker`, not in community list)
  doc: research.md §3
  relevance: LOW
  why: "Detection only: own linker starts off when it is enabled"
```

### Implementation Boundaries

- **Must Preserve:** plugin id `manabi`; `HeaderSection` behaviour; the rule that notes tagged `handsoff` are never rewritten; Spaced Repetition review comments; user edits to templates; existing romaji values (never rewritten by a setting change).
- **Can Modify:** everything in `src/` (scaffold), `test/__mocks__/obsidian.ts`, build configs, manifest `minAppVersion`, `versions.json`, `PRIVACY.md`.
- **Must Not Touch:** `../manabi-privat/` (read-only; translate plugin folder never opened); `test/Manabi-Test/.obsidian/plugins/manabi/` (build output); `manabi-demo/` (only via `scripts/build-demo-vault`).

### External Interfaces

#### System Context Diagram

```mermaid
graph TB
    Learner[Textbook learner] --> Manabi
    Customiser[Vault customiser] --> Manabi
    Evaluator[Evaluator] --> Manabi

    Manabi[Manabi plugin] --> Vault[(Vault: markdown notes + templates)]
    Manabi --> Data[(data.json: settings + template manifest)]
    Manabi --> Obsidian[Obsidian API: workspace, metadataCache, editor]
    Manabi -. optional .-> Translate[Translate plugin]
    Manabi -. optional, read settings .-> SR[Spaced Repetition plugin]
    Manabi -. detect only .-> VL[Virtual Linker]
    Translate -. user-configured provider .-> Net((Network))
```

#### Interface Specifications

```yaml
inbound:
  - name: "Commands, ribbon, menus"
    type: Obsidian command palette / ribbon / file-menu / editor-menu
    data_flow: "Open forms, initialise, validate/update templates, open side panel"
  - name: "Code blocks"
    type: Markdown code block processors `manabi-*`
    data_flow: "In-note views rendered from the VaultIndex"
  - name: "Editor rendering"
    type: CM6 ViewPlugin (Live Preview) + MarkdownPostProcessor (Reading view)
    data_flow: "Automatic links (render-only)"

outbound:
  - name: "Translate plugin API"
    type: in-process JS call via plugin shim
    format: "translate(text, from, to) → {status_code, translation?, message?}"
    criticality: LOW (manual entry is the complete fallback)
  - name: "Spaced Repetition settings"
    type: in-process read via plugin shim
    criticality: LOW (fallback `:::` / `:=:` / `ankikaado`)

data:
  - name: "Vault"
    type: Obsidian Vault + FileManager APIs
    data_flow: "Create notes/folders, processFrontMatter edits, vault.process body edits, renameFile"
  - name: "Plugin data"
    type: loadData/saveData (data.json)
    data_flow: "Settings, initState, template manifest, UI memory"
  - name: "Workspace layout"
    type: ItemView getState/setState
    data_flow: "Form drafts survive restart"
```

### Cross-Component Boundaries

- **API Contracts:** the note schema (tags + properties, see Data Storage) is a public contract with the user's vault: changes require a `schemaVersion` bump and a documented migration. Template placeholders are a public contract with user templates: removing one is a breaking change; adding one is not.
- **Team Ownership:** single maintainer.
- **Shared Resources:** the VaultIndex is the single read model shared by forms, views, side panel and linker; only services write to the vault.
- **Breaking Change Policy:** data.json carries `schemaVersion`; `migrate()` upgrades step by step; a newer unknown version is left untouched with a warning.

### Project Commands

```bash
Install: npm install
Dev:     npm run dev            # esbuild watch, deploys into test/Manabi-Test (hot reload)
Test:    npm test               # vitest projects: pure (node: test/core, test/kinds) + dom (jsdom: rest)
Types:   npm run typecheck      # tsc for src and tests (tsconfig.test.json)
Live:    npm run test:live      # vitest live config (harness to be built, see Testing)
Lint:    npm run lint           # eslint obsidianmd + stylelint, --max-warnings 0
Build:   npm run build          # tsc --noEmit + esbuild production → build/
Coverage: npm run test:coverage   # needs @vitest/coverage-v8
Mutation: npm run test:mutation   # Stryker, vitest runner (needs Node 22+)
Mutation: npm run test:mutation:core     # src/core/** only, break 85 (stryker.core.config.mjs)
Mutation: npm run test:mutation:modules  # romaji, codes, aliases, flashcard, template/engine, break 90
Perf:     npm run test:perf       # vitest --mode perf: budgets in test/perf only
```

## Solution Strategy

- **Architecture Pattern:** layered, ports-and-adapters-lite inside one plugin. A **pure core** (no `obsidian` imports) holds all domain rules; **declarative NoteKind definitions** describe each note type as data; **generic services** (create, edit, templates, init, linking) interpret the definitions; a **plugin-owned VaultIndex** is the single read model; **vanilla-DOM UI** (FormView, SidePanelView, code-block views, declarative settings) renders state; **adapters** isolate optional plugins.
- **Integration Approach:** everything hooks into Obsidian through `register*` APIs in `main.ts` (thin wiring). Notes are plain markdown with frontmatter; Manabi identifies its notes by **tags under a configurable root** (default `manabi`), never by folder.
- **Justification:** the source vault failed in nine hand-written flows with duplicated validation, cancel and error logic. One generic form/creator driven by definitions makes those rules exist once and be unit-tested once. A pure core keeps romaji, codes, templates, aliases and matching fast to test (> 50% of ACs). An own index is required anyway by the linker and makes views cheap on 5–20k-note vaults.
- **Key Decisions:** ADR-1…ADR-15 below.

## Building Block View

### Components

```mermaid
graph LR
    subgraph UI
      FV[FormView]
      SP[SidePanelView]
      CB[Code-block views]
      ST[SettingsTab]
      CMD[Commands / menus / ribbon]
      MOD[Modals]
    end
    subgraph Services
      NC[NoteCreator]
      NE[NoteEditor]
      TS[TemplateStore]
      IN[Initializer]
      LK[Linker]
      VIS[VaultIndexService]
      FR[FolderRoles]
    end
    subgraph Adapters
      PS[PluginShim]
      TA[TranslateAdapter]
      SRS[SrSettings]
    end
    subgraph Core["core (pure)"]
      KINDS[kinds/* NoteKind defs]
      STORE[form store]
      IDX[IndexStore]
      TRIE[linker trie]
      TPL[template engine]
      ROM[romaji]
      MISC[codes / aliases / flashcard / text / kana / sentence / overview / settings / schema / plan / submit-guard]
    end

    CMD --> FV
    CB --> FV
    SP --> FV
    FV --> STORE
    STORE --> KINDS
    FV --> NC
    FV --> NE
    FV --> TA
    NC --> TS
    NC --> FR
    NE --> TS
    TS --> TPL
    IN --> TS
    IN --> FR
    LK --> TRIE
    VIS --> IDX
    VIS --> KINDS
    CB --> VIS
    SP --> VIS
    LK --> VIS
    STORE --> IDX
    TA --> PS
    SRS --> PS
    NC --> SRS
    LK --> PS
    ST --> TS
    ST --> FR
    MISC --- ROM
```

### Directory Map

```
.
├── src/
│   ├── main.ts                        # MODIFY: lifecycle wiring only (load data, build services, register views/commands/processors/extensions)
│   ├── core/                          # NEW: pure TS, no `obsidian` import, no relative import of kinds/ services/ ui/ adapters/ (lint-enforced)
│   │   ├── types.ts                   # shared types: KindId, Value, Provenance, FormState, FieldDef, Output, Derivation, Problem, NoteSummary, IndexReader, supporting types
│   │   ├── text.ts                    # NFC, matching key nk(), filename sanitiser, numbered suffix, linear oneLine() (folds line breaks to one space)
│   │   ├── kana.ts                    # hasKanji, isKanaOnly, isSingleKanji, uniqueKanji (々/〻 are not kanji)
│   │   ├── romaji.ts                  # toRomaji: NFKC-folded input, wanakana 5.3.1 + Revised-Hepburn post-processor; kanaAssist (wanakana IME mode: ん before a vowel needs `nn`)
│   │   ├── codes.ts                   # book code (family: Latin letters + digits only, fallback `Bk`), chapter number/code, collection code (fallback `collection`), folder-pattern rendering; BOOK_CODE_PATTERN, COLLECTION_CODE_PATTERN
│   │   ├── aliases.ts                 # contributed-alias merge/diff/dedupe
│   │   ├── flashcard.ts               # buildCardLine / replaceCardLine / planCard / addCardLine / hasCardLine (no parser), keep <!--SR:…-->; CardReplaceResult
│   │   ├── sentence.ts                # example-sentence lines (order, icons; reading line uses the fixed icon あ, READING_ICON)
│   │   ├── overview.ts                # counts, recent notes, last chapter = newest study note with a chapter tag (home + side panel)
│   │   ├── place.ts                   # where a note belongs (book › chapter › note), chapter members, neighbours, related kanji/collections (side panel)
│   │   ├── settings.ts                # ManabiData/Settings types, defaults, migrate()
│   │   ├── init.ts                    # planInit / InitPlanner: pure first-run preview (create / keep / conflict)
│   │   ├── schema.ts                  # tag root, tag/property names, tag builders, `tagCode` (the single tag-code parser), slug + tag-root validation (single source of truth)
│   │   ├── yaml.ts                    # Yaml port interface (impl injected: parseYaml/stringifyYaml)
│   │   ├── form/store.ts              # createFormStore: values, provenance, facts, errors, derivations; timers via injected `schedule` (popout-safe)
│   │   ├── form/draft.ts              # parseDraft: a restored FormDraft only if v1, same spec/mode/target, well-typed values and provenance; else null
│   │   ├── form/submit-guard.ts       # keyAction(event, ctx) → submit | next | cancel | none; shouldSubmit; IME state reducer
│   │   ├── index/changes.ts           # merges one debounce window's IndexChanges into a single net diff per note
│   │   ├── index/store.ts             # createIndexStore (injected `classify`), upsert/remove/rename/publish/markReady, diffSummaries, filterChange
│   │   ├── linker/trie.ts             # trie build/patch, longest-match scan
│   │   ├── linker/exclude.ts          # EXCLUDED_NODE_PATTERNS, syntaxNodeRanges, cursorLineRanges, frontmatterRange, includedRanges, linkMatches
│   │   ├── plan.ts                    # CreatePlan types, buildCreatePlan, missingFolders
│   │   └── template/
│   │       ├── engine.ts              # {{x}} / {{#if x}}…{{/if}}, unknown detection, leaf substitution; property rules injected (BASE_PROPERTY_RULES + caller `pattern` rules for codes)
│   │       ├── header.ts              # generate/strip the help comment
│   │       ├── hash.ts                # canonicalise + SHA-256 (crypto.subtle, pure fallback)
│   │       ├── status.ts              # decideTemplateStatus: template status decision table (+ newerAvailable, adoptHash)
│   │       └── diff.ts                # lineDiff for "View differences": Myers, 4M-cell trace budget, coarse fallback beyond it
│   ├── kinds/                         # NEW: declarative NoteKind definitions
│   │   ├── types.ts                   # NoteKind, FormSpec (field types come from core/types.ts)
│   │   ├── registry.ts                # all kinds + classify(tags, props, root)
│   │   ├── shared.ts                  # title/description/translation field factories
│   │   ├── context.ts                 # context inheritance (book/chapter tags; copies book properties matching the `copyBookProperties` prefixes)
│   │   ├── systemKeys.ts              # system-key and card-line helpers shared by NoteCreator and NoteEditor
│   │   ├── vocab.ts kanji.ts grammar.ts collection.ts note.ts book.ts chapter.ts exercise.ts
│   │   └── sentence-form.ts           # FormSpec (not a NoteKind) for "Add example sentence"
│   ├── services/                      # NEW: Obsidian-side orchestration
│   │   ├── NoteCreator.ts             # validate → plan → preflight → ordered write → rollback
│   │   ├── NoteEditor.ts              # frontmatter edits, handsoff guard, conflict guard, card line, sentence insert
│   │   ├── TemplateStore.ts           # resolve/render/validate, status/update/restore
│   │   ├── TemplateCatalogue.ts       # TEMPLATE_IDS, static placeholder catalogue (description, example, sample value) and auto-added properties
│   │   ├── Initializer.ts             # first run, preview, apply, report
│   │   ├── Linker.ts                  # linker state: trie from index (patched), time-sliced rebuild + swap, shouldLink, 500 KB notice (Phase 6)
│   │   ├── linker-cm6.ts              # Live Preview: facet + ViewPlugin, AutoLinkWidget, hover source, fallback events
│   │   ├── linker-reading.ts          # Reading view: post-processor over text nodes, coalesced rerender
│   │   ├── linker-dev.ts              # dev-only syntax-node dump command (`__MANABI_DEV__`)
│   │   ├── autoLink.ts                # shared `a.internal-link.mnb-auto-link` builder
│   │   ├── VaultIndexService.ts       # time-sliced build, events, debounce, subscriptions
│   │   └── FolderRoles.ts             # role → folder, NFC compare, folder rename (F20)
│   ├── adapters/                      # NEW: the only files that touch app.plugins
│   │   ├── PluginShim.ts              # typed, lazy access to app.plugins
│   │   ├── TranslateAdapter.ts        # translate with timeout → {ok, value} | {ok:false, reason}
│   │   └── SrSettings.ts              # separators + flashcard tag with fallbacks
│   ├── ui/                            # NEW
│   │   ├── forms/FormView.ts          # ItemView in main-area tab; draft in view state; FORM_VIEW_TYPE, FormTarget, FormViewState, openForm
│   │   ├── forms/session.ts           # FormSession: one open form (store, view flags, kanji toggles, banners, submit); FormServices, FormFlags
│   │   ├── forms/submit.ts            # submit flow: create via NoteCreator, save via NoteEditor, insert an example sentence
│   │   ├── forms/banners.ts           # in-form banners (duplicate, template error, write failed, index loading, conflict Overwrite/Reload, handsoff, type change keep-forms)
│   │   ├── forms/duplicates.ts        # advisory duplicate check and planned save path (the binding check is NoteCreator's preflight)
│   │   ├── forms/prefetch.ts          # kanji companion meanings prefetched for ticked toggles, once per character per form
│   │   ├── forms/render.ts            # FieldDef → DOM widgets (text, textarea, segmented, combobox, multi, toggle, readonly)
│   │   ├── forms/input-guard.ts       # composition tracking wired to submit-guard
│   │   ├── SidePanelView.ts           # SIDE_PANEL_VIEW_TYPE: actions, place, neighbours, related, "New Manabi note…", Continue with, Recent (no counts)
│   │   ├── views/                     # code-block renderers: each view is a `BlockDef`, run by one shared `ManabiBlockChild` (MarkdownRenderChild)
│   │   │   ├── block.ts               # ManabiBlockChild, BlockDef, BlockView, ViewDeps, ViewActions, HomeServices, ViewIndex
│   │   │   ├── registry.ts            # CODE_BLOCKS + registerCodeBlocks (wired in T7.1)
│   │   │   ├── formActions.ts         # createFormActions: Edit / Add buttons on top of openForm (host book or chapter as locked context)
│   │   │   ├── VocabCard.ts WordForms.ts BookChapters.ts ChapterNotes.ts CollectionNotes.ts VerbList.ts Actions.ts
│   │   │   ├── Home.ts                # `manabi-home`: 8 counts, Continue with, recent, welcome, Initialize banner
│   │   │   └── shared.ts              # internal-link element, empty/missing/error states, row cap
│   │   ├── modals/ TypePicker.ts SetupModal.ts (incl. folder-names step) InitPreview.ts InitReport.ts RollbackReport.ts
│   │   ├── modals/TemplateDiff.ts     # TemplateUpdateModal + renderDiff
│   │   ├── modals/PlaceholderPicker.ts # "Insert placeholder" picker (AC-21.1)
│   │   ├── modals/shared.ts           # button row helpers shared by the modals
│   │   ├── settings/SettingsTab.ts    # MOVE from src/settings/ + extend (minimal declarative tab since T1.1)
│   │   ├── settings/HeaderSection.ts  # MOVE from src/settings/ (render item)
│   │   ├── settings/context.ts        # SettingsTabDeps, SettingsContext, hint texts and DOM helpers shared by the definitions
│   │   ├── settings/definitions/*.ts  # declarative groups: languages, romaji, flashcards, linking, folders, notes, display; templates page
│   │   ├── settings/settingPath.ts    # dotted setting keys; reads and checked writes (same rules as `migrate`)
│   │   ├── settings/links.ts          # community plugin page URLs (bundle URL allowlist)
│   │   ├── settings/FolderChangeModal.ts # "Change folder" dialog with the "Rename existing folder too" offer
│   │   ├── suggest/FolderSuggest.ts   # folder suggester for text inputs (setup: role default + "New folder" rows)
│   │   ├── suggest/FolderPickModal.ts # fuzzy picker over the vault's existing folders
│   │   └── commands.ts                # registerCommands, registerMenus, registerRibbon (RibbonHandle.sync), openTypePicker, createAddExampleSentence
│   ├── assets/templates/*.md          # NEW: bundled default templates (one per kind + home)
│   ├── types/assets.d.ts              # MODIFY: declare module "*.md"
│   └── types/index.ts                 # DELETE: replaced by core/settings.ts
├── test/
│   ├── __mocks__/obsidian.ts          # MODIFY: behavioural fake (see Testing strategy)
│   ├── helpers/ fakeVault.ts makeApp.ts formHarness.ts ime.ts makeVault.ts guards.ts staticGuards.ts
│   ├── __mocks__/obsidian/*.ts        # NEW (T1.3): behavioural fake split per concern, re-exported by __mocks__/obsidian.ts
│   ├── setup/ guards.ts dom.ts        # NEW (T1.3): runtime guards (network, listener errors), DOM setup
│   ├── traceability/ lib.ts lib.test.ts  # NEW (T1.5): AC parser and collectors
│   ├── build/ config/ fixtures/       # NEW (T1.1/T1.2): bundle, manifest, md-import, environment tests
│   ├── tsconfig.json                  # NEW: editor config for tests (extends tsconfig.test.json)
│   ├── guards.test.ts                 # NEW: static guards (network, innerHTML, lookbehind, node imports, app.plugins)
│   ├── perf/*.test.ts                 # NEW: performance budgets (run via `npm run test:perf`)
│   ├── example.test.ts                # DELETE: scaffold placeholder
│   ├── settings/HeaderSection.test.ts # MOVE → test/ui/settings/HeaderSection.test.ts
│   ├── core/ kinds/ services/ adapters/ ui/   # mirrors src/
│   ├── traceability.test.ts           # every AC-N.k has a test or manual record
│   ├── manual/results.md              # manual AC records per release
│   └── live/                          # NEW: CDP-driven live tests
├── esbuild.config.mjs                 # MODIFY: uses shared options
├── esbuild.shared.mjs                 # NEW (T1.1/T1.4): charset utf8, loaders, pluginBuildOptions shared by build and bundle scan
├── vitest.config.ts                   # MODIFY: md-as-text plugin, projects (node/jsdom, `extends: true`), coverage thresholds
├── stryker.config.mjs                 # NEW: mutation testing (vitest runner) for core/ and kinds/
├── stryker.core.config.mjs            # NEW (T2.11): extends stryker.config.mjs; src/core/** gate, break 85
├── stryker.modules.config.mjs         # NEW (T2.11): extends stryker.config.mjs; 90 % module gate (romaji, codes, aliases, flashcard, template/engine)
├── package.json                       # MODIFY: deps, scripts test:mutation, test:perf, typecheck incl. tsconfig.test.json, lint --max-warnings 0
├── docs/live-testing.md               # NEW: how to run the live suite
├── manifest.json                      # MODIFY: minAppVersion 1.15.0
└── PRIVACY.md                         # MODIFY: no hosts contacted; Translate delegation
```

### Interface Specifications

#### Interface Documentation References

```yaml
interfaces:
  - name: "Note schema (tags + properties)"
    doc: this SDD, "Data Storage Changes"
    relevance: CRITICAL
    why: "Public contract with user vaults and templates"
  - name: "Template placeholders"
    doc: this SDD, "Template engine"; generated help header in each template
    relevance: HIGH
  - name: "Code blocks"
    doc: this SDD, "Internal API Changes"
    relevance: HIGH
```

#### Data Storage Changes

No database. Two stores: **notes in the vault** (schema below) and **`data.json`**.

**Note schema** (ADR-11). `R` = tag root setting (default `manabi`). Tag segments are lowercase; codes are lowercased in tags and kept as entered in properties.

| Kind | Kind tag (identifies the note) | Context / membership tags | Properties |
|---|---|---|---|
| vocab | `R/vocab/<verb\|noun\|adjective\|adverb\|other>` | `R/book/<code>`, `R/chapter/<code>` (inherited), `R/collection/<code>` (by hand) | `reading`, `kanji_form` (list), `romaji`, `meaning_en`, `meaning_native`, `description`, `verb_class` (`godan\|ichidan\|irregular`; omitted = unknown), `adjective_class` (`i\|na`), `forms_masu`, `forms_te`, `forms_ta`, `forms_nai`, `forms_ba`, `forms_volitional`, `forms_adj_pres_aff_plain`, `forms_adj_pres_aff_polite`, `forms_adj_pres_neg_plain`, `forms_adj_pres_neg_polite`, `forms_adj_past_aff_plain`, `forms_adj_past_aff_polite`, `forms_adj_past_neg_plain`, `forms_adj_past_neg_polite`, `forms_adj_adverb`, `aliases`, `created` |
| kanji | `R/kanji` | inherited context | `on_readings` (list, katakana), `kun_readings` (list, plain hiragana; okurigana dot and affix dashes only in the readings table), `meaning_en`, `meaning_native`, `description`, `strokes` (number), `jlpt` (`N5…N1`), `aliases`, `created` |
| grammar | `R/grammar` | inherited, `R/collection/<code>` | `pattern`, `jlpt`, `description`, `aliases`, `created` |
| collection | `R/collection` | `R/collection/<code>` (own), inherited | `collection_code`, `description`, `created` |
| note (own) | `R/note` or `R/note/<sub>` | inherited | `description`, `aliases`, `created` |
| book | `R/book` | `R/book/<code>` (own) | `book_code`, `book_name`, `book_family`, `book_type` (`study\|work\|utility`), `book_level`, `next_chapter` (number), `description`, `banner*`, `created` |
| chapter | `R/chapter` | `R/book/<code>`, `R/chapter/<code>` (own) | `book` (`"[[…]]"`), `book_code`, `chapter_no` (number), `chapter_code`, `description`, `aliases`, copied book properties (default `banner*`, `icon*`), `created` |
| exercise | `R/exercise` | `R/book/<code>`, `R/chapter/<code>` | `chapter` (`"[[…]]"`), `book_code`, `chapter_code`, `description`, `aliases`, copied book properties (default `banner*`, `icon*`), `created` |

Other tags written: `linker-include` on vocab, kanji, grammar (Virtual Linker compatibility, AC-10.7); the flashcard tag (`ankikaado` or SR's) on vocab/kanji when flashcards are on. Other tags read: `handsoff` (`HANDSOFF_TAG`, set by the user, never written by Manabi) marks a note Manabi never writes to (AC-10.9); it sets `NoteSummary.handsoff`. Display labels: `verb_class` shows "Godan (u-verb)", "Ichidan (ru-verb)", "Irregular (suru/kuru)", "Unknown". Forms with one value are written as a scalar, several as a list; readers accept both. `reading` (when it differs from the title), `kanji_form` values and all `forms_*` values are contributed to `aliases`.

**Classification** (`kinds/registry.ts`): first exact match on kind tags `R/vocab/*`, `R/kanji`, `R/grammar`, `R/collection`, `R/book`, `R/chapter`, `R/exercise`, `R/note` or `R/note/*`; else `null` (not a Manabi note). Notes inside the template folder and `*.new.md` files are never classified. `exercise` is a reserved own-note sub-tag name. Changing the tag root later does not rewrite notes; the setting warns that existing notes keep the old root and are no longer recognised.

**`data.json`**:
```ts
interface ManabiData {
  schemaVersion: 1;
  settings: Settings;
  initState: "never" | "dismissed" | "done";
  templates: TemplateManifest;
  ui: { lastVocabType: VocabType };
}
interface TemplateManifest {
  lastNotifiedVersion: string;                       // plugin version of the last update notice
  entries: Partial<Record<TemplateId, { writtenHash: string; skippedHashes: string[] }>>;   // only templates Manabi has written
}
interface Settings {
  tagRoot: string;                                   // "manabi"
  languages: { english: boolean; native: string /* "" = none */; preferNativeDescription: boolean };
  romaji: { enabled: boolean; style: "doubled" | "macron"; kanaAssist: boolean /* false */ };
  translate: { english: boolean; native: boolean };
  flashcards: { enabled: boolean; direction: "both" | "one"; tag: string /* "ankikaado" */; followSr: boolean };
  linker: { enabled: boolean | null /* null = auto */; excludedFolders: string[] };
  folders: Record<FolderRole, string>;               // NFC; Japanese defaults; folders.templates is the only template folder setting (T5.6)
  bookFolderPattern: string;                         // "{family}/{level}"
  openAfterCreate: "tab" | "split" | "none";
  icons: { enabled: boolean; ja: string; romaji: string; english: string; native: string }; // text, emoji or a one-line image embed (`![[jp.svg|16]]`); a missing embed target only warns
  sentenceOrder: Array<"ja" | "reading" | "native" | "en" | "romaji">;
  templateNotices: boolean;
  ribbon: boolean;
  copyBookProperties: string[];                      // ["banner", "icon"]: name prefixes of book properties copied to new chapters and exercises
}
type FolderRole = "vocab" | "kanji" | "grammar" | "collections" | "notes" | "books" | "exercises" | "templates" | "home";
```
Default folders (NFC): `日本語の柱 - にほんごのはしら (Pillars of Japanese)/語彙 - ごい (Vocabulary)`, `…/漢字 - かんじ (Kanji)`, `…/文法 - ぶんぽう (Grammar)`, `…/語彙集 - ごいしゅう (Collections)`, `個人学習 - こじんがくしゅう (Personal Learning)/ノート - (Notes)`, `学習資料 - がくしゅうしりょう (Learning Materials)/本 - ほん (Books)`, `…/練習 - れんしゅう (Exercises)`, `サポート - (Support)/テンプレート - (Templates)`; `home` = vault root (home note `Manabi.md`). Exact strings are taken from the source vault during implementation. Folder settings are validated per segment (no `..`, no empty or absolute segments). The index reads `tagRoot` and `folders.templates` once when it is built: a change takes effect after reloading Manabi or restarting Obsidian, and both settings say so (decision T5.6). A pre-release `templateFolder` is folded into `folders.templates` by `migrate`; a pre-release `bannerPrefixes` is ignored.

`migrate(raw)`: run `migrations[n]` up to `schemaVersion`, then deep-merge defaults **per section** (the scaffold's shallow spread loses nested defaults), drop unknown keys; a newer `schemaVersion` is kept untouched and a Notice warns. `onExternalSettingsChange` reloads and re-migrates (Sync).

#### Internal API Changes

No HTTP endpoints. Internal contracts:

```ts
// core/types.ts (shared by core, kinds, services, ui; kinds/types.ts adds NoteKind and FormSpec)
type KindId = "vocab" | "kanji" | "grammar" | "collection" | "note" | "book" | "chapter" | "exercise";
type Value = string | number | boolean | string[];
type Provenance = "empty" | "auto" | "user";
interface FormState {
  mode: "create" | "edit";
  values: Readonly<Record<string, Value | undefined>>;
  source: Readonly<Record<string, Provenance>>;
  context: ContextNote | null;                        // locked book/chapter summary
  facts: Readonly<Record<string, boolean | string>>;  // hasKanji, kanaOnly, singleKanji …
}
interface Output {           // ONE mapping for create, edit prefill, placeholders and aliases
  property?: string; tag?: (v: Value, root: string) => string[];
  alias?: boolean; placeholder: string; omitWhenEmpty?: boolean; system?: boolean;
}
interface Derivation {
  deps: string[];
  sync?: (s: FormState, settings: Settings, ix: IndexReader) => Value | undefined; // ix: book code, chapter number
  async?: (s: FormState, ports: Ports) => Promise<Value | undefined>;
  debounceMs?: number;       // writes only while source !== "user"
}
interface FieldBase {
  id: string; label: string; help?: string; modes: Array<"create" | "edit">;
  group: "main" | "forms" | "advanced";               // advanced collapses on mobile
  visible?: (s: FormState) => boolean; required?: (s: FormState) => boolean;
  validate?: (v: Value | undefined, s: FormState, ix: IndexReader) => Problem | null;
  assist?: (input: string, settings: Settings) => string;  // rewrites typed text before storing (kana assist); skipped while composing; idempotent
  derive?: Derivation; out?: Output;
}
type FieldDef =
  | (FieldBase & { type: "text" | "textarea"; widget?: "reading-rows" })   // reading-rows: kanji readings as rows writing the same text format (T5.8)
  | (FieldBase & { type: "segmented"; options: Opt[]; remember?: keyof ManabiData["ui"] })
  | (FieldBase & { type: "combobox"; suggest: (s: FormState, ix: IndexReader) => string[]; allowNew: boolean;
      display?: (value: string, ix: IndexReader) => string;  // shown text for a stored value (verb class label, "Genki Vol 1 · GenSV1"); the value itself when absent
      newLabel?: (value: string) => string })                // "create new" row label (note: "Create new tag “R/note/<slug>”"); generic "Create new “x”" when absent
      // allowNew: false renders as a dropdown (vocab verb class, exercise book/chapter); true as an input with suggestions + "create new" row
  | (FieldBase & { type: "multi" })                   // comma-separated variants
  | (FieldBase & { type: "toggle" })
  | (FieldBase & { type: "readonly"; compute: (s: FormState, settings: Settings) => string });
interface Problem { code: string; message: string; severity: "error" | "warning" }
// core/form/store: per-field flags read by the view
interface FieldFlags { source: Provenance; visible: boolean; required: boolean; error: Problem | null;
  pending: boolean;   // an async derivation is in flight (never blocks submit)
  failed: boolean }   // the current async derivation rejected or threw (stale requests ignored); cleared when the next
                      // request starts, on a user edit of the field and on dispose. The form shows
                      // "Translation unavailable, enter manually." for it (AC-8.3).
// kinds/shared translationDerivation: resolves undefined while the language or its translation is off or the source is
// blank; rejects with `TranslationUnavailable(reason)` when Translate is missing or answers { ok: false } (missing,
// timeout, error), so the store sets `failed` and the field stays empty.
interface FormSpec { id: string; fields: FieldDef[]; dynamicFields?: (s: FormState, ix: IndexReader) => FieldDef[] }
interface NoteKind extends FormSpec {
  id: KindId; label: string; icon: string;
  kindTags: (v: Record<string, Value | undefined>, root: string) => string[];
  folder: { role: FolderRole; sub?: (v: Record<string, Value | undefined>, ctx: ContextNote | null, settings: Settings) => string };
  filename: (v: Record<string, Value | undefined>) => string;
  context: { inherit: boolean; require?: "book" | "chapter"; copyBookProperties?: boolean };   // copy the book properties matching the `copyBookProperties` setting prefixes
  duplicate: (v: Record<string, Value | undefined>) => DupKey[];
  flashcard?: (v: Record<string, Value | undefined>, settings: Settings) => { front: string; back: string } | null;
  computed?: (v: Record<string, Value | undefined>, ctx: ContextNote | null) => Record<string, Value>; // wins over a field's out.property (strokes, chapter_no as numbers)
  hooks?: {
    companions?: (s: FormState, ix: IndexReader) => KindRequest[];   // vocab → ticked kanji notes
    afterCreate?: (created: CreatedNote, ctx: ContextNote | null, ix: IndexReader) => FrontmatterPatch | null; // chapter → book.next_chapter (ix: existing chapters)
    onChange?: (field: string, prev: Value | undefined, next: Value | undefined, s: FormState) => Prompt | null;
  };
}
interface DupKey { space: "name" | "char" | "bookCode" | "chapterCode" | "collectionCode"; value: string; kinds: KindId[] }

// services
interface NoteCreator { create(req: KindRequest, opts: { allowDuplicate: boolean; useDefaultTemplateOnce: boolean }): Promise<CreateResult> }
type CreateResult =
  | { ok: true; files: TFile[]; warnings: string[] }   // files: primary first, then companions in write order
  | { ok: false; stage: "template" | "preflight" | "write"; error: ManabiError; leftovers: string[] };
interface NoteEditor {
  open(file: TFile): Promise<OpenedNote | { readOnly: "handsoff"; values: Record<string, Value | undefined> }>;
  // OpenedNote = EditSession & { kind: KindId; values } (form prefill keyed by field id). The caller checks `index.state === "ready"`
  // before `open`; `open` throws for no cache, a non-Manabi note or an unregistered kind (caller bug: edit commands are offered only
  // for indexed vocab notes); `save` takes the `OpenedNote`. A changed title renames the file
  // (collision → path-blocked); order frontmatter → rename → card line. A cache pre-check (inline #handsoff, no-op, conflict)
  // runs before any write and is advisory; the processFrontMatter callback check stays authoritative.
  // The card line follows the form: rewritten when its front or back differs from the one at open, added when the note has none
  // and the back is filled (AC-11.4, AC-9.5).
  save(session: OpenedNote, values: Record<string, Value | undefined>, opts: { overwrite: boolean }):
    Promise<{ ok: true } | { ok: false; conflict: string[] } | { ok: false; error: ManabiError }>;
  insertSentence(editor: Editor, lines: string[]): void;
}
interface TemplateStore {
  resolve(id: TemplateId, opts?: { useDefault?: boolean; notify?: boolean }): Promise<ResolvedTemplate>;   // ResolvedTemplate = { text; source: "vault" | "bundled"; path }
  render(id: TemplateId, kind: NoteKind | null, values: Record<string, Value>, root: string, opts?: RenderOptions): Promise<RenderResult>;
  // RenderOptions = { useDefault?, notify?, systemKeys? }: render injects kind-derived keys only (kind tags, out.tag, out.property, contributed aliases);
  // context tags, computed values, banners and the card tag come from the caller via `systemKeys`; `{{card_line}}`, `{{created}}` are caller values.
  status(): Promise<TemplateStatus[]>;   // default | modified | update | missing (+ newerAvailable)
  update(id: TemplateId): Promise<UpdateResult>;
  saveNewNext(id: TemplateId): Promise<{ ok: true; path: string } | { ok: false; error: ManabiError }>;   // also records the bundled hash as skipped, like `skip`; nothing is recorded on failure
  restore(id: TemplateId): Promise<{ ok: true } | { ok: false; error: ManabiError }>;
  skip(id: TemplateId): Promise<void>;
  diff(id: TemplateId): Promise<DiffLine[]>;
  validateAll(): Promise<ValidationReport>;
  placeholders(id: TemplateId): PlaceholderDef[];
  bundledText(id: TemplateId): string;
  notifyUpdatesOnce(): Promise<boolean>;   // one notice per plugin version when updates exist
  onCheckUpdates: (() => void) | null;     // set by the UI layer
}
interface VaultIndex {
  readonly state: "building" | "ready";
  get(path: string): NoteSummary | undefined;
  byKind(k: KindId): readonly NoteSummary[];
  byTag(tag: string): readonly NoteSummary[];                // exact tag only
  findByName(name: string, kinds?: KindId[]): NoteSummary[];  // title + aliases, nk() keys
  bookByCode(code: string): NoteSummary | undefined;
  chapterByCode(code: string): NoteSummary | undefined;
  chaptersOf(bookCode: string): NoteSummary[];                // sorted by chapter_no
  subscribe(filter: { kinds?: KindId[]; tags?: string[]; paths?: string[] }, cb: (c: IndexChange) => void): () => void;
}
interface VaultIndexService extends VaultIndex {
  whenReady(): Promise<void>;              // resolves once the build is complete; never after unload
  readonly lastBuild: BuildStats | null;   // { notes, slices, longestSliceMs, durationMs }; null while building
}
type ViewIndex = IndexReader & Pick<VaultIndex, "subscribe"> & { whenReady(): Promise<void> };   // ui/views/block.ts
interface Initializer {
  onSetup: (() => void) | null; onInitialize: (() => void) | null;   // set by the UI layer
  decideFirstRun(): FirstRunDecision;                    // "setup-modal" | "notice" | "none"; reads only
  checkFirstRun(): Promise<FirstRunDecision>;            // saves initState "dismissed" before the offer shows
  saveFolderNames(names: Readonly<Record<FolderRole, string>>): Promise<{ ok: true } | { ok: false; errors: Partial<Record<FolderRole, ManabiError>> }>;
                                                         // all names validated first; a failed save restores the previous names and rethrows
  plan(): { ok: true; plan: InitPlan } | { ok: false; role: FolderRole; error: ManabiError };
  apply(plan: InitPlan): Promise<InitReport>;            // InitReport = { created, kept, conflicts, failed, nothingToDo }
}

// ui/forms (FormView.ts, session.ts)
const FORM_VIEW_TYPE = "manabi-form";
type FormTarget =
  | { mode: "create"; kind: KindId; context: ContextNote | null; prefill?: Record<string, Value> }
  | { mode: "edit"; path: string }
  | ({ mode: "sentence"; path: string; text: string } & EditorRange);   // EditorRange = { from, to: { line, ch } }
interface FormViewState { target: FormTarget; draft?: unknown }
interface FormServices {
  app: App; settings: () => Settings; data: () => ManabiData; saveData: () => Promise<void>;
  kinds: Pick<KindRegistry, "get">; index: IndexReader & { whenReady: () => Promise<void> };
  creator: Pick<NoteCreator, "create">; editor: Pick<NoteEditor, "open" | "save" | "insertSentence">;
  folders: Pick<FolderRoles, "resolve" | "findEntry">; translate: TranslateAdapter;
  schedule?: Schedule;   // form-store timers; default: the active window's timers (popout-safe)
}
function openForm(services: FormServices, target: FormTarget): Promise<FormView | null>;   // new main-area tab; an edit form reuses the tab editing the same note; null when nothing opened
interface FormFlags { locked: string[]; touched: string[]; needsDupAck: boolean; plannedPath: string | null }   // view-only flags, not in the core store
interface NoteSummary {
  path: string; kind: KindId | null; title: string; mtime: number; handsoff: boolean;
  tags: string[]; aliases: string[]; props: Readonly<Record<string, unknown>>; // whitelist from kinds' out.property
}
interface TranslateAdapter {
  isAvailable(): boolean;
  translate(text: string, to: string): Promise<{ ok: true; value: string } | { ok: false; reason: "missing" | "timeout" | "error" }>;
}
```

```ts
// core/types.ts — supporting types
type VocabType = "verb" | "noun" | "adjective" | "adverb" | "other";
type TemplateId = KindId | "home";
interface Opt { value: string; label: string }
interface ContextNote { path: string; kind: "book" | "chapter"; bookCode: string; chapterCode?: string; title: string; tags: string[]; props: Readonly<Record<string, unknown>> }
type IndexReader = Pick<VaultIndex, "state" | "get" | "byKind" | "byTag" | "findByName" | "bookByCode" | "chapterByCode" | "chaptersOf">;
interface Ports { translate: TranslateAdapter; settings: Settings }
interface PlaceholderDef { name: string; description: string; example: string; kinds: TemplateId[] }
interface KindRequest { kind: KindId; values: Record<string, Value | undefined>; context: ContextNote | null; companions: KindRequest[] }
interface CreatedNote { path: string; kind: KindId; values: Record<string, Value | undefined> }
interface FrontmatterPatch { path: string; set: Record<string, Value>; skipIfHandsoff: true }
interface Prompt { id: string; message: string; choices: Array<{ id: string; label: string }> }   // e.g. keep-forms
interface RenderResult { text: string; warnings: string[] }
type RomajiResult = { ok: true; value: string } | { ok: false; reason: "kanji" | "empty" | "unsupported" };   // unsupported: iteration mark with nothing to repeat
type TemplateStatusKind = "default" | "modified" | "update" | "missing";
interface TemplateStatus { id: TemplateId; path: string; status: TemplateStatusKind; newerAvailable: boolean }
type UpdateResult = { ok: true } | { ok: false; reason: "modified" | "changed-during-update" | "missing"; error?: ManabiError };
interface ValidationReport { entries: Array<{ id: TemplateId; ok: boolean; problems: string[] }> }
interface DiffLine { op: "same" | "add" | "del"; text: string }
interface EditSession { path: string; baseline: Record<string, Value | undefined>; cardFront: string | null }  // keys = managed property names of the kind
type CardReplaceResult = { ok: true; value: string } | { ok: false; reason: "card-not-found" | "card-ambiguous" };   // core/flashcard; value = new note text
interface ManabiError { code: ErrorCode; message: string; detail?: string }
type ErrorCode = "template-yaml" | "template-property" | "path-blocked" | "path-invalid" | "write-failed" | "rollback-partial"
  | "conflict" | "handsoff" | "card-not-found" | "card-ambiguous" | "index-building" | "data-newer";
```
Further exported helper types (same files): `FormMode = "create" | "edit"`; `FormDraft` (view-state draft, see Application Data Models); `IndexDirtyFlag`, `IndexFilter` (the `subscribe` filter); `TranslateResult` (the `translate` return union); `MigrateResult = { newerVersion: false; data: ManabiData } | { newerVersion: true; data: unknown }` (core/settings); `IndexStore extends VaultIndex` with `upsert`, `remove`, `rename`, `publish`, `markReady` (core/index/store).
Body layout: the engine writes exactly one blank line between the closing `---` and the body, whatever the template (bundled or the user's) has there; leading blank lines are not stacked, an empty body adds nothing. Obsidian can render a block, callout or heading directly after `---` wrongly. Bundled templates keep a blank line between every heading and the block or callout next to it.

Property validation after rendering (`template-property`): `tags` and `aliases` must be lists of strings; `strokes`, `chapter_no`, `next_chapter` numbers; `jlpt` one of `N5…N1`; `verb_class`, `adjective_class`, `book_type` within their enums; codes match their patterns; link properties (`book`, `chapter`) of the form `[[…]]`. A violation aborts before any write (AC-15.4). The engine holds only the type rules (`BASE_PROPERTY_RULES`); the caller (TemplateStore, T4.4) adds `{ type: "pattern" }` rules for `book_code` (`BOOK_CODE_PATTERN`), `collection_code` (`COLLECTION_CODE_PATTERN`) and `chapter_code` (`<book code>C<NN>`, the shape `chapterCode` produces; core/codes exports no chapter-code pattern constant yet, T4.4 adds it there).

**Code blocks** (content of the block is empty unless noted; context = host note):

| Block | Host | Shows |
|---|---|---|
| `manabi-vocab` | vocab | vocab card (reading, romaji, meanings, class) + Edit and "Add example sentence" buttons |
| `manabi-forms` | vocab | verb or adjective forms |
| `manabi-chapters` | book | chapters of the book (ordered by `chapter_no`) |
| `manabi-chapter-notes` | chapter | notes tagged `R/chapter/<code>` grouped by kind; names a missing book and missing linked notes |
| `manabi-collection` | collection or book | collection note: notes tagged `R/collection/<code>`; book note: the book's collections with their note counts |
| `manabi-verbs` | any; source `godan`/`ichidan`/`irregular` | verbs of that class |
| `manabi-actions` | book or chapter | add buttons per PRD AC-13.6 |
| `manabi-home` | home note | counts, recent notes, last chapter, welcome / initialise |

**Commands** (ids without plugin id; no default hotkeys): `new-vocab`, `new-kanji`, `new-grammar`, `new-collection`, `new-note`, `new-book`, `new-chapter` (checkCallback: active book or chapter note, opens with that book; #26), `new-exercise`, `new-any` ("New note…"), `edit-vocab` (checkCallback: active vocab note), `add-example-sentence` (editorCallback), `create-vocab-from-selection`, `create-kanji-from-selection` (editorCheckCallback), `initialize-vault`, `validate-templates`, `check-template-updates`, `insert-placeholder` (editorCheckCallback: file in template folder), `open-side-panel`, `open-home`.

#### Application Data Models

```pseudocode
ENTITY: CreatePlan (NEW, core/plan.ts)
  FIELDS: folders: string[] (NFC, ordered parent→child)
          files: Array<{ path, content, role: "companion" | "primary" }>   // companions before primary
          patches: FrontmatterPatch[]                                      // e.g. book.next_chapter
          warnings: string[]                                               // unknown placeholders
ENTITY: EditSession (NEW)
  FIELDS: path, baseline: Record<managedKey, Value|undefined>, cardFront: string|null   // handsoff notes never get a session (open returns { readOnly: "handsoff" }); managed = edit-mode fields with out.property (computed keys excluded; revisit before another kind becomes editable) + kind-derived tags; contributed aliases are written but never conflict-checked
ENTITY: FormDraft (NEW, view state)
  FIELDS: v: 1, specId, mode, context: { bookPath?, chapterPath? }, targetPath?, values, source
ENTITY: IndexChange (NEW)
  FIELDS: added: NoteSummary[], removed: NoteSummary[], changed: Array<{ old, new, dirty: Set<"kind"|"tags"|"aliases"|"props"|"path"> }>
```

#### Integration Points

```yaml
- from: UI (FormView, views, side panel)
  to: VaultIndexService
  protocol: in-process subscribe(filter, cb), debounced 250 ms, diffed
- from: FormView
  to: NoteCreator / NoteEditor
  protocol: async call; services never hold DOM references
- from: Linker
  to: VaultIndexService
  protocol: subscribe(kinds vocab/kanji/grammar; dirty path/aliases/kind — the title comes from the path) → trie patch
- from: Linker
  to: PluginShim
  protocol: isVirtualLinkerEnabled() read on reconfigure() (effective enabled = linker.enabled ?? !virtualLinker)
- from: Linker (linker-cm6 / linker-reading)
  to: Workspace / editor
  protocol: onChange → facet swap + workspace.updateOptions(); preview views previewMode.rerender(true), coalesced 400 ms; registerHoverLinkSource

Translate:
  - integration: "plugins.translate.api.translate(text, 'auto', to); never detect()"
  - critical_data: [word or sentence text, target language]
Spaced Repetition:
  - integration: "read plugins['obsidian-spaced-repetition'].data.settings.{singleLineCardSeparator, singleLineReversedCardSeparator, flashcardTags} with guards"
Virtual Linker:
  - integration: "enabledPlugins.has('virtual-linker') → linker auto-off"
```

### Implementation Examples

#### Example: Romaji with Revised-Hepburn post-processing

**Why this example**: wanakana gets most kana right but drops trailing っ, renders ヴァ as `vua`, ignores particles and writes macrons never; the PRD requires all of these.

```typescript
// core/romaji.ts — guidance, not prescriptive
export function toRomaji(kana: string, opts: { style: "doubled" | "macron"; sentence: boolean }): RomajiResult {
  kana = kana.normalize("NFKC");                                      // half-width ｶﾅ → カナ (romaji input only, ADR-12)
  if (hasKanji(kana)) return { ok: false, reason: "kanji" };          // Rule 1: never from kanji
  const fixed = FIXED_EXPRESSIONS.get(kana);                           // こんにちは → konnichiwa, こんばんは → konbanwa
  if (fixed) return { ok: true, value: applyStyle(fixed, opts.style) };
  const tokens = opts.sentence ? splitWords(kana) : [kana];            // sentences: split on spaces/、。
  const out = tokens.map((t) => {
    if (opts.sentence && PARTICLES.has(t)) return PARTICLES.get(t)!;   // は→wa, へ→e, を→o (whole token only)
    let r = romanizeWithN(preVu(t));                                   // ヴァ → va; ん is converted separately:
    // romanizeWithN maps each ん/ン to "n'" only when the next kana starts with a vowel or y, else "n" —
    // never a regex over Latin output (はな → hana, かな → kana, こんや → kon'ya)
    if (/[っッ]$/.test(t)) r += "'";                                    // trailing っ is not dropped: あっ → a'
    return r;
  });
  return { ok: true, value: applyStyle(out.join(" "), opts.style) };    // doubled: toukyou; macron: tōkyō
}
```
Note: the lookahead `(?=…)` is allowed; lookbehind is not (CON-1). Particles are only recognised as whole tokens in **sentences**; in single words は stays `ha` (はな → hana). Romaji derivations (kinds) treat any `{ok:false}` (`kanji`, `empty`, `unsupported`) as "no romaji": the field stays empty and no error is shown; this mapping lives once in shared derivation code.

#### Example: Frontmatter generation without YAML injection

**Why this example**: user text (titles with `:`, `"`, `---`, `no`, `2024`) must never be spliced into YAML text.

```typescript
// TemplateStore.render — sketch
const { frontmatterText, body, help } = splitTemplate(templateText);   // help comment removed (AC-15.2)
const fm = yaml.parse(frontmatterText) ?? {};                           // throws → TemplateError, nothing written
const fmOut = substituteLeaves(fm, values);    // a string leaf exactly "{{x}}" takes x's typed value (arrays stay arrays);
                                               // "{{a}} – {{b}}" substitutes inside the one string node
injectSystemKeys(fmOut, kind, values, root);   // kind-derived keys only: kind tags, out.tag, out.property, aliases merged + deduped (AC-15.5);
                                               // caller-supplied opts.systemKeys (context tags, computed, banners, card tag) win
const bodyOut = substituteText(body, values);  // markdown body: plain text substitution, unknown {{x}} left as written
return { text: `---\n${yaml.stringify(fmOut)}---\n${bodyOut}`, warnings: unknownPlaceholders };
```
Lookups use `Object.hasOwn(values, key)` so `{{constructor}}` / `{{__proto__}}` stay unknown. `stringifyYaml`'s quoting of `no`, `null`, `~`, `1e3`, numeric titles is pinned by a test corpus early; if it does not quote them, a small scalar-quoting guard is added.

#### Example: Chapter numbering (traced)

```typescript
function nextChapterDefault(book: NoteSummary, chapters: NoteSummary[]): number {
  const nums = chapters.map((c) => Number(c.props.chapter_no)).filter(Number.isFinite);
  return nums.length ? Math.max(...nums) + 1 : Number(book.props.next_chapter ?? 1);  // coerce "3" → 3
}
// after creating chapter n: book.next_chapter = max(nums ∪ {n}) + 1 (skipped if book is handsoff)
```
Traces (codes from the source vault, schema migrated by the one-off script):
- `gensv1`: chapters {0}, stored 1 → default 1; create 1 → `GenSV1C01 - <title>`, tag `manabi/chapter/gensv1c01`, next = 2.
- `msa1`: chapters {1, 2}, stored `"3"` → default 3; create 3 → `MSA1C03 - …`, next = 4.
- `mwa1`: chapters {1, 2}; user enters 2 → `chapterByCode("mwa1c02")` hit → warning "Chapter 2 already exists" + Create anyway; user enters 5 → `MWA1C05`, next = 6.
- Book with no chapters and stored 0 → default 0 → `…C00`.

**Book code**: `first 3 code points of family` + `type initial (S/W/U)` + `level initial + level digits` (no duplicated leading digit). Genki/Study/"Vol 1" → `GenSV1` (matches the vault). Collision → bijective suffix A…Z, AA (`GenSV1A`). Manual code: `^[A-Za-z0-9]{2,16}$`, unique, error at the field, never a loop. Marugoto codes in the vault (`MSA1`, `MWA1`) were hand-shortened; stored codes are authoritative.

#### Example: Longest-match linking (traced)

```typescript
// core/linker/trie.ts
function scan(text: string, trie: Trie, from: number): Match[] {
  const out: Match[] = []; let i = 0;
  while (i < text.length) {
    let node = trie.root, j = i, best: { end: number; target: string } | null = null;
    while (j < text.length && (node = node.next.get(foldChar(text[j]!))) ) {
      j++; if (node.target) best = { end: j, target: node.target };
    }
    if (best) { out.push({ from: from + i, to: from + best.end, target: best.target }); i = best.end; } else i++;
  }
  return out;
}
```
Trace with terms {食べ → 食べる.md (alias), 食べ物 → 食べ物.md, 物 → 物.md} and text `食べ物を食べた`: i=0 walks 食→べ (hit 食べ) →物 (hit 食べ物) → best 食べ物 [0,3); i=3 を no edge; i=4 食→べ (hit 食べ) →た no edge → 食べ [4,6); i=6 た no edge. Result: two links, longest wins (AC-10.2). `foldChar` = NFC + Latin lowercase per char (no length change, so offsets stay exact — ADR-3). Equal keys from two notes: exact title beats alias, then lexicographic path.

#### Test Examples as Interface Documentation

```typescript
describe("NoteCreator", () => {
  it("AC-2.8 a failed write rolls back the plan and leaves the vault unchanged", async () => {
    const app = makeApp(); const creator = makeCreator(app);
    app.vault.failNext("create", new Error("disk full"));
    const res = await creator.create(vocabRequest({ title: "食べる", reading: "たべる", kanji: ["食"] }), defaults);
    expect(res).toMatchObject({ ok: false, stage: "write" });
    expect(app.vault.files()).toEqual(app.vault.initialFiles());   // rollback trashed the kanji note
  });
});
describe("romaji", () => {
  it.each(GOLDEN)("AC-7.3 %s → %s", (kana, doubled, macron) => {
    expect(toRomaji(kana, { style: "doubled", sentence: false })).toEqual({ ok: true, value: doubled });
    expect(toRomaji(kana, { style: "macron", sentence: false })).toEqual({ ok: true, value: macron });
  });
});
```

## Runtime View

### Primary Flow

#### Primary Flow: Create a vocabulary note with kanji from a chapter
1. User clicks "Add vocab" in the chapter's `manabi-actions` block.
2. FormView opens in a new main-area tab (`navigation = false`) with spec `vocab`, context = chapter summary (locked), last vocab type pre-selected, title focused.
3. User types 食べる with an IME; `compositionend` → store sets `title`, facts `hasKanji = true` → reading field visible + required; dynamicFields offers "Create kanji note 食" (unchecked).
4. User types たべる → romaji derivation (sync) fills `taberu` (auto); translation derivations (debounced 400 ms) call TranslateAdapter for English and native; results apply only if the token is current and the field is not `user`.
5. Duplicate advisory check via `index.findByName(nk("食べる"), ["vocab"])` → none.
6. User ticks the kanji box and presses Cmd/Ctrl+Enter → `shouldSubmit` passes (not composing) → `submitting = true`.
7. NoteCreator builds the CreatePlan (template render for vocab and kanji, YAML parse/stringify), runs preflight against the live vault, writes folders → kanji note → vocab note, then applies patches.
8. Success → FormView detaches its leaf (draft gone), opens the vocab note per `openAfterCreate`, Notice lists created kanji notes. Index `changed` events re-render the chapter's `manabi-chapter-notes` block.

```mermaid
sequenceDiagram
    actor User
    participant FV as FormView
    participant FS as form store
    participant TA as TranslateAdapter
    participant IX as VaultIndex
    participant NC as NoteCreator
    participant TS as TemplateStore
    participant V as Vault

    User->>FV: Add vocab (chapter context)
    FV->>FS: init(vocab, ctx, lastType)
    User->>FV: 食べる / たべる (IME)
    FV->>FS: set(title), set(reading)
    FS->>FS: derive romaji (sync)
    FS->>TA: translate (debounced, token)
    TA-->>FS: {ok, value} → apply if token current and not user-edited
    FS->>IX: findByName (advisory duplicate)
    User->>FV: Cmd/Ctrl+Enter
    FV->>NC: create(request)
    NC->>TS: render(kanji), render(vocab)
    TS-->>NC: texts + warnings
    NC->>V: preflight (getAbstractFileByPath, NFC + casefold)
    NC->>V: createFolder* → create(kanji) → create(vocab)
    V-->>IX: metadataCache changed (debounced diff)
    NC-->>FV: {ok, files, warnings}
    FV->>FV: detach leaf, open note, Notice
```

### Error Handling

| Error type | Where | Behaviour |
|---|---|---|
| Invalid input (empty title, missing reading, not one kanji, bad code) | form store validators | Create disabled, message at the field (`role=alert`, `aria-describedby`); nothing written |
| Duplicate (title/alias/code/chapter number) | advisory in form, binding in preflight | "Open existing" / "Create anyway" (suffix ` 2`, ` 3` …); chapter number = warning |
| Translation unavailable/slow/failed | TranslateAdapter (8 s timeout) | Field stays empty with hint "Translation unavailable, enter manually"; Create stays enabled |
| Template YAML invalid / would produce invalid properties (type rules under Supporting types); also any other pre-write failure (unreadable template, throwing kind callback: code `template-yaml`, cause in `detail`) | TemplateStore.render before any write | No note; form shows template + error with "Open template" / "Use default once" |
| Unknown placeholder | TemplateStore.render | Note created, placeholder left as written, one Notice naming template + placeholder |
| Missing template | TemplateStore.resolve | Bundled default used, Notice offers "Restore template" |
| Path blocked by a file / write throws | NoteCreator execute | Rollback (trash what this plan created, remove empty folders it created); form stays open with input + error; if rollback is partial, `RollbackReport` modal lists leftovers with Open links |
| Path segment invalid (`..`, empty, absolute, from family/level/sub-folder/folder settings) | core/codes, FolderRoles | Error at the field or setting; nothing written |
| Edit conflict (managed field changed since open) | NoteEditor.save inside processFrontMatter | No write; Overwrite / Reload |
| `handsoff` note | NoteEditor.open and inside callback | Form read-only with explanation; no write ever |
| Flashcard line not found / ambiguous | NoteEditor (vault.process) maps `replaceCardLine`'s `{ok:false, reason}` to ErrorCode `card-not-found` / `card-ambiguous` | Body untouched; notice "Flashcard line not updated"; never a second card |
| View data invalid / referenced note missing | code-block renderer | Error or "Missing: <name>" inside that block only; rest of the note renders |
| Index not ready | form, views, side panel | "Loading index…"; duplicate check never claims "no duplicate" while building |
| data.json from a newer version | migrate() | Data kept untouched, Notice; settings read-only for unknown sections |
| Network | n/a | Manabi has none (CON-3) |

### Complex Logic

```
ALGORITHM: NoteCreator.create
INPUT: KindRequest (kind, values, context, companions), opts
OUTPUT: CreateResult
1. VALIDATE: store errors must be empty (UI guarantees; re-checked here)
2. PLAN (pure, no I/O except template reads):
   - for each companion then primary: path = FolderRoles.resolve(kind, values, ctx) / sanitise(filename) (allowDuplicate suffixes the primary only, and only on a real path collision; a companion collision aborts in preflight)
   - text = TemplateStore.render(...)  → any TemplateError aborts (stage "template"); an unreadable template or a throwing kind callback also aborts with stage "template", code `template-yaml`, cause in `detail`; an unknown kind id throws (caller bug)
   - companion values come from the request (kanji meanings prefetched by the form, T5.1); NoteCreator never calls Translate
   - folders = missing ancestors of all paths (parent → child)
   - patches = kind.hooks.afterCreate (e.g. book next_chapter)
3. PREFLIGHT (live vault, immediately before writing):
   - every target path: getAbstractFileByPath on NFC path; also compare NFC+casefold against siblings
   - collision → abort (stage "preflight"), no write
4. EXECUTE in order: folders, companion files, primary file; record created[]
5. PATCH: processFrontMatter per patch (skip handsoff or vanished targets; a failing patch keeps the created notes and adds a warning)
6. ON ERROR in 4: trash created files (fileManager.trashFile) in reverse, remove created folders if empty,
   never touch pre-existing items; return { ok:false, stage:"write", leftovers }
7. RETURN { ok:true, files, warnings }

ALGORITHM: Template status (per template id)
H_B = hash(bundled), C = hash(vault file), W = manifest.writtenHash, S = skippedHashes
hash = SHA-256 of canonical(text): NFC, CRLF→LF, strip leading BOM, strip exactly one trailing newline
missing                   if no file
default                   if C == W and H_B == W
update                    if C == W and H_B != W           → Update in place allowed
default (adopt W := C)    if C != W and C == H_B
modified                  otherwise; newerAvailable = H_B != W and H_B ∉ S
no manifest entry (W, S undefined) → modified, unless C == H_B → default (adopt W := C)
newerAvailable on update rows = H_B ∉ S (false once the bundled hash was skipped); false for default and missing
Update in place re-hashes inside vault.process; mismatch → abort, reclassify.
```

## Deployment View

### Single Application Deployment
- **Environment:** inside Obsidian desktop (Electron) and mobile (iOS/Android webview); release assets `main.js`, `manifest.json`, `styles.css` via the existing semantic-release workflow.
- **Configuration:** `manifest.json` `minAppVersion: 1.15.0`; `versions.json` entry per release; package.json peer `obsidian >=1.15.0`, devDependency `obsidian 1.14.4` pinned; new deps `wanakana 5.3.1` (bundled), devDeps `@codemirror/language`, `@lezer/common` (external at runtime), `yaml`, `fast-check`, `@vitest/coverage-v8` (3.2.x, matching vitest), `@stryker-mutator/core` + `@stryker-mutator/vitest-runner` (tests only). `versions.json` is written by `version-bump.mjs` at release time, never by hand.
- **Dependencies:** none at runtime besides Obsidian; optional plugins detected at call time.
- **Performance:** see Quality Requirements.

## Cross-Cutting Concepts

### Pattern Documentation

```yaml
- pattern: Declarative definitions + generic interpreter (NoteKind / FormSpec)
  relevance: CRITICAL
  why: "One implementation of validation, cancel, duplicate, IME and write rules for every type"
- pattern: Plan → preflight → ordered execute → compensating rollback
  relevance: HIGH
  why: "Multi-file creation without transactions (ADR-6)"
- pattern: Read model with diffed change events (VaultIndex)
  relevance: HIGH
  why: "Cheap views and linker on large vaults"
- pattern: Provenance-tracked fields (empty/auto/user) + request tokens
  relevance: HIGH
  why: "Auto values never overwrite user edits; stale async results are dropped"
```

### User Interface & UX

**Information Architecture:**
- Navigation: entry points = commands, one ribbon icon (type picker), folder context menu "New Manabi note here", editor selection menu, `manabi-actions` blocks, side panel actions, home view buttons.
- Content Organization: form tab = title row, main group, collapsible "More" (advanced) group, sticky action bar (Cancel / Create). Side panel = for the active Manabi note its actions, place (book › chapter › note), neighbours and related notes; then "New Manabi note…", "Continue with" (last chapter) and Recent (collapsed). No counts; counts are only on Home.
- User Flows: see Runtime View; first run and template updates below.

**Mockups (ADR-15):** `mockups/index.html` in the spec directory is the approved look for every surface and state below; the wireframe in this section is a summary of it.

**Design System:** Obsidian's own CSS variables and components (`Setting`, buttons, `mod-cta`), classes prefixed `mnb-`; callout CSS for `vocab`, `kanji`, `grammar`, `flashcard`, `bookref`, `description`, `ganbarou` ships in `styles.css`; no inline styles.

**Interaction Design:**
- State: one typed store per form; field flags from the store `source`, `visible`, `required`, `error` (with `severity`), `pending`; derived `canSubmit`. The FormView (T5.1) adds `locked` (context fields), `touched` (show errors after first edit), `needsDupAck` and `plannedPath` (sanitised filename preview, AC-2.5); the core store does not hold them.
- Feedback: auto-filled fields carry an "automatic" badge; spinner on pending translation (never blocks); errors inline; Notices for completion and template warnings.
- Accessibility: Tab order = visual order; Cmd/Ctrl+Enter submits from any field; Esc cancels; segmented controls with arrow keys; `aria-describedby` for errors; touch targets ≥ 44 px on mobile (`.is-mobile`).
- Keyboard (`keyAction` in core/form/submit-guard): plain Enter in a single-line field (not composing) never submits; it returns `next` and the view moves focus to the next visible field (from the title that is the reading field when visible). In a textarea plain Enter inserts a newline (`none`). Only Cmd/Ctrl+Enter submits (`submit`); the primary "Create ⌘↵" button stays visible as the explicit submit. Field-local Enter actions stay with the view's widget and take precedence (e.g. the tag picker's "create new tag" row).
- Advanced ("More") group, collapsed on mobile: vocab — description, flashcard toggle + preview; kanji — strokes, JLPT, flashcard toggle + preview; grammar — pattern, JLPT; collection, note, book, chapter, exercise — description. The "Saved as" line is always visible.
- Kana assist: WHERE `romaji.kanaAssist` is on, Latin letters typed into a reading field are converted to kana as typed (`kanaAssist` in core/romaji, wanakana IME mode), skipped while composing; off by default. In IME mode ん before a vowel needs `nn` (`kinnenn` → きんえん; `konnichiha` gives こんいちは, こんにちは needs `konnnichiha`); the setting description says so.
- Index not ready: forms, views and the side panel show "Loading index…"; the duplicate check reports nothing (never "no duplicate") until the index is ready.

```
┌ 新しい語彙 — New vocab ─────────────────────── [tab] ┐
│ Context: GenSV1C01 - あいさつ  🔒                      │
│ Type   [Verb][Noun][Adjective][Adverb][Other]          │
│ Word   [食べる                       ]                 │
│ Reading[たべる                       ]  required        │
│ Romaji [taberu                ] auto                    │
│ English[to eat                ] auto ⟳                  │
│ Native [essen                 ] auto                    │
│ Verb class (Ichidan (ru-verb) ▾)                        │
│ ☐ Create kanji note 食                                  │
│ ▸ More (description, flashcard toggle + preview)         │
│ Saved as: 語彙 - ごい (Vocabulary)/食べる.md             │
├────────────────────────────────────────────────────────┤
│                         [Cancel]  [Create ⌘↵]          │
└────────────────────────────────────────────────────────┘
```

```mermaid
stateDiagram-v2
  [*] --> Editing: open(spec, ctx, prefill | restored draft)
  Editing --> Invalid: errors()
  Invalid --> Editing: fixed
  Editing --> DuplicateFound: dup and not acknowledged
  DuplicateFound --> Editing: title changed / Create anyway
  DuplicateFound --> Done: Open existing
  Editing --> Submitting: submit, valid, not composing
  Submitting --> TemplateError: render failed
  TemplateError --> Editing: Use default once / Open template
  Submitting --> WriteFailed: write failed (rolled back)
  WriteFailed --> Submitting: retry
  WriteFailed --> Editing: edit
  Submitting --> Done: ok
  Editing --> Cancelled: Esc / Cancel / close tab
  Invalid --> Cancelled
  DuplicateFound --> Cancelled
  TemplateError --> Cancelled
  WriteFailed --> Cancelled
  Done --> [*]
  Cancelled --> [*]
```
Cancel is disabled during `Submitting`. Translation runs as a parallel region per language: Idle → Pending (seq++) → Arrived (applied if seq current and source ≠ user) | Stale (dropped) | Failed (hint). Edit mode adds `Conflict` (Overwrite / Reload / Back) on save.

**First run** (`initState`): on `onLayoutReady` (and `onUserEnable`), if `never`: vault without markdown files → "Set up Manabi" modal (Initialize / Choose folder names first / Not now); else one Notice. "Choose folder names first" switches the modal to a folder-names step (one field per role, pre-filled with the defaults, validated per segment); Continue saves the settings and goes on to the preview. `dismissed` is persisted the moment either is shown. Initialize → `InitPreview` (Create / Already exists / Conflict, from pure `planInit`) → Apply → `InitReport` (created / kept / conflict counts) → `done`: `initState` becomes `done` whenever apply finishes with no failure (also 0 creates, all kept, conflicts only); a failure leaves it unchanged so a re-run can complete; no rollback. Re-run is idempotent ("Nothing to do").

### System-Wide Patterns
- **Security:** no innerHTML/outerHTML/insertAdjacentHTML (lint + repo test); DOM built with `createEl`/`setText`; links as `a.internal-link[data-href]`; YAML only via parse → substitute leaves → stringify; template engine has no eval and uses own-property lookups; filenames sanitised (`\ / : * ? " < > | # ^ [ ]`, control chars, leading `.`, trailing dot/space, reserved names, ≤ 200 UTF-16 units without splitting surrogates); user-derived path segments (family, level, sub-folder, folder settings) sanitised per segment, `..`/empty/absolute segments rejected; slug = NFC, lowercase, whitespace → `-`, characters `# / \ : * ? " < > | ^ [ ]` removed; tag root = one tag segment without spaces, `#` or `/`.
- **Error Handling:** typed `ManabiError { code, message, detail? }`; services return result unions, UI maps codes to messages; per-block error boundaries in views; console limited to `console.debug` (dev) / `warn` / `error`.
- **Performance:** index time-sliced (8 ms budget, `setTimeout(0)` yield), frontmatter from `metadataCache` only (no `vault.read`); diffed 250 ms debounced change events; views re-render only when affected and when attached; lists capped at 100 rows + "Show more"; linker scans `visibleRanges` only, trie patched per note.
- **i18n/L10n:** UI in English, sentence case; Japanese default folder names; no localisation framework in v1.
- **Unicode:** stored names and values NFC; matching keys `nk(s) = s.normalize("NFC").trim()` + Latin lowercase; folder comparisons NFC on both sides; matching keys get no NFKC and no kana-script folding (ADR-3). Exception: romaji input is NFKC-folded before conversion (ADR-12); stored values are not changed by it.
- **Imports:** relative imports inside `src/` (vitest does not resolve the tsconfig `baseUrl`). `src/core` imports neither `obsidian` nor (relative) `kinds/`, `services/`, `ui/` or `adapters/`; both rules are lint-enforced.
- **Result shape:** pure functions that can fail for an expected reason return `{ ok: true; value } | { ok: false; reason }` (romaji, codes, sanitiser, tag root, card replace); a throw is reserved for caller bugs (e.g. `replaceCardLine` with a multi-line `newLine`). Side effects and policies are injected as ports: `schedule` (form-store timers), `classify` (index store), property `rules` (template engine), `yaml`.
- **Lifecycle:** everything via `register*`; no module-level mutable state (hot reload); index build has a `cancelled` flag checked after each slice; debouncers cancelled in `onunload`; leaves are not detached in `onunload`; popout-safe `el.doc`/`el.win`.
- **Logging/Auditing:** none beyond dev `console.debug`; no telemetry.

## Architecture Decisions

- [x] ADR-1 Code structure: declarative NoteKind/FormSpec definitions interpreted by generic services over a pure-TS core.
  - Rationale: one place for validation, cancel, duplicate, IME and write rules; the source vault's bugs came from nine hand-written flows.
  - Trade-offs: generic form needs hooks (`dynamicFields`, `companions`, `afterCreate`, `onChange`) for vocab/chapter specifics.
  - User confirmed: 2026-11-07

- [x] ADR-2 UI rendering: vanilla Obsidian DOM + small typed form store; no Svelte/Preact.
  - Rationale: zero runtime dependency, native look and mobile CSS, mockable with the existing Setting mock.
  - Trade-offs: more manual re-render code; discipline to update per field.
  - User confirmed: 2026-11-07

- [x] ADR-3 Read model: plugin-owned VaultIndex (time-sliced build, incremental changed/deleted/rename, diffed debounced events), notes identified by kind tags, matching keys NFC + Latin lowercase (no NFKC for matching keys; romaji input is NFKC-folded, see ADR-12).
  - Rationale: required by the linker anyway; makes views cheap; NFC keeps linker offsets exact.
  - Trade-offs: full-/half-width variants (ｶﾀｶﾅ vs カタカナ) are not treated as equal.
  - User confirmed: 2026-11-07 (structure); normalisation 2026-11-07

- [x] ADR-4 Linker rendering: character trie, longest match; Live Preview via CM6 ViewPlugin with `Decoration.replace` widgets rendering `a.internal-link` (visible ranges only, never on cursor lines, excluded syntax nodes, frontmatter, own note, excluded folders), reconfigured through a facet + `workspace.updateOptions()`; Reading view via post-processor over text nodes; `linker.enabled = null` means auto-off while Virtual Linker is enabled. Excluded folders, the templates folder and `*.new.md` are neither link sources nor link targets. Hover and click inside widgets are left to Obsidian's native `a.internal-link` delegation (verified live on 1.15.0, 2026-11-12: the fallback `hover-link` doubled Obsidian's); the fallback stays as the opt-in `fallbackEvents` option, and the widget's mousedown still keeps the cursor off the line.
  - Rationale: trie confirmed; replace widgets are proven by Virtual Linker and get native hover/click delegation; facet + updateOptions is the documented reconfigure path.
  - Trade-offs: syntax-node names beyond Virtual Linker's eight are unverified (dev command dumps them); hover delegation inside widgets needs a smoke test, fallback is a `hover-link` trigger.
  - User confirmed: 2026-11-07

- [x] ADR-5 Templates: own `{{x}}` / `{{#if x}}…{{/if}}` engine; frontmatter produced by `parseYaml` → leaf substitution → system-key injection → `stringifyYaml`; body by text substitution; help header is an HTML comment stripped on create; own-property lookups only.
  - Rationale: engine confirmed; structured YAML makes injection impossible and keeps typed values (aliases stay lists).
  - Trade-offs: user formatting/comments inside template frontmatter are not preserved in created notes.
  - User confirmed: 2026-11-07

- [x] ADR-6 Multi-file creation: pure CreatePlan → live preflight → ordered execute (folders, companions such as kanji notes, primary last) → compensating rollback via `fileManager.trashFile` of what this plan created.
  - Rationale: Vault has no transactions; primary-last means a failed rollback leaves only valid leaf notes; trash respects the user's deletion setting.
  - Trade-offs: no write-ahead journal — if Obsidian is killed mid-plan, valid orphan notes may remain.
  - User confirmed: 2026-11-07

- [x] ADR-7 Edit safety: all frontmatter edits in one `processFrontMatter` callback that compares form-managed fields with the baseline taken at open (conflict → Overwrite/Reload); `handsoff` checked at open and inside the callback; flashcard line rewritten via `vault.process` preserving `<!--SR:…-->`.
  - Rationale: field diff is exact and atomic; mtime/whole-file hashes give false conflicts on unrelated body edits or Sync touches.
  - Trade-offs: a change to an unmanaged field is not reported (by design).
  - User confirmed: 2026-11-07

- [x] ADR-8 Template update detection: SHA-256 over canonical text (NFC, CRLF→LF, no BOM, one trailing newline stripped); missing manifest entry = modified unless the file hash equals the bundled hash (then adopted as default); in-place update re-verifies inside `vault.process`.
  - Rationale: safety bias — doubt means modified, never overwrite.
  - Trade-offs: a template whose manifest was lost cannot be auto-updated (user saves `.new.md` instead).
  - User confirmed: 2026-11-07

- [x] ADR-9 Form drafts persist in the FormView's view state (debounced `requestSaveLayout`); restore validates version, kind and target; Create/Cancel detaches the leaf.
  - Rationale: mobile OSes kill Obsidian in the background; "input kept" must survive that.
  - Trade-offs: draft text lives in `workspace.json` until the form is closed.
  - User confirmed: 2026-11-07

- [x] ADR-10 Settings: `getSettingDefinitions()` only, `minAppVersion` 1.15.0; `HeaderSection` becomes a render item; dotted keys via overridden get/setControlValue.
  - Rationale: searchable settings (AC-17.5), group search and page status for the templates page.
  - Trade-offs: Obsidian < 1.15.0 unsupported.
  - User confirmed: 2026-11-07

- [x] ADR-11 Note schema: all Manabi tags under one configurable root (default `manabi`: `R/vocab/<type>`, `R/kanji`, `R/grammar`, `R/collection[/code]`, `R/book[/code]`, `R/chapter[/code]`, `R/exercise`, `R/note[/sub]`); short language-neutral snake_case properties (`reading`, `kanji_form`, `romaji`, `meaning_en`, `meaning_native`, `verb_class`, `forms_*`, `book_code`, `chapter_code`, …); other plugins' tags unchanged; file name = title as typed; schemaVersion + migration for future fields; user-added template properties always kept.
  - Rationale: user decision — one namespace, room for other languages, a sensible default that can grow while learning. Supersedes the 2026-11-06 "keep existing schema" decision; the author's vault is mapped by the one-off migration script.
  - Trade-offs: changing the tag root later does not rewrite notes (warned in settings); the migration script must map every old name.
  - User confirmed: 2026-11-07

- [x] ADR-12 Romaji: wanakana 5.3.1 (pinned, bundled) + Revised-Hepburn post-processor: ん' only before vowel/y, づ→zu, ぢ→ji, trailing っ → `'`, ヴ fixes, particles は/へ/を → wa/e/o only as whole tokens in sentences, fixed-greeting list (こんにちは → konnichiwa, こんばんは → konbanwa), doubled vowels default, macrons optional. Romaji input is NFKC-folded first (half-width ｶﾀｶﾅ → カタカナ; ADR-3's no-NFKC rule covers matching keys only); an iteration mark with nothing to repeat yields `{ok:false, reason:"unsupported"}`. Kana assist (`kanaAssist`) uses wanakana IME mode, so ん before a vowel is typed `nn`.
  - Rationale: user decision; no character is ever dropped.
  - Trade-offs: the greeting list is small and hand-maintained.
  - User confirmed: 2026-11-07

- [x] ADR-13 Integrations: one `PluginShim` (lazy lookup per call, type guards) is the only code touching `app.plugins`; Translate called with an 8 s timeout and never `detect()`; Spaced Repetition settings read with fallbacks; zero network enforced by lint (`fetch`, `XMLHttpRequest`, `WebSocket`, `requestUrl` forbidden) and a CI scan of `main.js`.
  - Rationale: CON-3/CON-4; plugins can be toggled at runtime; unmaintained Translate must never break creation.
  - Trade-offs: undocumented runtime paths (`plugins.translate.api`, SR `data.settings`) can drift; fallbacks cover it.
  - User confirmed: 2026-11-07

- [x] ADR-14 Test strategy: pure core/kinds unit tests (node env); services and UI against a behavioural FakeVault/mock (real events, create throws on existing paths, injectable failures) — never mocking core/kinds/index; a CDP-driven live harness for linker, layout, settings search and IME smoke; manual device checklist for IME/mobile; `test/traceability.test.ts` enforcing one test or manual record per AC.
  - Rationale: 40 ACs are pure, 66 need the Obsidian surface, 4 need real Obsidian, 3 need devices.
  - Trade-offs: the live harness is its own plan task; without it the linker ACs are manual-only.
  - User confirmed: 2026-11-07

- [x] ADR-15 UI mockups are the visual contract: every UI surface and state is drawn in the clickable prototype `docs/XDD/specs/001-manabi-core/mockups/index.html` (desktop/mobile, light/dark, AC ids per state) and approved by the user before Phase 5; implementation follows the mockup; a deviation needs the mockup updated and re-approved first; Phase 7 compares live screenshots of each surface with its mockup.
  - Rationale: user decision; layout and wording are hard to judge from text alone.
  - Trade-offs: mockups must be kept in sync with design changes.
  - User confirmed: 2026-11-07

## Quality Requirements

- **Performance** (indicators: `npm run test:perf` warns on a miss; only `npm run test:perf:strict` (`PERF_STRICT=1`, quiet machine, on request) fails; README 2026-11-11)
  - Index build for 20k notes: no slice > 16 ms (budget 8 ms); total < 1.5 s desktop, < 5 s mid-range phone; zero `vault.read` during build.
  - Incremental update of one note (index + trie patch) < 5 ms; a burst of 500 changes yields one change event and at most one render per affected view.
  - Memory: note summaries ≤ 400 B average (≤ 8 MB at 20k); linker structure < 20 MB at 100k keys.
  - Live Preview linker update ≤ 4 ms desktop / 8 ms mobile per 50-line viewport; linker off above 500 KB per note, with a notice once per note and session (decision 2026-11-11).
  - Side panel opens < 100 ms with 20k notes once the index is ready; no list renders > 100 rows initially.
  - Translation never delays Create; timeout 8 s.
- **Usability**
  - Vocab note with kanji created in ≤ 30 s including review (PRD KPI, manual timing on 10 words).
  - Enter during IME composition never submits (unit fixtures for Chromium, Safari/iOS, Android Gboard; one physical iOS and Android device per release).
  - Touch targets ≥ 44 px on mobile; Create/Cancel visible with the on-screen keyboard open.
- **Security / privacy**
  - 0 network APIs in source and bundle (lint + CI scan); only `adapters/PluginShim.ts` references `app.plugins`.
  - 0 innerHTML/outerHTML/insertAdjacentHTML; a title `<img src=x onerror=…>` renders as text everywhere.
  - ≥ 50 hostile strings round-trip through generated frontmatter with identical values and key set.
- **Reliability / data integrity**
  - Cancel or any failure before the first write: 0 vault changes. Fault injection at every write position of an ≤ 8-file plan leaves no plan artefacts or lists each leftover.
  - Double activation of Create executes exactly one plan.
  - Stale translation responses overwrite 0 fields.
  - 0 `processFrontMatter`/`vault.process` calls on `handsoff` notes; external managed-field changes are never silently lost.
  - `<!--SR:…-->` preserved byte for byte; never a second card line.
  - Modified templates are never overwritten (incl. missing manifest entry and change-during-update race).
  - Install/enable with no user action: 0 vault writes.
  - Unload/reload leaves 0 listeners, intervals or editor extensions; unload during index build stops within one slice.
- **Test gates**
  - Coverage (aggregate per glob, no per-file thresholds): `src/core/**` ≥ 95 % lines / 90 % branches (one gate; it includes the index store, linker trie/matcher and form store); `kinds/**` ≥ 90 / 85; services and adapters ≥ 80 / 70; UI ≥ 60 % lines; `main.ts` excluded.
  - Mutation score (Stryker, end-of-phase gate): `core/**` ≥ 85 % (`stryker.core.config.mjs`, `npm run test:mutation:core`); romaji, codes, aliases, flashcard, template engine ≥ 90 % (`stryker.modules.config.mjs`, `npm run test:mutation:modules`); `kinds/**` ≥ 80 %.
  - Traceability test passes for all 115 ACs.

## Acceptance Criteria

EARS criteria per PRD acceptance criterion (AC-N.k = Feature N, bullet k). Owner in brackets.

**F1 Initialisation [Initializer]**
- [ ] AC-1.1 WHEN the workspace is ready AND `initState` is `never` AND the vault has no markdown files, THE SYSTEM SHALL open the "Set up Manabi" modal once with Initialize / Choose folder names first / Not now.
- [ ] AC-1.2 WHEN the workspace is ready AND `initState` is `never` AND markdown files exist, THE SYSTEM SHALL show one Notice offering initialisation and open no modal.
- [ ] AC-1.3 WHEN the modal or notice is shown, THE SYSTEM SHALL persist `initState = dismissed` immediately AND keep the `initialize-vault` command and the settings action available.
- [ ] AC-1.4 WHEN initialisation starts, THE SYSTEM SHALL show the `planInit` preview (create / keep / conflict) with Back / Cancel / Create before any write; folder-name fields use a folder suggester (existing folders, new path allowed).
- [ ] AC-1.5 WHEN initialisation applies, THE SYSTEM SHALL create only missing items, change no existing file, and report created / kept / conflict counts.
- [ ] AC-1.6 IF the plan is empty, THEN THE SYSTEM SHALL report "Nothing to do" and write nothing.
- [ ] AC-1.7 THE SYSTEM SHALL perform 0 vault writes on load, enable and layout-ready without a user action.

**F2 Shared creation [FormView / NoteCreator / commands]**
- [ ] AC-2.1 WHEN a form opens, THE SYSTEM SHALL render all applicable fields of the spec in one view and focus the title.
- [ ] AC-2.2 THE SYSTEM SHALL open forms in a main-area tab with `navigation = false` so opening other notes never replaces the form, and keep the draft in view state.
- [ ] AC-2.3 WHEN the user presses Esc or Cancel (not submitting), THE SYSTEM SHALL close the form and perform 0 vault writes.
- [ ] AC-2.4 IF the title is empty or whitespace, THEN THE SYSTEM SHALL disable Create and show "Title is required" at the field.
- [ ] AC-2.5 WHILE the title contains characters not allowed in file names or links, THE SYSTEM SHALL show the sanitised save name.
- [ ] AC-2.6 IF `findByName` finds a same-kind note by title or alias, THEN THE SYSTEM SHALL offer "Open existing" and "Create anyway", the latter saving with suffix ` 2`, ` 3` ….
- [ ] AC-2.7 WHEN a form is opened with a book/chapter context, THE SYSTEM SHALL pre-fill and lock it and add the context tags `R/book/<code>` / `R/chapter/<code>`.
- [ ] AC-2.8 IF writing fails, THEN THE SYSTEM SHALL roll back the plan, keep the form open with all input and show the error.
- [ ] AC-2.9 WHEN a note is created, THE SYSTEM SHALL place it in the folder of its role and open it per `openAfterCreate`.
- [ ] AC-2.10 THE SYSTEM SHALL register one command per kind plus `new-any`, none with a default hotkey.
- [ ] AC-2.11 WHEN the user right-clicks a folder, THE SYSTEM SHALL offer "New Manabi note here" opening the type picker with the folder's role pre-selected.

**F3 Vocab [kinds/vocab]**
- [ ] AC-3.1 THE SYSTEM SHALL offer Verb / Noun / Adjective / Adverb / Other and pre-select `ui.lastVocabType`.
- [ ] AC-3.2 WHILE the title contains a kanji, THE SYSTEM SHALL show a required `reading` field, move focus there on Enter in the title, and derive romaji from it.
- [ ] AC-3.3 WHILE the title is kana only, THE SYSTEM SHALL hide `reading`, set `reading = title` and derive romaji from the title.
- [ ] AC-3.4 WHERE type is Verb, THE SYSTEM SHALL offer `verb_class` Godan (u-verb) / Ichidan (ru-verb) / Irregular (suru/kuru) / Unknown, default Unknown (property omitted).
- [ ] AC-3.5 WHERE type is Adjective, THE SYSTEM SHALL offer `adjective_class` i / na.
- [ ] AC-3.6 WHILE the title contains kanji without a kanji note, THE SYSTEM SHALL show one unchecked "Create kanji note X" toggle per kanji and create checked ones as companions.
- [ ] AC-3.7 WHEN a vocab note is created, THE SYSTEM SHALL write the ADR-11 tags and properties, with `description` per Rule 3.

**F4 Kanji [kinds/kanji]**
- [ ] AC-4.1 IF the kanji field is not exactly one kanji character, THEN THE SYSTEM SHALL show "Enter exactly one kanji" and disable Create.
- [ ] AC-4.2 THE SYSTEM SHALL accept meaning, `on_readings` (katakana) and `kun_readings` (hiragana) as rows with optional example word and meaning, optional `strokes` and `jlpt`, show the on'yomi/kun'yomi explanation, and the default template SHALL place the readings before the first heading and render the rows as a readings table (`{{reading_rows}}`).
- [ ] AC-4.3 IF a kanji note for the character exists, THEN THE SYSTEM SHALL offer "Open existing".
- [ ] AC-4.4 WHEN kanji companions are created from the vocab form, THE SYSTEM SHALL create them without dialogs, with `meaning_en`/`meaning_native` pre-filled from a Translate suggestion for the single character when available (else empty; the form prefetches them while the user types and Create never waits), and list them in one Notice.

**F5 Grammar, collection, own notes [kinds/grammar, collection, note]**
- [ ] AC-5.1 THE SYSTEM SHALL accept title, description, optional `pattern` and `jlpt` and tag grammar notes `R/grammar`.
- [ ] AC-5.2 THE SYSTEM SHALL suggest `collection_code` from the title, require `^[a-z0-9-]+$` and uniqueness, and show duplicates at the field.
- [ ] AC-5.3 THE SYSTEM SHALL offer existing `R/note/<sub>` sub-tags in a combobox that also accepts new text.
- [ ] AC-5.4 WHEN an own note is created inside a sub-folder of the notes folder, THE SYSTEM SHALL add `R/note/<subfolder slug>`.

**F6 Books, chapters, exercises [kinds/book, chapter, exercise + core/codes]**
- [ ] AC-6.1 THE SYSTEM SHALL accept name, description, type (Study/Work/Utility), family and level, family/level as comboboxes allowing new text.
- [ ] AC-6.2 THE SYSTEM SHALL propose a unique book code immediately and, IF a manual code exists, show an error at the field without any loop.
- [ ] AC-6.3 THE SYSTEM SHALL preview the final title and folder from `bookFolderPattern`.
- [ ] AC-6.4 WHEN a chapter is created, THE SYSTEM SHALL default the number to max existing + 1 (or `next_chapter`), preview `<BOOKCODE>C<NN> - <title>` and afterwards set `next_chapter` = max + 1.
- [ ] AC-6.5 IF the chapter number exists in the book, THEN THE SYSTEM SHALL warn and offer "Create anyway".
- [ ] AC-6.6 THE SYSTEM SHALL list only chapters of the chosen book for exercises and tag exercises with book and chapter tags.
- [ ] AC-6.7 WHEN a chapter or exercise is created, THE SYSTEM SHALL copy every book property whose name starts with one of `copyBookProperties`.

**F7 Romaji [core/romaji, form store]**
- [ ] AC-7.1 THE SYSTEM SHALL produce doubled-vowel romaji by default (とうきょう → toukyou, コーヒー → koohii).
- [ ] AC-7.2 WHERE style is macron, THE SYSTEM SHALL produce macrons (tōkyō, kōhī).
- [ ] AC-7.3 THE SYSTEM SHALL romanise っ, ん before vowel/y, katakana extensions and ヴ per ADR-12 and drop or pass through no kana (golden table + property tests).
- [ ] AC-7.4 WHEN romanising an example sentence, THE SYSTEM SHALL write particles は / へ / を as wa / e / o.
- [ ] AC-7.5 IF the user edited romaji, THEN THE SYSTEM SHALL never replace it automatically (before or after creation).
- [ ] AC-7.6 WHERE romaji is disabled, THE SYSTEM SHALL hide romaji fields and generate no value.
- [ ] AC-7.7 WHILE romaji is disabled, THE SYSTEM SHALL keep and display existing `romaji` values in views and edit forms.
- [ ] AC-7.8 WHEN romaji is re-enabled, THE SYSTEM SHALL not backfill notes.

**F8 Translation [TranslateAdapter, form store]**
- [ ] AC-8.1 WHERE the Translate plugin is available, THE SYSTEM SHALL suggest `meaning_en` / `meaning_native` marked automatic and editable.
- [ ] AC-8.2 IF a translation field is `user`, THEN THE SYSTEM SHALL discard later suggestions for it.
- [ ] AC-8.3 IF Translate is missing, disabled, failing or slower than 8 s, THEN THE SYSTEM SHALL leave the field empty with a hint and never block or delay Create.
- [ ] AC-8.4 THE SYSTEM SHALL itself perform no network request (lint + bundle scan + `requestUrl` spy).
- [ ] AC-8.5 WHERE English or native translation is disabled, THE SYSTEM SHALL hide that field.

**F9 Flashcards [core/flashcard, SrSettings]**
- [ ] AC-9.1 WHERE flashcards are enabled, WHEN a vocab or kanji note is created, THE SYSTEM SHALL write exactly one line `<front><sep><back>` with the direction separator and show a preview in the form.
- [ ] AC-9.2 THE SYSTEM SHALL use Spaced Repetition's separators and first flashcard tag when readable, else `:::` / `:=:` / `ankikaado`.
- [ ] AC-9.3 THE SYSTEM SHALL ship templates and generate notes containing no other line matching SR's single-line, multi-line or cloze patterns.
- [ ] AC-9.4 WHEN Manabi rewrites a card line, THE SYSTEM SHALL keep its `<!--SR:…-->` suffix unchanged.
- [ ] AC-9.5 WHILE the card's back (description) is empty, THE SYSTEM SHALL write no card line and no flashcard tag at create and say so in the form preview; WHEN an edit save fills the back of a note without a card line, THE SYSTEM SHALL add the line (below `## Flashcard`, else at the end under a new heading) and the tag. On every edit save the flashcard tag is added when the body has the card line after the save (Spaced Repetition reads only tagged notes) and never removed (the user's own cards in other formats, multi-line `?` or cloze, may rely on it): emptying the description leaves line and tag as they are. A note with a card line Manabi cannot match never gets a second one.

**F10 Linking [Linker, core/aliases, NoteEditor]**
- [ ] AC-10.1 WHERE linking is enabled, THE SYSTEM SHALL render titles and aliases of vocab/kanji/grammar notes as links in Live Preview and Reading view without changing the file.
- [ ] AC-10.2 THE SYSTEM SHALL match inside words and choose the longest match on overlap.
- [ ] AC-10.3 THE SYSTEM SHALL not link inside the target note itself, existing links, code, frontmatter/properties or lines holding a cursor.
- [ ] AC-10.4 THE SYSTEM SHALL show the page preview on hover and open the note on click like a normal internal link.
- [ ] AC-10.5 IF linking is off, the note is in an excluded folder or the note is larger than 500 KB, THEN THE SYSTEM SHALL render no automatic links; notes in excluded folders SHALL NOT be link targets; for a note larger than 500 KB THE SYSTEM SHALL show a notice once per note and session.
- [ ] AC-10.6 WHILE Virtual Linker is enabled AND `linker.enabled` is `null`, THE SYSTEM SHALL keep its linker off and explain why in settings; IF the user sets it on while Virtual Linker is enabled, THEN THE SYSTEM SHALL link and show a double-linking warning.
- [ ] AC-10.7 WHEN a vocab, kanji or grammar note is created, THE SYSTEM SHALL add `linker-include`.
- [ ] AC-10.8 WHEN forms, readings or `kanji_form` change, THE SYSTEM SHALL update `aliases` = (aliases − old contributed) ∪ new contributed, deduplicated (NFC).
- [ ] AC-10.9 IF a note is tagged `handsoff`, THEN THE SYSTEM SHALL never write to it.

**F11 Editing vocabulary [NoteEditor, kinds/vocab]**
- [ ] AC-11.1 WHEN "Edit vocab" runs or Edit is clicked in `manabi-vocab`, THE SYSTEM SHALL open the vocab spec in edit mode with current values.
- [ ] AC-11.2 THE SYSTEM SHALL show 6 verb forms for verbs, 9 adjective forms for adjectives, each labelled with English expression + Japanese form name or pattern (labels as in the mockup), and no forms group otherwise.
- [ ] AC-11.3 THE SYSTEM SHALL accept comma-separated variants in each form field.
- [ ] AC-11.4 WHEN saving, THE SYSTEM SHALL change only the note's frontmatter and, when the title changed, its file name (links updated; a name collision writes nothing), plus the card line whenever the card's front or back changed (no toggle; review data kept, AC-9.4; a missing line is added per AC-9.5; an emptied back leaves the line as it is).
- [ ] AC-11.5 WHEN the vocab type changes, THE SYSTEM SHALL swap the kind tag and ask in a banner inside the form (not a dialog) whether to keep forms that no longer apply.
- [ ] AC-11.6 IF a managed field changed since the form opened, THEN THE SYSTEM SHALL not write and offer Overwrite / Reload in a banner inside the form.
- [ ] AC-11.7 WHEN the edit form opens, THE SYSTEM SHALL treat a stored value of a field marked `followInEdit` (the description copied from the preferred meaning, Rule 3) that equals its derivation from the stored values as derived, so it follows its source like on create; a value that differs stays the user's. Codes and numbers are never re-derived in edit mode.

**F12 Example sentences [kinds/sentence-form, NoteEditor]**
- [ ] AC-12.1 WHEN "Add example sentence" runs, THE SYSTEM SHALL open the sentence form pre-filled with the selection, with native/English (suggested) and romaji, all editable.
- [ ] AC-12.2 WHEN confirmed, THE SYSTEM SHALL replace the selection with the lines (the Japanese line is the selected text verbatim) or, with no selection, insert them on their own lines at the cursor, in `sentenceOrder` with configured icons, including the reading line when a reading was entered and "Insert reading line" is ticked; the reading line uses the fixed icon あ (`Settings.icons` has no reading entry).
- [ ] AC-12.3 IF the sentence contains kanji, THEN THE SYSTEM SHALL not romanise it and ask for an optional kana reading.

**F13 Views [ui/views, VaultIndex]**
- [ ] AC-13.1 THE SYSTEM SHALL render the eight `manabi-*` blocks from the index and re-render them after affected changes without reopening the note; `manabi-collection` lists the collection's notes in a collection note and the book's collections with their note counts in a book note.
- [ ] AC-13.2 IF a view has no data, THEN THE SYSTEM SHALL show an empty state with the matching action button.
- [ ] AC-13.3 IF a referenced note is missing, THEN THE SYSTEM SHALL name it and render the rest.
- [ ] AC-13.4 IF a view fails to render, THEN THE SYSTEM SHALL show the error inside that block only.
- [ ] AC-13.5 THE SYSTEM SHALL match notes to books, chapters and collections by exact tag/code only.
- [ ] AC-13.6 THE SYSTEM SHALL render `manabi-actions` with book actions (chapter, collection, note, vocab) or chapter actions (vocab, grammar, exercise, collection, note).

**F14 Home and side panel [core/overview, ui/views/Home, SidePanelView]**
- [ ] AC-14.1 THE SYSTEM SHALL show counts for each of the 8 kinds (vocab, kanji, grammar, collections, books, chapters, exercises, notes), recently modified study notes (newest first, ≤ 10) and the last chapter (chapter tag of the most recently modified study note that has a chapter tag; a newer untagged note does not blank it).
- [ ] AC-14.2 IF no Manabi note exists, THEN THE SYSTEM SHALL show the welcome with "Create your first vocab", "Add a book" and a "Need more information?" link to the guide (README on GitHub, opened in the browser), hidden once one exists.
- [ ] AC-14.3 IF `initState` is not `done`, THEN THE SYSTEM SHALL offer "Initialize vault" in the home view.
- [ ] AC-14.4 WHEN the side panel opens, THE SYSTEM SHALL show, for an active Manabi note, its actions first, then its place (book › chapter › note) and direct neighbours (previous/next by `chapter_no` or by order inside the chapter, related kanji/collections); then "Continue with" and a recent-notes list collapsed by default; no counts (those stay on the home view).

**F15 Templates [TemplateStore]**
- [ ] AC-15.1 THE SYSTEM SHALL use the vault template if present, else the bundled default with a Notice offering restore.
- [ ] AC-15.2 THE SYSTEM SHALL include a generated help comment listing placeholders and auto-added properties in each template and strip it from created notes.
- [ ] AC-15.3 IF a template contains an unknown placeholder, THEN THE SYSTEM SHALL create the note with it left as written and name template and placeholder in a Notice.
- [ ] AC-15.4 IF the template would produce invalid frontmatter (YAML error or a property type rule violation), THEN THE SYSTEM SHALL create nothing and offer "Open template" / "Use default once".
- [ ] AC-15.5 THE SYSTEM SHALL inject required system keys (kind tag, codes, links) even if the template removed them.
- [ ] AC-15.6 WHEN "Validate templates" runs, THE SYSTEM SHALL report each template OK or with problems and create nothing.
- [ ] AC-15.7 THE SYSTEM SHALL list every template in settings with status default / modified / update available / missing and an Open action.

**F16 Template updates [TemplateStore]**
- [ ] AC-16.1 WHERE template notices are on, THE SYSTEM SHALL show at most one notice per plugin version when an update is available.
- [ ] AC-16.2 IF a template's canonical hash equals its written hash AND a newer default exists, THEN THE SYSTEM SHALL replace it in place on Update.
- [ ] AC-16.3 IF a template was modified, THEN THE SYSTEM SHALL never overwrite it and offer Save next to it (`.new.md`) / View differences / Skip, in a dialog listing every pending template (selectable) with a scrollable diff.
- [ ] AC-16.4 WHEN an update is skipped or the new default is saved next to the template, THE SYSTEM SHALL not offer the same bundled hash again; a newer bundled hash is offered.
- [ ] AC-16.5 IF a template is missing, THEN THE SYSTEM SHALL offer Restore in the update check.

**F17 Settings [ui/settings]**
- [ ] AC-17.1 THE SYSTEM SHALL provide the settings listed in `Settings` (including tag root, languages, romaji, translation, flashcards, linker, folders, book pattern, template folder (`folders.templates`), open behaviour, icons (text, emoji or a one-line image embed), sentence order, book properties copied to new chapters and exercises (by name prefix), notices, ribbon); tag root and template folder take effect after a reload.
- [ ] AC-17.2 THE SYSTEM SHALL state on language and translation settings that they apply to new notes only; the English toggle and both translation-suggestion toggles say "Applies to new notes; existing notes are not changed."
- [ ] AC-17.3 IF Translate is unavailable (not installed, or installed but not configured), THEN THE SYSTEM SHALL disable the translation settings with an explanation and a link to the Translate plugin's community page.
- [ ] AC-17.4 THE SYSTEM SHALL default folder names to the Japanese source-vault names, each renamable.
- [ ] AC-17.5 THE SYSTEM SHALL expose all settings through `getSettingDefinitions()` so Obsidian's settings search finds them.
- [ ] AC-17.6 THE SYSTEM SHALL use sentence case for all labels (lint).

**F18 IME, keyboard, mobile [ui/forms, core/form/submit-guard, core/text, FolderRoles]**
- [ ] AC-18.1 WHILE composing (or one tick after compositionend, or keyCode 229), THE SYSTEM SHALL not submit on Enter.
- [ ] AC-18.2 THE SYSTEM SHALL keep Tab order = visual order, submit on Cmd/Ctrl+Enter from any field or the Create button, move focus to the next field on plain Enter in a single-line field (never submit), and cancel on Esc.
- [ ] AC-18.3 WHILE on mobile, THE SYSTEM SHALL keep the action bar visible above the keyboard, collapse the advanced group and use ≥ 44 px targets.
- [ ] AC-18.4 THE SYSTEM SHALL use no Node APIs or lookbehind so every feature runs on desktop and mobile.
- [ ] AC-18.5 THE SYSTEM SHALL compare folder and file names after NFC normalisation on both sides.

**F19–F22 [commands, FolderRoles, TemplateStore]**
- [ ] AC-19.1 WHEN text is selected and "Create vocab from selection" runs, THE SYSTEM SHALL open the vocab form with the selection as title.
- [ ] AC-19.2 WHILE the selection is exactly one kanji, THE SYSTEM SHALL also offer "Create kanji from selection".
- [ ] AC-20.1 WHEN a folder setting changes AND the old folder exists AND the new path is free, THE SYSTEM SHALL offer "Rename existing folder too" using `fileManager.renameFile`.
- [ ] AC-21.1 WHEN "Insert placeholder" runs in a template, THE SYSTEM SHALL list that kind's placeholders and insert the chosen one at the cursor.
- [ ] AC-22.1 WHERE the ribbon setting is on, THE SYSTEM SHALL show one ribbon icon opening the type picker; otherwise none.

## Risks and Technical Debt

### Known Technical Issues
- Resolved in Phase 1 (T1.1–T1.3): `minAppVersion` 1.15.0; scaffold settings tab is declarative (`display()` removed); vitest imports `.md`; behavioural Obsidian fake in `test/__mocks__/obsidian/` and `test/helpers/`; `@codemirror/language`, `@lezer/common`, `wanakana` installed, `obsidian` pinned as devDependency. Still open: shallow settings merge in `main.ts` (replaced by `core/settings.ts` migrate in T2.2).
- Live harness (`test/live/`) does not exist; `vitest.live.config.ts` has timeouts but no driver.
- Source data is mixed (`コーヒー.md` has macron romaji `kōhi`; `next_chapter` stored as string): readers coerce, settings never rewrite values.

### Technical Debt
- `src/settings/` moves to `src/ui/settings/`; `exampleSetting` removed.
- `PRIVACY.md` and `SECURITY.md` are template text; PRIVACY.md must state "no hosts contacted; Translate delegation".

### Implementation Gotchas
- `Vault.create` / `createFolder` throw if the target exists; folders are created segment by segment tolerating "exists".
- `metadataCache.changed` does not fire on rename → handle `vault.rename`; never rebuild on `resolved` (fires after every modify); register vault `create` only after layout-ready.
- `metadataCache` `resolved` can fire before the plugin loads and then never again (empty or small vaults, live 1.15.0) → at layout-ready the index also starts when every Markdown file already has a cache entry (`cacheIsWarm`); it must not wait for `resolved` alone.
- `ctx.frontmatter` in code-block processors is stale in Live Preview → read `metadataCache.getFileCache`.
- `MarkdownRenderChild`s unload on every section re-render (cursor leaving a block) → subscriptions must be idempotent.
- `navigation = false` on FormView/SidePanelView, otherwise `getLeaf(false)` reuses the form tab.
- Deferred leaves (`isDeferred`) → check `leaf.view instanceof FormView` before reuse.
- `active-leaf-change` also fires for the side panel's own leaf and for FormView; `getActiveFile()` then returns the most recently active file (obsidian.d.ts), which may be a note the panel already dropped → the panel reads the newly active leaf's `MarkdownView.file` instead and keeps the last real note otherwise.
- Frontmatter links: `"[[" + fileToLinktext(file, source) + "]]"`, body links: `generateMarkdownLink`.
- `onUserEnable` may not fire for Sync-enabled plugins → fallback check in `onLayoutReady`.
- Safari/iOS fires the committing Enter after `compositionend` with `isComposing = false` → one-tick `justComposed` flag.
- Obsidian's keymap hands Mod+Enter to the active view's `Scope` before any DOM listener sees it (live 1.15.0) → `FormView.scope` registers Mod+Enter and routes it to `InputGuard.handleKey`, the same decision as the form-root keydown listener; a DOM listener alone never receives Mod+Enter. CDP cannot deliver Cmd+Enter on macOS, so a real Cmd+Enter after an IME commit stays a manual check (T7.5).
- Never commit NFD file names (git on macOS normalises); generate NFD in tests.
- Translate `canTranslate` may be a property or function; never call `detect()` (DeepL quota).
- SR runtime path `plugins['obsidian-spaced-repetition'].data.settings` is unverified → guards + fallbacks.
- `stringifyYaml` quoting of YAML-1.1 words (`no`, `null`, `~`) and numeric titles is unverified → pin with tests first.
- esbuild needs `charset: "utf8"` or bundled Japanese templates are `\u`-escaped (2–3× size).
- Templates folder and `*.new.md` must be excluded from the index and linker (they contain `{{…}}`).
- Linker frontmatter must come from the document start, not the viewport prefix: a viewport ending inside a long frontmatter block has no closing fence (`documentFrontmatter`).
- Every linker change would re-render every open Reading view; re-renders are coalesced (400 ms trailing timer).
- Reading view links per text node: a term split across inline formatting (`食<b>べ物</b>`) is not linked (by design).
- Unverified in real Obsidian until T7.3: code-block wrapper `block-language-*`, properties `.metadata-container`, `previewMode.rerender(true)` re-running post-processors, native hover/click delegation inside widgets, syntax-node names (dev command).
- Live Preview size check uses the saved file size (`file.stat.size`), not the editor content; a note edited past 500 KB keeps its links until saved.

## Glossary

### Domain Terms

| Term | Definition | Context |
|------|------------|---------|
| Kind | One of vocab, kanji, grammar, collection, note, book, chapter, exercise | NoteKind definitions, kind tags |
| Tag root (`R`) | Configurable first tag segment, default `manabi` | All Manabi tags |
| Context | Book or chapter a note is created from; locked in the form, inherited as tags | AC-2.7 |
| Companion | Extra note created in the same plan (kanji notes from the vocab form) | ADR-6 |
| Reading | Kana spelling of a word (`reading` property) | Romaji source |
| Kanji form | Kanji spelling, possibly added later (`kanji_form`) | Aliases, linker |
| Verb class | Godan (u-verb), Ichidan (ru-verb), Irregular (suru/kuru) | `verb_class` |
| Contributed aliases | Aliases Manabi derived from forms/readings, as opposed to hand-written ones | AC-10.8 |
| `handsoff` | Tag marking notes Manabi must never write to | AC-10.9 |
| Card line | Single Spaced Repetition line `front<sep>back` | F9 |

### Technical Terms

| Term | Definition | Context |
|------|------------|---------|
| VaultIndex | Plugin-owned in-memory read model of Manabi notes | ADR-3 |
| FormSpec / NoteKind | Declarative description of a form / note type | ADR-1 |
| Provenance | `empty` / `auto` / `user` flag per field | Auto values never overwrite user edits |
| CreatePlan | Pure description of folders/files/patches to write | ADR-6 |
| Canonical hash | SHA-256 over NFC, LF, BOM-less text without one trailing newline | ADR-8 |
| NFC / NFD | Unicode composed / decomposed forms (が vs か+゛) | Matching, paths |
| `nk()` | Matching key: NFC, trimmed, Latin lowercase | Index, linker |

### API/Interface Terms

| Term | Definition | Context |
|------|------------|---------|
| `manabi-*` block | Markdown code block rendered by Manabi | In-note views |
| View state | Data Obsidian stores per leaf in the workspace layout | Form drafts |
| Plugin shim | Typed, lazy access to `app.plugins` | Adapters |
| `getSettingDefinitions` | Obsidian 1.13 declarative settings API | ADR-10 |
