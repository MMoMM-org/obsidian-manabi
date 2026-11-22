---
title: "Spaced Repetition note review: review tags for Manabi notes"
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

- CON-1: Spaced Repetition (SR) stays optional and is read only through the shim (`src/adapters/SrSettings.ts`,
  spec 001 CON-4, ADR-13); Manabi never writes SR's settings.
- CON-2: Settings are declarative (`getSettingDefinitions`, minAppVersion 1.15.0); every stored leaf and control
  key is documented in `docs/configuration.md` (`test/docs/configuration.test.ts`).
- CON-3: `handsoff` notes are never changed (spec 001 AC-10.9); the command refuses them.
- CON-4: No schema version bump: `readSection` fills a new section's defaults (`src/core/settings.ts`).
- CON-5: Test titles use `RV-N.k`, never `AC-N.k` (the traceability gate reads spec 001 only).
- CON-6: Settings UI matches an approved mockup state before implementation (memory: UI mockups first).
- CON-7: Bundled templates (`tags: []`) and their hashes do not change.

## Implementation Context

### Required Context Sources

#### Documentation Context
```yaml
- doc: docs/XDD/specs/002-sr-note-review/requirements.md
  relevance: HIGH
  why: RV-1.1 … RV-5.2
- doc: docs/XDD/specs/001-manabi-core/solution.md
  relevance: MEDIUM
  why: flashcard tag design (AC-9.2, AC-9.5, ADR-13), handsoff (AC-10.9), settings model
- doc: docs/configuration.md
  relevance: HIGH
  why: new "Reviews" table, every key documented
- doc: scripts/README.md
  relevance: MEDIUM
  why: demo vault Spaced Repetition adaptation
# External
- url: https://github.com/st3v3nmw/obsidian-spaced-repetition/tree/1.15.4
  relevance: HIGH
  why: tagsToReview matching (sub-tags count into the entry's deck, case-sensitive, `#` required)
```

#### Code Context
```yaml
- file: src/core/settings.ts           # Settings type, defaultData, readSettings/section readers
  relevance: HIGH
- file: src/adapters/SrSettings.ts     # readSrSettings, firstTag, cardFormat, withCardTag
  relevance: HIGH
- file: src/core/schema.ts             # tag builders, chapterTag, tagCode, validateTagRoot, handsoff
  relevance: HIGH
- file: src/kinds/systemKeys.ts        # kindSystemKeys / contextSystemKeys (tags SystemKeys)
  relevance: HIGH
- file: src/services/NoteCreator.ts    # render(): systemKeys for the template
  relevance: HIGH
- file: src/services/NoteEditor.ts     # writeFrontmatter tag merge, alignCardTag
  relevance: HIGH
- file: src/ui/commands.ts             # command registration, activeVocab pattern (index.get().kind)
  relevance: HIGH
- file: src/ui/settings/definitions/flashcards.ts  # group layout, followSr helpers
  relevance: HIGH
- file: scripts/demo-vault/convert.ts, scripts/demo-vault/config.ts, scripts/demo-vault/build.ts
  relevance: MEDIUM
- file: docs/XDD/specs/001-manabi-core/mockups/index.html  # settings() render, SCREENS
  relevance: MEDIUM
```

#### External APIs (if applicable)
```yaml
- service: Spaced Repetition plugin (data.json, read through the shim)
  doc: settings.tagsToReview (array of "#tag" strings, default ["#review"])
  relevance: HIGH
```

### Implementation Boundaries

- **Must Preserve**: kind classification by `<tagRoot>/…` tags; flashcard tag behaviour; template text and
  hashes; NoteEditor's conflict snapshot semantics; the demo build's determinism.
- **Can Modify**: `Settings` (new `reviews` section), SR adapter (read `tagsToReview`), NoteCreator /
  NoteEditor tag assembly, commands, settings definitions, demo convert/config, docs, mockup.
- **Must Not Touch**: SR's `data.json` in user vaults; `sr-*` properties; bundled templates.

### External Interfaces

#### System Context Diagram

```mermaid
graph LR
    User -->|create form / edit form / command| Manabi
    Manabi -->|reads tagsToReview via shim| SR[Spaced Repetition settings]
    Manabi -->|writes tags in frontmatter| Notes[(Vault notes)]
    SR -->|sync: selects notes by tags| Notes
```

#### Interface Specifications

```yaml
# Inbound Interfaces (what calls this system)
inbound:
  - name: "Command: Toggle review tag"
    type: Obsidian command (checkCallback)
    id: toggle-review-tag
    data_flow: active file path → frontmatter tags updated

# Outbound Interfaces (what this system calls)
outbound:
  - name: "Spaced Repetition settings"
    type: plugin data through the shim (read only)
    data_flow: settings.tagsToReview[0] → review root
    criticality: LOW (fallback: Manabi's reviews.tag)

# Data Interfaces
data:
  - name: "Note frontmatter tags"
    type: YAML list `tags:` (no `#`)
    data_flow: review tags added on create, toggled by the command, re-aligned on edit
  - name: "Manabi data.json settings"
    type: settings.reviews section
```

### Cross-Component Boundaries (if applicable)

Not applicable (single plugin).

### Project Commands

```bash
# Core Commands (discovered from package.json)
Install: npm install
Build:   npm run build
Test:    npm test           # vitest (traceability strict for spec 001)
Lint:    npm run lint
Types:   npm run typecheck
Demo:    npm run demo:build  # rebuild manabi-demo/ after the convert/config change
Live:    npm run test:live   # macOS host, settings search
```

## Solution Strategy

- **Architecture pattern:** the existing layered plugin: a pure core rule (`src/core/review.ts`) that derives
  review tags from a note's final tag list; the SR adapter resolves the review root like the flashcard tag;
  services (NoteCreator, NoteEditor, the command) only call the rule; the UI adds a settings group and a
  command.
- **Integration approach:** review tags are appended as a third `tags` SystemKey on create (the engine already
  merges several `tags` keys), re-derived in NoteEditor's tag merge, and written by the command through
  `processFrontMatter`. The demo build calls the same rule.
- **Justification:** one rule for create, edit, command and demo keeps RV-1.1/1.6 identical everywhere (no
  second implementation in `convert.ts`); deriving from the final tag list covers kind tags and chapter tags
  without the kinds knowing about reviews.
- **Key decisions:** ADR-1 … ADR-5 below.

## Building Block View

### Components

```mermaid
graph TD
    Settings[core/settings: reviews section] --> Root[adapters/SrSettings: reviewRoot]
    SRdata[SR tagsToReview] --> Root
    Root --> Rule[core/review: reviewTags, reviewTagsIn]
    Rule --> Creator[services/NoteCreator]
    Rule --> Editor[services/NoteEditor]
    Rule --> Toggle[services/ReviewTagToggle]
    Toggle --> Cmd[ui/commands: toggle-review-tag]
    Root --> UI[ui/settings/definitions/reviews]
    Rule --> Demo[scripts/demo-vault convert + config]
```

| Component | Responsibility (exactly one) |
|---|---|
| `core/settings` `reviews` | Stored settings: enabled, tag, per-kind switches; defaults and reading |
| `core/review` | Pure rule: which review tags a note with given tags gets; which tags are review tags under a root; review tag validation |
| `adapters/SrSettings` `reviewRoot` | Effective review root and its source (SR / Manabi / fallback reason) |
| `services/NoteCreator` | Adds the review tags on create (RV-1.x) |
| `services/NoteEditor` | Re-aligns existing review tags on edit (RV-5.x) |
| `services/ReviewTagToggle` | Adds or removes review tags on one note (RV-3.x) |
| `ui/commands` | Registers the command and its availability |
| `ui/settings/definitions/reviews` | The "Reviews" settings group (RV-2.x) |
| demo `convert` / `config` / `build` | Demo notes carry review tags; SR `tagsToReview` matches (RV-4.x) |

### Directory Map

```
src/
├── core/
│   ├── review.ts                 # NEW: reviewTags, reviewTagsIn, validateReviewTag, REVIEW_KINDS
│   └── settings.ts               # MODIFY: Settings.reviews, defaults, reader
├── adapters/
│   └── SrSettings.ts             # MODIFY: read tagsToReview; reviewRoot()
├── services/
│   ├── NoteCreator.ts            # MODIFY: third tags SystemKey with review tags
│   ├── NoteEditor.ts             # MODIFY: alignReviewTags in the tag merge
│   └── ReviewTagToggle.ts        # NEW: toggle on one file (processFrontMatter)
├── ui/
│   ├── commands.ts               # MODIFY: toggle-review-tag
│   └── settings/
│       ├── SettingsTab.ts        # MODIFY: group order, RESTRUCTURING_KEYS += reviews.enabled
│       └── definitions/reviews.ts # NEW: "Reviews" group
scripts/demo-vault/
├── convert.ts                    # MODIFY: review tags via core/review
├── config.ts                     # MODIFY: DemoFacts.reviewTag; tagsToReview = ["#" + reviewTag]
└── build.ts                      # MODIFY: pass reviewTag
docs/configuration.md             # MODIFY: "Reviews" table
docs/XDD/specs/001-manabi-core/mockups/index.html  # MODIFY: Reviews group + state "reviews"
test/live/screenScenarios.ts      # MODIFY: scenario settings:reviews
```

### Interface Specifications

#### Interface Documentation References

```yaml
interfaces:
  - name: "Spaced Repetition settings (data.json)"
    type: plugin data
    location: SR 1.15.4 src/data/settings.ts (SRSettings)
    relevance: HIGH
    sections: [tagsToReview, flashcardTags]
```

#### Data Storage Changes

No database. Manabi's `data.json` gets one new section (no schema version bump, CON-4):

```yaml
settings.reviews:
  enabled: boolean            # default true
  tag: string                 # default "fukushuu" (review root when SR is not followed)
  kinds:                      # default all true; read with its own section reader
    vocab: boolean
    kanji: boolean
    grammar: boolean
    note: boolean
```

Note frontmatter: review tags are ordinary entries of the `tags:` list, e.g.

```yaml
tags:
  - manabi/vocab/noun
  - linker-include
  - ankikaado
  - manabi/book/msa1
  - manabi/chapter/msa1c01
  - fukushuu/vocab/noun
  - fukushuu/chapter/msa1c01
```

#### Internal API Changes

```yaml
commands:
  - id: toggle-review-tag
    name: "Toggle review tag"
    available_when: reviews.enabled AND index ready AND active file is an indexed vocab|kanji|grammar|note
    effect: ReviewTagToggle.toggle(file) → Notice "Added review tags: #fukushuu/vocab/noun, …" |
            "Removed review tags: …" | error notice
```

#### Application Data Models

```pseudocode
// src/core/review.ts
REVIEW_KINDS = ["vocab", "kanji", "grammar", "note"]

ReviewRoot = { tag: string; source: "sr" | "manabi"; reason?: "sr-collides" }
           | { tag: null; source: "manabi"; reason: "no-root" }

reviewTags(tags: string[], kind: KindId, root: string, tagRoot: string): string[]   // callers skip when the root is null
  // [] unless kind ∈ REVIEW_KINDS
  // kind tag: the first tag starting with `<tagRoot>/<kind>` → `<root>/<rest after tagRoot/>`
  // chapter tags: every `<tagRoot>/chapter/<code>` → `<root>/chapter/<code>`
  // deduplicated (tagKey), order: kind first, chapters in input order

reviewTagsIn(tags: string[], root: string): string[]       // tags equal to root or under `root/` (tagKey)
validateReviewTag(input: string, tagRoot: string): { ok: true; value } | { ok: false; reason: "empty"|"whitespace"|"hash"|"slash-edge"|"tag-root" }

// src/adapters/SrSettings.ts
SrSettings += reviewTag?: string                           // firstTag(settings.tagsToReview)
reviewRoot(settings: Settings, shim): ReviewRoot
  // manabiTag = settings.reviews.tag when validateReviewTag accepts it, else the default "fukushuu"
  // followSr && SR enabled && validateReviewTag(sr.reviewTag) ok → { tag: sr.reviewTag, source: "sr" }
  // followSr && SR enabled && sr.reviewTag at or under tagRoot → { tag: manabiTag, source: "manabi", reason: "sr-collides" }
  // otherwise (incl. any other invalid SR entry) → { tag: manabiTag, source: "manabi" }
  // no valid root at all (the default itself is invalid for this tag root) → { tag: null, source: "manabi", reason: "no-root" }:
  //   callers write no review tags; the settings help line says why
```

#### Integration Points

```yaml
# Inter-Component Communication
- from: NoteCreator.render
  to: core/review.reviewTags
  data: tags of kindSystemKeys + contextSystemKeys, kind id, reviewRoot, tagRoot
- from: NoteEditor (tag merge in writeFrontmatter)
  to: core/review.reviewTagsIn + reviewTags
- from: ReviewTagToggle
  to: core/review, fileManager.processFrontMatter
# External System Integration
- Spaced Repetition: read-only `settings.tagsToReview` through the shim; SR finds the tags on its next sync.
```

### Implementation Examples

#### Example: Deriving review tags (traced walkthrough)

**Why this example:** the mapping is the core of RV-1.1 and RV-1.6.

```typescript
// tagRoot "manabi", root "fukushuu"
reviewTags(["manabi/vocab/noun", "linker-include", "ankikaado", "manabi/book/msa1", "manabi/chapter/msa1c01"], "vocab", "fukushuu", "manabi")
// 1. kind vocab ∈ REVIEW_KINDS
// 2. kind tag: first tag with prefix "manabi/vocab" → "manabi/vocab/noun" → rest "vocab/noun" → "fukushuu/vocab/noun"
// 3. chapter tags: "manabi/chapter/msa1c01" → "fukushuu/chapter/msa1c01"; book tag ignored
// → ["fukushuu/vocab/noun", "fukushuu/chapter/msa1c01"]

reviewTags(["manabi/note/tips", "manabi/chapter/msa1c01", "manabi/chapter/msa1c02"], "note", "study/review", "manabi")
// → ["study/review/note/tips", "study/review/chapter/msa1c01", "study/review/chapter/msa1c02"]

reviewTags(["manabi/chapter/msa1c01", "manabi/book/msa1"], "chapter", "fukushuu", "manabi")   // → [] (RV-1.3)
```

#### Example: Toggle on an existing note

```typescript
// frontmatter tags: ["manabi/grammar", "fukushuu", "fukushuu/grammar"], sr-due: 2026-12-01
// reviewTagsIn(tags, "fukushuu") → ["fukushuu", "fukushuu/grammar"] → non-empty → remove both
// result tags: ["manabi/grammar"]; sr-due untouched (RV-3.2)
// run again: no review tags → add reviewTags(tags, "grammar", …) → ["fukushuu/grammar"] (RV-3.1)
```

#### Test Examples as Interface Documentation

```typescript
describe("reviewTags", () => {
	it("RV-1.1 mirrors the full kind tag below the review root", () => {
		expect(reviewTags(["manabi/vocab/noun"], "vocab", "fukushuu", "manabi")).toEqual(["fukushuu/vocab/noun"]);
	});
	it("RV-1.6 adds one chapter review tag per chapter", () => {
		expect(reviewTags(["manabi/grammar", "manabi/chapter/a", "manabi/chapter/b"], "grammar", "fukushuu", "manabi"))
			.toEqual(["fukushuu/grammar", "fukushuu/chapter/a", "fukushuu/chapter/b"]);
	});
	it("RV-1.3 gives collections, books, chapters and exercises none", () => {
		expect(reviewTags(["manabi/chapter/a"], "chapter", "fukushuu", "manabi")).toEqual([]);
	});
});
```

## Runtime View

### Primary Flow

#### Primary Flow: Create a note with review tags

1. NoteCreator.create computes `cardFormat` and `reviewRoot` once per pass.
2. `render()` builds `contextSystemKeys`; the template engine receives `kindSystemKeys` (via TemplateStore) and
   the context keys. NoteCreator collects the tags of both (kind tags + context tags) and, when
   a review root exists and `reviews.enabled && reviews.kinds[kind]`, appends `{ key: "tags", value: reviewTags(…) }`.
3. The engine merges the `tags` keys into one `tags:` list (existing behaviour), deduplicated.

```mermaid
sequenceDiagram
    actor User
    participant Form
    participant Creator as NoteCreator
    participant SR as SrSettings
    participant Rule as core/review
    participant Store as TemplateStore
    User->>Form: Create
    Form->>Creator: create(req)
    Creator->>SR: cardFormat, reviewRoot
    Creator->>Rule: reviewTags(kind+context tags, kind, root, tagRoot)
    Creator->>Store: render(…, systemKeys + review tags)
    Store-->>Creator: text
    Creator-->>Form: created
```

### Error Handling

- SR missing / unreadable / no `tagsToReview` → `reviewRoot` falls back to `reviews.tag` (source "manabi").
- SR's first entry collides with `tagRoot` → fallback with `reason: "sr-collides"`, shown in the settings.
- Invalid `reviews.tag` typed in the settings → rejected by `validateReviewTag`, previous value kept (RV-2.4).
- Invalid `reviews.tag` stored by hand in data.json (empty, the tag root, spaces) → `reviewRoot` uses the default
  `fukushuu` (migration checks types only).
- Command without a review root (`no-root`) → notice "There is no valid review tag, so nothing was changed. Choose a
  review tag in the settings."; nothing written.
- Command on a note whose cached tags do not classify as a review kind (defensive re-check) → notice, nothing written.
- The command derives the kind from the cached tags (inline included) and finds/derives review tags from the
  frontmatter `tags` only.
- Command on a `handsoff` note → notice "This note is tagged handsoff. Manabi never changes it." (CON-3).
- Command when `processFrontMatter` throws (invalid YAML) → note unchanged, notice with the reason (RV-3.5).
- A kind without a kind tag in its tags (hand-edited note) → only chapter review tags are derived; the command
  notice says no kind tag was found when nothing can be added.

### Complex Logic (if applicable)

NoteEditor re-alignment (RV-5.1/5.2): after the existing tag merge (`mergeTags(tags, staleTags, next tags)`),
`alignReviewTags(merged, root)`:
1. No review root, or the kind is not a review kind (book, chapter keep hand-added review tags) → unchanged.
2. `present = reviewTagsIn(merged, root)`; if empty → return merged unchanged (RV-5.2).
3. If `present` equals the derived set (by tag key) → unchanged, so an unchanged save writes nothing (spec 001
   AC-11.4); otherwise remove `present` and append `reviewTags(mergedWithoutPresent, kind, root, tagRoot)`.
Re-alignment also runs while reviews are disabled (only notes that already carry review tags are touched).
The snapshot used for edit-conflict detection ignores review tags (like the card tag), so a toggle between
open and save is not a conflict.

## Deployment View

### Single Application Deployment

Ships in the plugin bundle (main.js); no new files or permissions. The demo vault is rebuilt
(`npm run demo:build`) and committed.

### Multi-Component Coordination (if applicable)

None. manabi-privat's migration may later import `core/review` (handoff reply, not part of this spec).

## Cross-Cutting Concepts

### Pattern Documentation

```yaml
# Existing patterns used in this feature
- pattern: Flashcard tag (own default, follow SR's first tag) — src/adapters/SrSettings.ts cardFormat
  relevance: HIGH
- pattern: Extra tags SystemKey (demo convert.ts cardTag, contextSystemKeys)
  relevance: HIGH
- pattern: checkCallback command on the active indexed note (activeVocab)
  relevance: HIGH
# New patterns created for this feature
- pattern: Nested per-kind boolean record in settings with its own section reader
  relevance: MEDIUM
```

### User Interface & UX (if applicable)

**Information Architecture:** a new settings group "Reviews" directly after "Flashcards".

| Row | Control | Key | Description text |
|---|---|---|---|
| Note review | toggle | `reviews.enabled` | "Add a review tag to new notes so Spaced Repetition's note review lists them." |
| Vocab / Kanji / Grammar / Personal notes | toggle each | `reviews.kinds.vocab` … `.note` | "Gets review tags when created." (disabled while note review is off) |
| Review tag format (help) | help line | — | "Tags in use: `#fukushuu/<type>` and `#fukushuu/chapter/<code>` (from Spaced Repetition / Manabi's settings)"; collision reason when `sr-collides`; "Spaced Repetition lists new notes after its next sync." |
| Review tag | text | `reviews.tag` | "Used only while Spaced Repetition is not followed." / "Root tag for new review tags." (disabled while the root comes from Spaced Repetition, i.e. `reviewRoot().source === "sr"`, like the flashcard tag field) |

"Follow Spaced Repetition" stays in the Flashcards group (one switch for both, ADR-3); its description changes
to "Use the separators, the first flashcard tag and the first review tag set in Spaced Repetition."

#### UI Visualization Guide

Mockup: new state `settings:reviews` ("Reviews", RV-2.1–2.3) in `docs/XDD/specs/001-manabi-core/mockups/index.html`
(Reviews group rendered after Flashcards in `settings(s)`), approved before implementation (CON-6).

### System-Wide Patterns

- Security: no new data leaves the vault; no network.
- Error handling: notices, never throws to Obsidian (existing command pattern `logError`).
- Performance: one pure function per create/edit/toggle; no vault scan.
- Logging: none beyond existing `console.error` on failures.

### Multi-Component Patterns (if applicable)

Not applicable.

## Architecture Decisions

- [x] ADR-1 **One pure rule over the final tag list.** `core/review.reviewTags(tags, kind, root, tagRoot)` is the
  only place that maps tags to review tags; create, edit, command and demo call it.
  - Rationale: identical results everywhere (RV-1.1/1.6/3.1/4.1); kinds stay unaware of reviews.
  - Trade-offs: derives from tag strings, so a hand-edited note without its kind tag gets only chapter tags.
  - User confirmed: 2026-11-20
- [x] ADR-2 **Settings shape `reviews { enabled, tag, kinds { vocab, kanji, grammar, note } }`.**
  - Rationale: mirrors `flashcards`; per-kind switches are explicit leaves (documentable, searchable).
  - Trade-offs: needs a small nested section reader; four leaves in docs.
  - User confirmed: 2026-11-20
- [x] ADR-3 **One "Follow Spaced Repetition" switch for flashcards and reviews** (`flashcards.followSr`).
  - Rationale: user decision "so wie Anki"; one place that says "use SR's settings".
  - Trade-offs: cannot follow SR for cards but not for reviews (not requested).
  - User confirmed: 2026-11-20
- [x] ADR-4 **Root colliding with Manabi's tag root is refused** (own field rejects it; SR's value falls back).
  - Rationale: `manabi/vocab/noun` under root `manabi` would be read as a kind tag (`manabi/vocab/…` → wrong
    classification).
  - Trade-offs: an SR setup using `#manabi` is ignored with a visible reason.
  - User confirmed: 2026-11-20
- [x] ADR-5 **The command removes every tag under the root; edit re-aligns only when review tags exist.**
  - Rationale: RV-3.2 and RV-5.2; removing by root also clears hand-added `#fukushuu`.
  - Trade-offs: a hand-made sub-tag under the root (e.g. `fukushuu/hard`) is removed by the toggle and
    replaced on edit.
  - User confirmed: 2026-11-20

## Quality Requirements

- Correctness: 100% of RV criteria covered by unit tests named `RV-N.k`; demo build test checks RV-4.x.
- Compatibility: existing tests unchanged in meaning; template hashes unchanged.
- Performance: no measurable change on create (pure function, < 1 ms); no perf run needed.
- Usability: settings search finds "review" (live test term added).

## Acceptance Criteria

| PRD | System criterion | Owner |
|---|---|---|
| RV-1.1, 1.6 | `reviewTags` maps kind tag and chapter tags as in the walkthrough | core/review |
| RV-1.2 | NoteCreator appends no review key when disabled (global or kind) | NoteCreator |
| RV-1.3 | `reviewTags` returns [] outside REVIEW_KINDS | core/review |
| RV-1.4 | review tags are not under `tagRoot` (ADR-4), so `classify` is unchanged | core/review |
| RV-1.5 | `reviewRoot` without SR → Manabi's tag; tags still written | adapters/SrSettings |
| RV-2.1 | `defaultData().settings.reviews` = enabled, all kinds, `fukushuu` | core/settings |
| RV-2.2, 2.3 | `reviewRoot` source and the help line; field disabled while source "sr" | SrSettings / ui reviews |
| RV-2.4 | `validateReviewTag` reasons | core/review |
| RV-2.5 | no listener rewrites notes on settings change | NoteCreator (by design) |
| RV-2.6 | live settings search term "review" | ui reviews |
| RV-3.1–3.5 | toggle add/remove, availability, handsoff and YAML failure notices | ReviewTagToggle / commands |
| RV-4.1, 4.2 | demo notes carry review tags; SR `tagsToReview = ["#fukushuu"]` | demo convert/config |
| RV-5.1, 5.2 | `alignReviewTags` in the edit merge | NoteEditor |

## Risks and Technical Debt

### Known Technical Issues

- SR rebuilds its queue only on its sync; new notes appear later (documented in the help line).

### Technical Debt

- The demo build and NoteCreator assemble tags separately (existing debt); both now call `core/review`.

### Implementation Gotchas

- SR matching is case-sensitive and needs `#`; Manabi writes tags without `#` in frontmatter (SR reads them via
  `getAllTags`, which adds `#`). Chapter codes are lower-cased by `chapterTag` already.
- `tagKey` comparisons for "under the root" must use the same normalisation as the rest (NFC, case).
- PR #17 also changes `scripts/demo-vault/config.ts`; rebase this branch after it merges.

## Glossary

### Domain Terms

| Term | Definition | Context |
|------|------------|---------|
| Note review | SR's scheduled re-reading of whole notes, selected by "Tags to review" | RV-* |
| Review root | The tag all review tags sit under (`fukushuu` or SR's first entry) | ADR-3/4 |
| Kind review tag | `<root>/<kind tag path>` | RV-1.1 |
| Chapter review tag | `<root>/chapter/<code>` | RV-1.6 |

### Technical Terms

| Term | Definition | Context |
|------|------------|---------|
| SystemKey | A key/value Manabi adds to a rendered template's frontmatter | NoteCreator |
| Shim | Manabi's read-only access to other plugins' data | SrSettings |

### API/Interface Terms

| Term | Definition | Context |
|------|------------|---------|
| `tagsToReview` | SR setting, array of `#tag` strings | reviewRoot |
| `processFrontMatter` | Obsidian API that edits frontmatter atomically | ReviewTagToggle |
