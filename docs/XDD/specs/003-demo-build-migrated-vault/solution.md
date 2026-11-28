---
title: "Demo vault build from the migrated vault"
status: approved
version: "1.0"
---

# Solution Design Document

## Validation Checklist

### CRITICAL GATES (Must Pass)

- [x] All required sections are complete
- [x] No [NEEDS CLARIFICATION] markers remain
- [x] All context sources are listed with relevance ratings
- [x] Project commands are discovered from actual project files
- [x] Constraints → Strategy → Design → Implementation path is logical
- [x] Every component in diagram has directory mapping
- [x] Error handling covers all error types
- [x] Quality requirements are specific and measurable
- [x] Every quality requirement has test coverage
- [x] **All architecture decisions confirmed by user**
- [x] Component names consistent across diagrams
- [x] A developer could implement from this design
- [x] Implementation examples use actual schema column names (not pseudonyms), verified against migration files
- [x] Complex queries include traced walkthroughs with example data showing how the logic evaluates

### QUALITY CHECKS (Should Pass)

- [x] All required sections are complete
- [x] Architecture pattern is clearly stated with rationale
- [x] **All architecture decisions have been confirmed by the user**
- [x] Every interface has specification
- [x] Data flow is traced end to end
- [x] No unnecessary abstraction or speculative scope
- [x] Naming is consistent with existing code

---

## Output Schema

Status report fields as in the template (specId, title, status, sections, ADRs, readiness); reported in the
session, not stored here.

---

## Constraints

- CON-1 `manabi-demo/` is written only by `npm run demo:build` (CLAUDE.md).
- CON-2 The study vault's `.obsidian/plugins/translate/` is never read or copied (live DeepL key); the source
  vault is read-only; only allowlisted `.obsidian` paths are opened, through `plainFile` (no symlinks).
- CON-3 Dev-only code under `scripts/`; `src/` gets no change (the plugin's own format definitions are read,
  not extended).
- CON-4 CI runs the build's tests without the study vault (golden fixture under `test/fixtures/demo/`).
- CON-5 Acceptance criteria are `DB-N.k` in test titles (the traceability gate counts `AC-N.k` against
  spec 001 only).
- CON-6 TypeScript strict, no `any`; vitest; the build stays deterministic.

## Implementation Context

### Required Context Sources

#### Documentation Context

```yaml
- doc: docs/XDD/specs/003-demo-build-migrated-vault/requirements.md
  relevance: HIGH
  why: DB-1.1 … DB-8.1
- doc: scripts/README.md
  relevance: HIGH
  why: build description; the old-format sections go, the copy build is described
- doc: README.md (section "Demo vault")
  relevance: MEDIUM
  why: plugin list of the demo (DB-6.3)
- doc: ../manabi-privat/obsidian-manabi/2026-11-26-migration-done.md
  relevance: MEDIUM
  why: source of the request; the study vault's state
```

#### Code Context

```yaml
- file: scripts/build-demo-vault.ts
  relevance: HIGH
  why: CLI; prints the report (kinds, counts)
- file: scripts/demo-vault/build.ts
  relevance: HIGH
  why: buildDemoVault pipeline, parseNote, readSourceVault, writeVault, unlinkMissing
- file: scripts/demo-vault/cleanup.ts
  relevance: HIGH
  why: body rules kept (links, images, PDFs, inline tags, emptied callouts); old-format removers go
- file: scripts/demo-vault/guards.ts
  relevance: HIGH
  why: vaultProblems, FORBIDDEN_TEXT
- file: scripts/demo-vault/config.ts
  relevance: HIGH
  why: PLUGINS/SNIPPETS allowlist, adaptIconic and FORBIDDEN_ID (both removed in Phase 3), settingsFindings (string rules reused)
- file: scripts/demo-vault/legacy.ts, scripts/demo-vault/convert.ts
  relevance: HIGH
  why: removed; NO_PLUGINS moves
- file: scripts/demo-vault/report.ts, notices.ts, vault.ts
  relevance: MEDIUM
  why: change kinds, licence entries, README text / SNIPPET_PURPOSE
- file: src/services/TemplateCatalogue.ts
  relevance: HIGH
  why: AUTO_KEYS and placeholdersFor: the plugin's own list of properties per kind
- file: src/kinds/registry.ts (classify), src/core/schema.ts (tag helpers, LINKER_INCLUDE_TAG), src/adapters/SrSettings.ts (reviewRoot)
  relevance: HIGH
  why: kind of a note; allowed and stale tags
- file: test/scripts/demo-vault/*.test.ts, test/fixtures/demo/
  relevance: HIGH
  why: golden test and unit tests to rewrite
```

### Implementation Boundaries

- **Must Preserve:** the `.obsidian` assembly (allowlist, adapters except Iconic, Notebook Navigator, themes,
  snippets), the repo-provided notes (home, templates, documentation, romaji table), README / notices
  generation, `writeVault` and `assertWritableTarget`, every guard except the `kinko/demo` text, the CLI options.
- **Can Modify:** `buildDemoVault` (selection, per-note step, report), `cleanup.ts`, `guards.ts`, `config.ts`
  (plugin lists, string rules), `report.ts`, the fixture and the tests.
- **Must Not Touch:** `src/` (CON-3), the study vault, `manabi-demo/` other than through the build.

### External Interfaces

#### System Context Diagram

```mermaid
graph LR
    Maintainer -->|npm run demo:build| Build[scripts/build-demo-vault.ts]
    Build -->|reads .md, lists images, allowlisted .obsidian| Source[(../manabi-privat/vault, read-only)]
    Build -->|reads pinned releases| Vendor[(vendor/)]
    Build -->|reads format definitions| Src[src/ kinds, templates, schema]
    Build -->|writes| Demo[(manabi-demo/)]
```

#### Interface Specifications

```yaml
inbound:
  - name: "demo:build CLI"
    type: CLI
    format: "--vault <dir> --out <dir> --vendor <dir> (unchanged)"
outbound: []
data:
  - name: "source vault"
    type: files (read-only)
    data_flow: "notes (.md) read; images listed; allowlisted .obsidian files read"
  - name: "demo vault"
    type: files
    data_flow: "written by writeVault after all guards pass"
```

### Project Commands

```bash
npm run build && npm test && npm run lint && npm run typecheck
npm run vendor          # once; pinned Notebook Navigator release
npm run demo:build      # default source ../manabi-privat/vault → manabi-demo/
npm run demo:build -- --vault test/fixtures/demo/vault --out test/fixtures/demo/expected --vendor test/fixtures/demo/vendor   # golden fixture
npm run demo:open       # host: the demo in a throw-away Obsidian
```

## Solution Strategy

- **Architecture pattern:** the existing pure pipeline (`buildDemoVault`: input maps in, file maps out, guards
  last, write only after all pass) stays. The per-note step changes from *convert* (rebuild from the old
  format) to *copy* (parse, strip, check, clean, re-serialise).
- **Integration approach:** the copy step reads Manabi's own definitions (kind classification, the properties a
  kind's notes carry, tag helpers, review root) from `src/`, so the strict check follows the plugin's format
  without a second hand-kept list.
- **Justification:** the source is already in Manabi's format (migration, 2026-11-26); keeping the cleanup and
  guards preserves the old build's privacy guarantees; the strict check replaces the privacy the conversion's
  rebuild provided implicitly.
- **Key decisions:** ADR-1 … ADR-7.

## Building Block View

### Components

```mermaid
graph TD
    CLI[build-demo-vault.ts] --> B[build.ts buildDemoVault]
    B --> SEL[select: manabi/demo, not support]
    B --> C[copy.ts copyNote]
    C --> R[(src: classify, AUTO_KEYS, placeholdersFor, tag helpers, reviewRoot)]
    C --> CL[cleanup.ts cleanBody]
    C --> SC[scan.ts textFindings]
    B --> CFG[config.ts configFiles]
    B --> G[guards.ts vaultProblems]
    G --> SC
    CFG --> SC
    B --> W[writeVault]
```

| Component | Responsibility (exactly one) | PRD |
|---|---|---|
| `build.ts` select (in `buildDemoVault`) | which source notes are demo notes; support exclusion | DB-1.1, DB-1.2, DB-1.3 |
| `copy.ts` (new) | one selected note → demo note: strip properties and tags, strict check, body cleanup call, re-serialise; returns text or findings | DB-1.4, DB-2.1, DB-2.2, DB-3.1, DB-3.5, DB-3.6, DB-4.1–4.3 |
| `cleanup.ts` (reduced) | body rules: links, embeds, PDFs/attachments, images, inline tags via `mapTag`, emptied callouts, SR comments | DB-3.2, DB-3.3, DB-3.4, DB-3.6 (body) |
| `scan.ts` (new, extracted) | string rules for secrets/e-mail/paths/token shapes; `textFindings(text)` for notes, used by `settingsFindings` for JSON | DB-5.1, DB-5.2 |
| `guards.ts` | whole-vault checks before writing, incl. the selection guard and the note content scan | DB-1.5, DB-5.1 (enforcement) |
| `config.ts` | `.obsidian` assembly; plugin and snippet allowlist without Iconic / Supercharged Links; never-ship ids | DB-6.1, DB-6.2 |
| `navigator.ts` | Notebook Navigator settings; `sourceBanner`: the banner is the source vault's `vaultProfiles[].navigationBanner` when that image exists (else skipped with a reason), refused unless a plain relative image path; the logo snippet is no longer read (T3.3, Decisions Log) | DB-6.1 |
| `report.ts` / CLI | counts per removal kind and per Manabi kind | DB-2.2, DB-3.7 |
| docs (`README.md`, `scripts/README.md`, `vault.ts` README text, `notices.ts`) | describe the copy build and the shipped plugins | DB-6.3, DB-7.1 |
| tests + fixture | Manabi-format fixture with decoys; determinism | DB-7.2, DB-7.3, DB-8.1 |

### Directory Map

```
scripts/demo-vault/
├── build.ts        MODIFY  selection by manabi/demo; copyNote per note; kinds via classify; findings collected; buildVaultTo (read, build, write on success; called by the CLI)
├── copy.ts         NEW     copyNote, DemoIndex (selected names and codes), allowed properties/tags
├── scan.ts         NEW     textFindings + string rules (moved from config.ts)
├── cleanup.ts      MODIFY  drop Dataview / Meta Bind / =this / boilerplate / tag conversion; add SR comments; mapTag removes only
├── guards.ts       MODIFY  selection guard, note scan (strictFenceMask), isRepoNote, FORBIDDEN_TEXT manabi/demo
├── config.ts       MODIFY  PLUGINS/SNIPPETS without iconic, supercharged-links; adaptIconic gone; NEVER_SHIP ids; settingsFindings uses scan.ts; banner copied from the source vault
├── navigator.ts    MODIFY  sourceBanner (banner from the source NN settings); logo snippet decoding gone
├── report.ts       MODIFY  change kinds: conversion-only kinds gone; property-removed, review-data-removed, stale-tag-removed
├── notices.ts      MODIFY  iconic, supercharged-links entries gone
├── vault.ts        MODIFY  SNIPPET_PURPOSE, README text ("copied from the author's study vault")
├── legacy.ts       DELETE
├── convert.ts      DELETE  (NO_PLUGINS moves to copy.ts)
└── licenses/gfxholo_iconic.txt, licenses/mdelobelle_obsidian_supercharged_links.txt   DELETE
scripts/build-demo-vault.ts   MODIFY  report: notes per Manabi kind
scripts/README.md, README.md  MODIFY
test/scripts/demo-vault/      copy.test.ts NEW, scan.test.ts NEW; build/cleanup/guards/config/notices/safefs MODIFY;
                              convert/legacy/migration .test.ts DELETE
test/fixtures/demo/vault      REWRITE in Manabi format (manabi/demo); expected regenerated
manabi-demo/                  REBUILT by npm run demo:build
```

### Interface Specifications

#### Interface Documentation References

None external; the interfaces below are internal to `scripts/demo-vault/`.

#### Data Storage Changes

None. Files only.

#### Internal API Changes

```yaml
copy.ts:
  copyNote(note: SourceNote, env: CopyEnv): CopiedNote
    # SourceNote = { path, title, fm, body } (today's OldNote shape, renamed)
    # CopyEnv = { settings, demo: DemoIndex, images: ImageIndex, yaml, counts }
    # CopiedNote = { path, text, kind: KindId } | { path, findings: string[] }
  demoIndex(notes: SourceNote[], extraNames: Iterable<string>, settings): DemoIndex
    # names: note names (nk) of selected + repo-provided notes
    # tags: set of tag keys of book, chapter and collection tags that have a note in the demo
    #       (bookTag(code), chapterTag(code), collectionTag(code), <reviewRoot>/chapter/<code>)
  allowedProperties(kind: KindId, settings): (key: string) => boolean
    # AUTO_KEYS[kind] ∪ placeholdersFor(kind).name ∪ settings.copyBookProperties (chapter, exercise);
    # "x*" entries match a prefix; "… tag" pseudo-entries of AUTO_KEYS are not properties
  isManabiTag(tag: string, settings): boolean
    # under tagRoot/, under reviewRoot(settings, NO_PLUGINS).tag/, = flashcards.tag, = LINKER_INCLUDE_TAG
  NO_PLUGINS: PluginShim   # moved from convert.ts
  DEMO_TAG = "manabi/demo" # moved from legacy.ts

scan.ts:
  textFindings(text: string): string[]   # absolute/file:// paths, e-mails, token shapes, long runs
    # absolute paths match anywhere in a value; a lookbehind excludes paths that follow a letter, digit, `:`,
    # `/`, `.`, `~` or `-`, so URLs and relative paths are not matched
    # each kind of finding is reported once per text; the finding quotes the matched substring
    # `http(s)://` URLs are skipped by the long-run rule; token shapes are still checked inside them
    # a long run equal to two adjacent path segments of an http(s) link in the same text
    # (`[owner/repo](https://host/owner/repo/…)`) is skipped too; token shapes still apply
    # a UNC path needs a word character after `\\`
    # all patterns are anchored at run boundaries, so the scan is linear-time on long input
  # settingsFindings (config.ts) keeps its key-word rule and the `...Hash` hex exemption, shares these
  # semantics and calls textFindings for string values

cleanup.ts:
  cleanBody(body, ctx: CleanContext): string
    # CleanContext = { resolves, mapTag, image, counts } (props, keepFileLinks, keepUnresolvedLinks gone)
    # mapTag(tag) returns "keep" (keep the tag), null (remove it, counted `tag-removed`) or
    # TagRemoval { removed: Change } (remove it, counted under that kind, e.g. `stale-tag-removed`); no conversion
    # `file:` links are not converted to text: they stay in the body, reach the note scan and refuse the build (DB-5.1)

guards.ts:
  vaultProblems(files, templates, copies, assets, notes: ReadonlySet<string>): string[]
    # notes = paths of selected notes; every other .md must be repo-provided (scaffold, docs, README, notices)
    # every .md outside fences/inline code: textFindings; code is blanked with strictFenceMask (markdown.ts)
    # strictFenceMask is CommonMark-conformant:
    #   opener: 3+ of one character, up to 3 spaces of indent, optional quote prefixes; a backtick opener's info
    #           string has no backtick
    #   closer: the same character, at least as long as the opener, nothing after it but whitespace
    #   a quoted fence ends at the first unquoted line; an unclosed fence runs to the end of the note
    # link handling (`proseLines`, cleanBody) keeps `fenceMask`, so the link guard and cleanup agree
  isRepoNote(rel: string, templates): boolean
    # repo-provided set: home note, templates, documentation notes, README, notices
    # `.md` paths in copies and assets are selection-checked too
    # FORBIDDEN_TEXT: "banner:", "manabi/demo", "kinko/", "nihongo/", "gakushuu/", "goishuu/"

build.ts:
  buildVaultTo(source, target, vendor: () => Promise<VendorPlugins>): Promise<BuildResult>
    # reads the source vault and the vendor plugins, builds, and calls `writeVault` only if the build succeeded;
    # the CLI calls it
  BuildResult.kinds: Record<KindId, number>   # from copyNote's kind (classify)
  buildDemoVault throws once with every note finding and every guard problem
```

#### Application Data Models

```pseudocode
ENTITY: SourceNote (renamed from OldNote)
  FIELDS: path, title, fm: Record<string, unknown>, body

ENTITY: DemoIndex (new)
  FIELDS: names: Set<string> (nk of note names), tags: Set<string> (tagKey of book/chapter/collection tags with a note)

ENTITY: CopiedNote (new)
  FIELDS: path, text, kind | path, findings[]
```

#### Integration Points

- `src/kinds/registry.ts` `classify({ path, tags }, settings)` → KindId | null.
- `src/services/TemplateCatalogue.ts` `AUTO_KEYS`, `placeholdersFor`.
- `src/core/schema.ts` `bookTag`, `chapterTag`, `collectionTag`, `LINKER_INCLUDE_TAG`, `PROP`.
- `src/adapters/SrSettings.ts` `reviewRoot(settings, NO_PLUGINS)`.
- `src/core/text.ts` `nk`, `nfc`, `tagKey`.

### Implementation Examples

#### Example: copyNote on a chapter note (traced)

Source `学習資料 …/本 - ほん (Books)/Marugoto/A1/MSA1C02.md` (abridged):

```yaml
tags: [manabi/chapter, manabi/book/msa1, manabi/chapter/msa1c02, manabi/demo]
book: "[[Marugoto Rikai A1]]"
book_code: MSA1
chapter_no: 2
chapter_code: MSA1C02
banner: "[[Marugoto Work 1.jpg]]"
banner-height: 480
banner-display: cover
description: Family
```

Body has `![[Countries#^5f9265]]` and `[[Marugoto_Grammatik_A1_2020.pdf]]`.

1. Strip: `banner`, `banner-height`, `banner-display` removed (counted `property-removed` ×3, DB-3.1); `manabi/demo`
   removed from `tags` (DB-1.4); no `sr-*`.
2. Stale tags (removed before classify, from `tags`): `manabi/book/msa1` (book MSA1 is a demo note) and `manabi/chapter/msa1c02` (this note) are in
   `DemoIndex.tags` → kept.
3. classify → `chapter`. (Order: strip properties, strip tags, classify, `cleanBody`, then this check.) Allowed: `tags, aliases, created, book, book_code, chapter_no, chapter_code, banner*,
   description` (+ placeholders) → every remaining key allowed (DB-4.1); every tag is `manabi/…` (DB-4.2).
4. cleanBody: `Countries` is a demo note → embed kept; the PDF link is removed (DB-3.3); an inline
   `#manabi/demo` is removed by `mapTag` (counted `tag-removed`) and the kept inline tags are collected. The
   check in step 3 runs on the properties and the union of property tags and kept inline tags, after this step.
   The source's blank lines between the frontmatter and the first body line are kept.
5. Re-serialise with `yamlPort`: keys in source order, Manabi's quoting (DB-2.1).
6. Guards (whole vault): no `banner:`, no `manabi/demo`, every wikilink resolves, path is a selected note,
   `textFindings` empty → written.

Grammar note `Particle - か.md` with inline `#manabi/collection/particles`: `collectionTag(particles)` is not in
`DemoIndex.tags` (Particles.md is not selected) → `mapTag` returns null → the tag and an emptied line are
removed (`stale-tag-removed`, counted once, DB-3.5, DB-3.7).

A vocab note with a property `mood: tired` → `copyNote` returns `{ findings: ["…/x.md: property mood is not
part of Manabi's vocab notes"] }`; the build collects all findings and throws before writing (DB-4.1, Rule 4).

#### Test Examples as Interface Documentation

```typescript
it("DB-4.1 refuses a property Manabi does not write", () => {
	const res = copyNote(vocab({ mood: "tired" }), env());
	expect(res).toEqual({ path: VOCAB, findings: [expect.stringContaining("property mood")] });
});
```

## Runtime View

### Primary Flow

#### Primary Flow: npm run demo:build

1. `readSourceVault` (unchanged): notes, image list, allowlisted config, vendor.
2. Parse every note (`parseNote`), keep those whose frontmatter `tags` include `manabi/demo` (tags compared
   normalised via `tagKey`: case and a leading `#`); drop support notes (counted).
3. Build `DemoIndex` from the selected notes plus the repo-provided note names.
4. `copyNote` each selected note; collect texts and findings.
5. Scaffold, documentation notes (`unlinkMissing` as today), `configFiles`, notices, README.
6. `vaultProblems(…, selectedPaths)`; if any finding or problem: throw one error listing all (exit 1, nothing
   written).
7. `writeVault` (unchanged).

```mermaid
sequenceDiagram
    CLI->>build: buildDemoVault(source)
    build->>build: select manabi/demo, drop support
    loop each selected note
        build->>copy: copyNote(note, env)
        copy->>cleanup: cleanBody(body, ctx)
        copy-->>build: text | findings
    end
    build->>guards: vaultProblems(files, …, selected)
    guards-->>build: problems
    build-->>CLI: result or throw (all findings)
    CLI->>fs: writeVault (only on success)
```

### Error Handling

- Note findings (unknown property / tag, unknown kind) and guard problems (unselected note, content scan,
  forbidden text, missing link, file kinds) → one error listing every finding with its note path; exit code 1;
  nothing written.
- YAML that does not parse or no frontmatter → the note is not a demo note (it cannot carry the property tag);
  unchanged behaviour of `parseNote`. A note whose YAML frontmatter does not parse is skipped during selection
  and does not crash the build.
- `file:` links in a note body are not converted to text; they reach the note scan and refuse the build (DB-5.1).
- A path written twice → throws (unchanged `add`).
- Source or vendor problems → unchanged (`plainFile`, `readVendor` checksums).

### Complex Logic

Allowed-property match (`allowedProperties`): an `AUTO_KEYS` entry ending in `*` matches by prefix
(`forms_*`, `banner*`); entries with a space (`linker-include tag`, `flashcard tag`) describe tags, not
properties, and are skipped; property keys are compared exactly (Obsidian property names are case-sensitive
in YAML).

## Deployment View

### Single Application Deployment

Dev tooling only: runs on the maintainer's machine (`npm run demo:build`) and in CI through the tests. No
change to the plugin bundle (`src/` unchanged, CON-3).

## Cross-Cutting Concepts

### Pattern Documentation

```yaml
- pattern: pure build, guards last, write only on success (build.ts)
  relevance: HIGH
  why: kept; copyNote is pure
- pattern: allowlist over denylist (config.ts .obsidian paths)
  relevance: HIGH
  why: extended to note properties and tags (ADR-3)
```

### System-Wide Patterns

- Security: allowlists for paths, properties and tags; content scan; `plainFile`; translate never read.
- Error handling: collect all findings, fail once.
- Determinism: sorted inputs and outputs; re-serialisation through one YAML port.

## Architecture Decisions

- [x] **ADR-1 Copy step replaces the conversion.** A new `copy.ts` (`copyNote`) per note; `legacy.ts` and
  `convert.ts` are deleted; `cleanup.ts` keeps only the format-agnostic body rules (links, embeds,
  PDFs/attachments, images, inline tags, emptied callouts) and gains SR comment removal; the old-format
  removers (Dataview, Meta Bind, `=this`, boilerplate callouts, tag conversion) go.
  - Rationale: one build path (DB-7.1); the vault survey found none of the old constructs in the 136 notes.
  - Trade-offs: an old-format construct added later would ship as text; the strict check (ADR-3) still refuses
    old properties and tags.
  - User confirmed: 2026-11-27

- [x] **ADR-2 Frontmatter re-serialised through Manabi's YAML port.** The copy parses the properties, removes
  keys and tags, and writes them back with `yamlPort` (the same `guardedYaml` the demo scaffold uses), keys in
  source order.
  - Rationale: deterministic, Manabi-style output; no fragile line edits (e.g. the folded `banner` lines).
  - Trade-offs: YAML formatting of the source (quotes, folding) is normalised; values and order are kept
    (DB-2.1). `copyNote` keeps the source's blank lines between the frontmatter and the first body line, which
    the fold in `cleanBody` would otherwise drop (DB-2.1, body text unchanged).
  - User confirmed: 2026-11-27

- [x] **ADR-3 Strict check from the plugin's own definitions.** The kind comes from `classify`; allowed
  properties from `AUTO_KEYS[kind]` ∪ `placeholdersFor(kind)` ∪ `copyBookProperties`; allowed tags are under
  the tag root, under the review root, the flashcard tag and `linker-include`, all taken from the demo's
  settings (`demoSettings()`).
  - Rationale: no second hand-kept list (PRD risk "later Manabi version"); checking against the demo's settings
    also guarantees that the copied notes match the demo's Manabi `data.json` (e.g. `tagsToReview`).
  - Trade-offs: a note using a template-added property outside the catalogue would be refused; a different
    tag root in the study vault would need the demo settings to follow.
  - User confirmed: 2026-11-27

- [x] **ADR-4 Removals first, then check; all findings at once.** Order per note: remove `banner*` and `sr-*`
  properties; remove `manabi/demo` and stale book/chapter/collection tags (and `<review root>/chapter/<code>`
  of chapters not in the demo) from `tags`; `classify`; `cleanBody` (its `mapTag` removes the demo and stale
  inline tags and collects the kept inline tags); strict check on the properties and the union of property tags
  and kept inline tags; `yamlPort` stringify. All removals happen before the check, all findings are
  collected, and nothing is written when any finding exists. `buildDemoVault` collects every note finding and
  guard problem and throws once.
  - Rationale: PRD Rule 3 and Rule 4; one run shows the maintainer everything to fix; inline foreign tags are
  checked too (DB-4.2 says "a tag").
  - Trade-offs: none significant.
  - User confirmed: 2026-11-27

- [x] **ADR-5 Guards: selection and content scan in `vaultProblems`; string rules shared.** `vaultProblems`
  receives the selected paths and refuses any other `.md` that the repo does not provide; it runs
  `textFindings` (new `scan.ts`, the string rules moved out of `settingsFindings`) on every note outside code;
  `FORBIDDEN_TEXT` swaps `kinko/demo` for `manabi/demo` and keeps the old-tag residue strings (`kinko/` added).
  - Rationale: the guard is the last line and also runs on the committed `manabi-demo/` in tests; one set of
    secret rules for JSON and notes.
  - Trade-offs: the committed-vault guard test needs the selected set, taken from the notes' presence (every
    `.md` of `manabi-demo/` that is not repo-provided counts as selected there).
  - User confirmed: 2026-11-27

- [x] **ADR-6 Plugins: Iconic and Supercharged Links removed; never-ship ids.** Their `PLUGINS` / `SNIPPETS`
  entries, `adaptIconic`, licence entries and files, README rows and tests go. `FORBIDDEN_ID` becomes a list
  `NEVER_SHIP = ["translate", "iconic", "supercharged-links-obsidian", "folder-notes", "custom-sort",
  "virtual-linker"]`, checked by `assertSafeIds` (the PRD's Could Have).
  - Rationale: DB-6.1, DB-6.2; the list stops a dropped plugin returning by an allowlist edit at no cost.
  - Trade-offs: re-adding one of them later needs a deliberate edit of the list.
  - User confirmed: 2026-11-27

- [x] **ADR-7 Fixture: hand-written Manabi-format source, golden expected regenerated; refusals as unit
  tests.** `test/fixtures/demo/vault` is rewritten in Manabi's format (one note per kind the demo has, plus
  removal decoys: cover banner, PDF, unselected note, stale collection tag, SR comment, dangling link); the
  golden test keeps comparing every byte. Refusal decoys (foreign property, foreign tag, secret text,
  unselected note in the output) are in-memory unit tests, because the golden build must succeed.
  - Rationale: DB-7.3 without making the golden build fail.
  - Trade-offs: two places to look for decoys.
  - User confirmed: 2026-11-27

## Quality Requirements

- Determinism: two builds from the same source, also with reversed note order, give byte-identical files,
  copies and assets (DB-8.1).
- Safety: on the current study vault the build finishes with zero findings (DB-5.2, DB-7.2), checked on the
  host before merge.
- Every DB criterion has a test titled with its id (CON-5).

## Acceptance Criteria

| PRD | System criterion | Owner |
|---|---|---|
| DB-1.1 | notes whose frontmatter `tags` include `manabi/demo` are copied at their path | build select, copy |
| DB-1.2 | other notes are not written; links to them follow DB-3.2 | build select |
| DB-1.3 | tagged support notes are excluded and counted | build select |
| DB-1.4 | no `manabi/demo` in written notes (strip + FORBIDDEN_TEXT) | copy, guards |
| DB-1.5 | any `.md` neither selected nor repo-provided → problem | guards |
| DB-2.1 | properties keep values and order; body unchanged except cleanup | copy |
| DB-2.2 | every kind copied by the same rules; report per kind | copy, report |
| DB-3.1 | `banner*` removed | copy |
| DB-3.2 | links to notes outside the vault → text, embeds removed | cleanup |
| DB-3.3 | PDF/attachment links removed, label-only lines removed | cleanup |
| DB-3.4 | only used, shippable images copied | cleanup, images |
| DB-3.5 | stale book/chapter/collection tags removed (properties and inline) | copy, cleanup |
| DB-3.6 | `sr-*` properties and `<!--SR:` comments removed | copy, cleanup |
| DB-3.7 | report counts each removal kind; an inline stale tag counts once as `stale-tag-removed`, the demo tag removed from the body as `tag-removed` | report |
| DB-4.1 | unknown property → finding | copy |
| DB-4.2 | non-Manabi tag → finding | copy |
| DB-4.3 | unclassifiable note → finding | copy |
| DB-5.1 | content scan finding → problem | scan, guards |
| DB-5.2 | real 136 notes: no findings | scan (host run) |
| DB-6.1 | no Iconic / Supercharged Links in the demo | config, notices |
| DB-6.2 | allowlist without the four; never-ship list | config |
| DB-6.3 | READMEs list only shipped plugins | docs |
| DB-7.1 | no conversion, no migration options; scripts/README describes the copy build | build, docs |
| DB-7.2 | default-source build succeeds with the selected notes | build (host run) |
| DB-7.3 | fixture covers each removal; unit tests each refusal | tests |
| DB-8.1 | byte-identical rebuilds | build, tests |

## Risks and Technical Debt

### Known Technical Issues

- The committed `manabi-demo/` still has Iconic / Supercharged Links until it is rebuilt.

### Technical Debt

- Removed: the old-format conversion, the migration options and their tests.

### Implementation Gotchas

- `AUTO_KEYS` mixes property keys with tag descriptions (`"linker-include tag"`, `"flashcard tag"`): skip
  entries with a space.
- Tag comparison through `tagKey` (case, NFC); chapter/book/collection tags are lower-cased by the schema
  helpers.
- `classify` needs the tags without `#`; the demo tag must be removed before classifying only if it could
  affect kind detection (it cannot: `manabi/demo` is no kind tag) — classify on the stripped tags anyway.
- The guard test on `manabi-demo/` must derive the selected set (ADR-5 trade-off).
- `kinko/` in FORBIDDEN_TEXT: the README text must not mention the old tag.

## Glossary

### Domain Terms

| Term | Definition | Context |
|------|------------|---------|
| Study vault | the author's private vault, mirrored at `../manabi-privat/vault` | source of the build |
| Demo note | a note of the study vault tagged `manabi/demo` | selected by the build |
| Repo-provided note | home note, templates, documentation notes, README, notices written by the build itself | not selected, always shipped |
| Stale tag | a book, chapter or collection tag whose note is not in the demo | removed (DB-3.5) |

### Technical Terms

| Term | Definition | Context |
|------|------------|---------|
| Finding | a reason the build refuses to write, with the note path | copy, guards |
| `yamlPort` | Manabi's guarded YAML stringify/parse used by the build | ADR-2 |
