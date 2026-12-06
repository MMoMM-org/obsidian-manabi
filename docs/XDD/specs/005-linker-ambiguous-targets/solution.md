---
title: "Ambiguous automatic links: show every target, rank them, fall back in the own note"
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

## Constraints

- CON-1 **Platform:** Obsidian desktop and mobile, `minAppVersion` 1.15.0, `obsidian` typings 1.14.4; TypeScript strict, no `any`; CodeMirror 6 for Live Preview. No new runtime dependency.
- CON-2 **Spec 001 contracts stay valid:** ADR-4 (character trie, longest match, CM6 ViewPlugin over visible ranges, Reading-view post-processor, native delegation of `a.internal-link` for hover and click), AC-10.1 (files never change), AC-10.3 (no link to the own note), AC-10.5 (excluded folders), ADR-10 (declarative settings tab), ADR-15 (mockup as visual contract, live screenshots per mockup state).
- CON-3 **Performance budgets of spec 001 (solution.md Quality Requirements):** linker structure under 20 MB at 100k keys (measured 17.6 MB, 2.4 MB headroom); Live Preview update at most 4 ms desktop / 8 ms mobile per 50-line viewport; one-note patch under 5 ms. Perf tests warn only and never gate a build (`docs/ai/memory/tools.md`).
- CON-4 **Settings compatibility:** `schemaVersion` stays 1; existing `linker.enabled` and `linker.excludedFolders` values are kept on update; data from a newer schema keeps the read-only tab.
- CON-5 **Popout windows:** every DOM element and listener uses the document of the link it belongs to (`el.doc`, `el.win`), never the global `document`.
- CON-6 **Process:** TDD per `src/CLAUDE.md`; clickable mockup states approved before UI implementation (user rule, ADR-15 of spec 001).

## Implementation Context

**IMPORTANT**: You MUST read and analyze ALL listed context sources to understand constraints, patterns, and existing architecture.

### Required Context Sources

#### Documentation Context
```yaml
- doc: docs/XDD/specs/005-linker-ambiguous-targets/requirements.md
  relevance: CRITICAL
  why: "The 30 acceptance criteria this design satisfies (F1–F6)"

- doc: docs/XDD/specs/001-manabi-core/solution.md
  relevance: CRITICAL
  sections: ["Implementation Examples: Longest-match linking (:812-828)", "ADR-4 (:1069)", "ADR-10, ADR-15", "Quality Requirements (:1131-1135)", "Settings shape (:486)"]
  why: "Linker architecture, budgets and contracts this feature extends"

- doc: docs/XDD/specs/001-manabi-core/requirements.md
  relevance: HIGH
  sections: ["Feature 10 (:233-245)"]
  why: "Existing linking behaviour that must keep working"

- doc: docs/XDD/specs/001-manabi-core/mockups/index.html
  relevance: HIGH
  sections: ["SCREENS registry (:796-827)", "linker(s) (:705-718)", "settings(s) (:720-)"]
  why: "Visual contract to extend with the new states"

- doc: docs/ai/memory/tools.md
  relevance: MEDIUM
  why: "Perf-test rules and the recorded linker baseline (17.6 MB, 1.3 ms)"

- url: https://github.com/vschroeter/obsidian-virtual-linker (v1.5.2, linker/virtualLinkDom.ts, styles.css)
  relevance: LOW
  why: "Reference for the numbered-target markup `[1|2]` (Feature 6)"
```

#### Code Context
```yaml
- file: src/core/linker/trie.ts
  relevance: CRITICAL
  why: "Owner ranking (`outranks`), node layout (`owners` sentinel), `scan` and `Match`"

- file: src/core/linker/exclude.ts
  relevance: CRITICAL
  why: "`linkMatches` drops own-note matches today (:108)"

- file: src/services/Linker.ts
  relevance: CRITICAL
  why: "Generation (settings → trie), `setTarget`, `reconfigure`, `LinkerConfig` snapshot"

- file: src/services/autoLink.ts
  relevance: HIGH
  why: "Anchor builder shared by both renderers"

- file: src/services/linker-cm6.ts
  relevance: HIGH
  why: "Live Preview widget, eventHandlers, hover source registration"

- file: src/services/linker-reading.ts
  relevance: HIGH
  why: "Reading-view post-processor and re-render on linker change"

- file: src/composition.ts
  relevance: HIGH
  why: "`linkerKey` decides when settings changes rebuild the trie (:139-164)"

- file: src/core/settings.ts
  relevance: HIGH
  why: "`Settings.linker`, defaults, `readSettings` readers"

- file: src/ui/settings/definitions/linking.ts, src/ui/settings/definitions/templates.ts, src/ui/settings/SettingsTab.ts
  relevance: HIGH
  why: "Current Linking group; `type: \"page\"` precedent; read-only and restructuring keys"

- file: src/ui/commands.ts
  relevance: MEDIUM
  why: "Command registration conventions (`editorCallback`)"

- file: styles.css (:1000-1013)
  relevance: MEDIUM
  why: "Auto-link styling (dotted underline)"

- file: test/core/linker/trie.test.ts, test/core/linker/exclude.test.ts, test/services/linker-cm6*.test.ts, test/services/linker-reading.test.ts, test/services/linker-cm6.harness.ts, test/ui/settings/SettingsTab.linking.test.ts, test/ui/settings/harness.ts, test/perf/linker.test.ts, test/live/linker.test.ts, test/live/screenScenarios.ts, test/live-unit/mockups.test.ts
  relevance: HIGH
  why: "Existing tests and harnesses to extend"

- file: node_modules/obsidian/obsidian.d.ts
  relevance: MEDIUM
  sections: ["Menu (:6220-6430)", "registerHoverLinkSource (:7221)", "SettingDefinitionList.onReorder (:8802-8819)", "SettingDefinitionPage (:8847-8909)"]
  why: "APIs used by the new UI"
```

#### External APIs

```yaml
- service: Obsidian Page preview (core plugin)
  doc: obsidian.d.ts registerHoverLinkSource; workspace event "hover-link"
  relevance: HIGH
  why: "Previews for strip entries; a new hover source with its own Mod setting"
```

### Implementation Boundaries

- **Must Preserve:** single-target automatic links render and behave exactly as today (`a.internal-link.mnb-auto-link`, native hover and click); longest-match semantics; exclusions (code, properties, cursor line, existing links, frontmatter, excluded folders, 500 KB limit); `fallbackEvents` option of `registerLivePreviewLinker`; settings read-only mode; existing perf budgets.
- **Can Modify:** `Match` shape, `LinkTrie` internals and constructor, `linkMatches`, `createAutoLink`, `AutoLinkWidget`, `LinkerConfig`, `linkingItems`, `linkerKey`, auto-link CSS, the 001 mockup and screenshot scenarios.
- **Must Not Touch:** note files (linking never writes), the index (`VaultIndexService`) and `NoteSummary`, other settings sections, `schemaVersion`.

### External Interfaces

#### System Context Diagram

```mermaid
graph TB
    Reader[Reading learner] -->|hover, click, long-press, right-click, command| Manabi
    Curator[Vault curator] -->|settings page Linking| Manabi
    Manabi[Manabi linker] -->|hover-link event, source manabi-targets| PagePreview[Obsidian Page preview]
    Manabi -->|openLinkText| Workspace[Obsidian workspace]
    Manabi -->|Menu| ObsidianMenu[Obsidian Menu]
    Index[(VaultIndexService)] -->|NoteSummary: path, title, aliases, kind| Manabi
    Settings[(data.json settings.linker)] --> Manabi
```

#### Interface Specifications

```yaml
inbound:
  - name: "Pointer and keyboard events on automatic links"
    type: DOM events (CM6 eventHandlers in Live Preview, element listeners in Reading view)
    data_flow: "click, auxclick, mouseover/mouseout, contextmenu, pointerdown/move/up/cancel, keydown (Enter)"
  - name: "Command 'Show all targets of the link at the cursor'"
    type: Obsidian command (editorCheckCallback)
    data_flow: "Editor + cursor offset → menu"
  - name: "Settings page 'Linking'"
    type: Obsidian declarative settings (type: page)
    data_flow: "kindOrder, numberedTargets, enabled, excludedFolders"

outbound:
  - name: "Page preview"
    type: workspace.trigger("hover-link", {event, source, hoverParent, targetEl, linktext, sourcePath})
    data_flow: "Preview of a strip entry"
    criticality: HIGH
  - name: "Open note"
    type: workspace.openLinkText(linktext, sourcePath, newLeaf)
    data_flow: "Open primary target or chosen target"
    criticality: HIGH
  - name: "Context menu"
    type: obsidian Menu (showAtMouseEvent / showAtPosition)
    data_flow: "Target list for right-click and the command"
    criticality: MEDIUM

data:
  - name: "Plugin settings (data.json)"
    type: Obsidian plugin data
    data_flow: "settings.linker.kindOrder, settings.linker.numberedTargets (new keys)"
```

### Cross-Component Boundaries

- **API Contracts:** `registerLivePreviewLinker(plugin, linker, options)` and `registerReadingLinker(plugin, linker)` keep their signatures; `Linker` keeps `config`, `shouldLink`, `onChange`, `reconfigure`.
- **Team Ownership:** single maintainer.
- **Shared Resources:** the `LinkTrie` snapshot is shared read-only by both renderers and the command.
- **Breaking Change Policy:** `Match.target` stays (primary target), `targets` is added; internal callers updated in the same change.

### Project Commands

```bash
Install: npm install
Dev:     npm run dev
Test:    npm test                      # vitest unit tests
Lint:    npm run lint                  # eslint src/ + stylelint styles.css
Build:   npm run build                 # tsc --noEmit + esbuild production
Perf:    npm run test:perf             # warns only; run only on the user's go
Live:    npm run build && npm run test:live   # CDP live tests incl. mockup screenshots
Mutation: npm run test:mutation:core   # optional PR-readiness gate for core/linker
```

## Solution Strategy

- **Architecture Pattern:** extend the existing layered linker (pure core → services → UI) without new layers. The pure core (`trie`, `exclude`) learns ranking and target lists; one new service module owns every interaction with an ambiguous link (strip, menu, open, long-press); both renderers only route DOM events to it.
- **Integration Approach:**
  1. The trie stores each owner's kind and ranks owners by title/alias, configured kind order, path.
  2. `scan`/`linkMatches` return every ranked target per match; `linkMatches` removes the own note and keeps the match when another target remains.
  3. `createAutoLink` draws a single-target link as today and an ambiguous link as a Manabi-controlled element (double underline, no `internal-link` class, optional numbers).
  4. `linker-targets` handles click (primary), hover (strip), long-press (strip), right-click (menu) and the command.
  5. Settings gain `kindOrder` (rebuilds the trie through the existing `reconfigure`) and `numberedTargets` (redraw only); the Linking group becomes a settings page.
- **Justification:** the trie already keeps every owner of a shared key in rank order, so ranking and target lists are a local change to the core. Keeping single-target links untouched protects ADR-4's verified native behaviour, and only ambiguous links — a small share — get new behaviour.
- **Key Decisions:** ADR-1 to ADR-6 below (all confirmed 2026-12-03).

## Building Block View

### Components

```mermaid
graph LR
    Index[(VaultIndexService)] --> Linker
    Settings[(settings.linker)] --> Linker
    Linker -->|LinkerConfig: trie, display| LP[linker-cm6 Live Preview]
    Linker -->|LinkerConfig| RV[linker-reading Reading view]
    Trie[core/linker/trie ranking + scan] --> Exclude[core/linker/exclude linkMatches]
    Linker --> Trie
    LP --> Exclude
    RV --> Exclude
    LP --> AutoLink[autoLink createAutoLink]
    RV --> AutoLink
    LP -->|events| Targets[linker-targets controller]
    RV -->|events| Targets
    Command[command: show all targets] --> Exclude
    Command --> Targets
    Targets --> Strip[TargetStrip]
    Targets --> Menu[Obsidian Menu]
    Strip -->|hover-link| Preview[Page preview]
    Targets -->|openLinkText| WS[Workspace]
    SettingsPage[settings: Linking page] --> Settings
```

| Component | Responsibility (single owner) | PRD |
|---|---|---|
| `core/linker/trie.ts` | Owner ranking (title > alias > kind order > path), kind per owner, ranked targets per match | F1 |
| `core/linker/exclude.ts` | Own-note removal and fallback; definition of "ambiguous" (≥ 2 targets after removal) | F3 |
| `services/Linker.ts` + `composition.ts` | Builds the trie with the configured kind order; publishes display options; rebuild vs redraw decision | F1 (order change live), F6 (redraw) |
| `services/autoLink.ts` | DOM of an automatic link: single, ambiguous (marker, accessible name), numbered targets | F2 marker + a11y, F6 |
| `services/linker-targets.ts` (NEW) | Interaction with ambiguous links: open primary, strip (show/hide/position/preview/open), long-press, menu, command | F2 strip, F5 |
| `services/linker-cm6.ts` | Live Preview: draw widgets, route events to `linker-targets`, close strip on doc/viewport change | F2 (LP parity) |
| `services/linker-reading.ts` | Reading view: draw links, route events to `linker-targets` | F2 (RV parity) |
| `ui/settings/definitions/linking.ts` + `core/settings.ts` | Linking page, new settings keys, defaults and validation | F4 |
| `styles.css` | Double underline, strip, numbers | F2, F6 |

### Directory Map

**Component**: linker core
```
src/core/linker/
├── trie.ts        # MODIFY: LinkKind, Owner.kind, kind-aware outranks, LinkTrie options {kindOrder}, setNote(path, terms, kind), Match.targets
└── exclude.ts     # MODIFY: linkMatches removes ownPath from targets, keeps match with remaining targets
```

**Component**: linker services
```
src/services/
├── Linker.ts          # MODIFY: generation passes kindOrder and kind; LinkerConfig.display; refreshDisplay()
├── autoLink.ts        # MODIFY: createAutoLink(text, targets, display); targetsOf(el); AMBIGUOUS_CLASS
├── linker-targets.ts  # NEW: TargetController, TargetStrip, long-press, showTargetMenu, targets command
├── linker-cm6.ts      # MODIFY: AutoLinkWidget(text, targets, numbered); eventHandlers route to controller
└── linker-reading.ts  # MODIFY: pass targets/display; bind controller to ambiguous links
src/composition.ts     # MODIFY: linkerKey without numberedTargets; displayKey → linker.refreshDisplay()
src/main.ts            # MODIFY: create TargetController, register hover source + command, pass to renderers
```

**Component**: settings
```
src/core/settings.ts                     # MODIFY: linker.kindOrder, linker.numberedTargets, defaults, readers
src/ui/settings/definitions/linking.ts   # MODIFY: linkingItems → one page "Linking"
```

**Component**: styles, mockup, tests
```
styles.css                                            # MODIFY: .mnb-ambiguous, .mnb-target-strip, .mnb-target-numbers
docs/XDD/specs/001-manabi-core/mockups/index.html     # MODIFY: linker states + settings page state
test/core/linker/{trie,exclude}.test.ts               # MODIFY
test/services/linker-targets.test.ts                  # NEW
test/services/linker-cm6*.test.ts, linker-reading.test.ts, Linker.test.ts   # MODIFY
test/ui/settings/SettingsTab.linking.test.ts          # MODIFY
test/core/settings.test.ts                            # MODIFY
test/perf/linker.test.ts                              # MODIFY: shared-key scenario
test/live/linker.test.ts, test/live/screenScenarios.ts, test/live/fixtures.ts   # MODIFY: ambiguous fixtures + scenarios
```

### Interface Specifications

#### Interface Documentation References

```yaml
interfaces:
  - name: "Linker contracts of spec 001"
    doc: docs/XDD/specs/001-manabi-core/solution.md (ADR-4, Linker ↔ VaultIndexService)
    relevance: CRITICAL
    why: "Unchanged public behaviour for single-target links"
```

#### Data Storage Changes

```yaml
data.json → settings.linker (schemaVersion stays 1):
  existing: enabled: boolean | null      # unchanged
  existing: excludedFolders: string[]    # unchanged
  ADD: kindOrder: ("vocab" | "grammar" | "kanji")[]   # default ["vocab","grammar","kanji"]; valid only as a permutation of the three, otherwise the default
  ADD: numberedTargets: boolean          # default false
migration: none; readSettings fills missing keys from defaults (readSection), so updated installs keep enabled/excludedFolders and get the defaults.
```

#### Internal API Changes

No HTTP endpoints. Module-level contracts:

```typescript
// core/linker/trie.ts
export type LinkKind = "vocab" | "grammar" | "kanji";
export const LINK_KIND_IDS: readonly LinkKind[] = ["vocab", "grammar", "kanji"]; // fixed index for the sole-owner code
export interface LinkTarget { readonly path: string; readonly kind: LinkKind }
export interface Match { from: number; to: number; target: string; targets: readonly LinkTarget[] } // target === targets[0].path
export interface LinkTrieOptions { kindOrder?: readonly LinkKind[] }       // default vocab, grammar, kanji
export class LinkTrie {
  constructor(options?: LinkTrieOptions);
  setNote(path: string, terms: readonly LinkTerm[], kind: LinkKind): void; // CHANGED: kind added
  removeNote(path: string): void;
}
export interface NoteTerms { path: string; kind: LinkKind; terms: readonly LinkTerm[] } // CHANGED: kind added
export function buildTrie(notes: Iterable<NoteTerms>, options?: LinkTrieOptions): LinkTrie;
export function scan(text: string, trie: LinkTrie, from?: number): Match[];

// core/linker/exclude.ts
export function linkMatches(text: string, trie: LinkTrie, ctx: LinkContext): Match[];
// CHANGED: removes ctx.ownPath from match.targets; drops the match only when no target remains; target = targets[0].path

// services/Linker.ts
export interface LinkerDisplay { readonly numberedTargets: boolean }
export interface LinkerConfig { readonly enabled: boolean; readonly trie: LinkTrie; readonly display: LinkerDisplay; readonly version: number }
class Linker { refreshDisplay(): void } // NEW: publishes a new snapshot when display settings changed; no rebuild

// services/autoLink.ts
export const AMBIGUOUS_CLASS = "mnb-ambiguous";
export function createAutoLink(text: string, targets: readonly LinkTarget[], display: LinkerDisplay): HTMLElement;
//   1 target  → a.internal-link.mnb-auto-link (unchanged)
//   ≥2 targets → a.mnb-auto-link.mnb-ambiguous[role=link][tabindex=0][aria-label="<text>, <n> targets"][data-href=<primary>]
//                 wrapped with span.mnb-target-numbers when display.numberedTargets
export function targetsOf(el: Element): readonly LinkTarget[] | null; // WeakMap lookup for ambiguous anchors

// services/linker-targets.ts (NEW)
export const TARGETS_HOVER_SOURCE = "manabi-targets";
export interface TargetHost { workspace: Workspace; sourcePath: string; hoverParent: HoverParent }
export class TargetController extends Component {
  open(link: HTMLElement, host: TargetHost, event: MouseEvent | KeyboardEvent): void;   // primary target
  pointerEnter(link: HTMLElement, host: TargetHost): void;   // desktop: show strip
  pointerLeave(link: HTMLElement): void;                     // schedule hide (grace)
  contextMenu(link: HTMLElement, host: TargetHost, event: MouseEvent): void; // desktop: menu; mobile: strip
  pointerDown(link: HTMLElement, host: TargetHost, event: PointerEvent): void; // long-press start (touch/pen)
  hideStrip(): void;                                          // doc change, scroll, linker change, unload
  showMenuAt(targets: readonly LinkTarget[], host: TargetHost, position: { x: number; y: number; doc: Document }): void;
}
export function registerTargetCommand(plugin: Plugin, linker: LinkerFeed, controller: TargetController): void;
```

#### Application Data Models

```pseudocode
ENTITY: Owner (core/linker/trie.ts, MODIFIED; transient: built by ownersOf while ranking/merging, never stored)
  FIELDS: path: string; isTitle: boolean; + kind: LinkKind (NEW)

ENTITY: TrieNode (MODIFIED, no new field)
  ~ owners: PackedOwners | number | null   (CHANGED: the number encodes the sole owner; PackedOwners = flat ranked [path, code, path, code, …] of a shared key; see Implementation Examples)

ENTITY: LinkTarget (NEW): path, kind — what a match exposes per target

ENTITY: LinkerConfig (MODIFIED): + display: LinkerDisplay

ENTITY: Settings.linker (MODIFIED): + kindOrder, + numberedTargets
```

#### Integration Points

```yaml
- from: Linker
  to: LinkTrie
  data_flow: "new LinkTrie({ kindOrder: settings.linker.kindOrder }); setNote(summary.path, terms, summary.kind) for vocab/grammar/kanji"
- from: linker-cm6 / linker-reading
  to: linker-targets (TargetController)
  data_flow: "DOM events on a.mnb-ambiguous + TargetHost (workspace, sourcePath, hoverParent)"
- from: TargetController
  to: Obsidian Page preview
  data_flow: "hover-link {source: 'manabi-targets', hoverParent: TargetStrip, targetEl: entry, linktext, sourcePath}"
- from: composition.settingsChanged
  to: Linker
  data_flow: "trie key changed → reconfigure(); display key changed → refreshDisplay()"
```

### Implementation Examples

#### Example: Ranking with the sole-owner code (trie.ts)

**Why this example**: ranking must stay inside the 20 MB budget (2.4 MB headroom). Kind is stored without a new node field: a sole owner's kind and title flag are packed into the existing `owners` slot as a small number, and a shared key holds its ranked owners as one flat `[path, code, …]` array using the same code (no `Owner` objects at rest).

```typescript
// owners slot: null = no key ends here; number = sole owner code; PackedOwners = [path, code, path, code, …] for two or more owners (ranked)
// code = 1 + kindIndex * 2 + (isTitle ? 1 : 0)    kindIndex from LINK_KIND_IDS (fixed, not the user order)
const soleCode = (o: Owner) => 1 + LINK_KIND_IDS.indexOf(o.kind) * 2 + (o.isTitle ? 1 : 0);
const fromCode = (path: string, code: number): Owner => ({
  path, isTitle: (code - 1) % 2 === 1, kind: LINK_KIND_IDS[Math.floor((code - 1) / 2)]!,
});

class LinkTrie {
  private readonly rank: (kind: LinkKind) => number; // index in options.kindOrder
  private outranks(a: Owner, b: Owner): boolean {
    if (a.isTitle !== b.isTitle) return a.isTitle;
    const ra = this.rank(a.kind), rb = this.rank(b.kind);
    if (ra !== rb) return ra < rb;
    return a.path < b.path;
  }
}
```

**Traced walkthrough** (default order vocab, grammar, kanji):

| Notes | Key さん owners after insert | Primary |
|---|---|---|
| `Vocab/さん.md` (vocab, title) | code = 1 + 0·2 + 1 = 2 → sole, title, vocab | `Vocab/さん.md` |
| + `Kanji/山.md` (kanji, alias さん) | packed: [さん.md (title, vocab), 山.md (alias, kanji)] — title wins | `Vocab/さん.md` |
| + `Grammar/〜さん.md` (grammar, alias さん) | [さん.md (title), 〜さん.md (alias, rank 1), 山.md (alias, rank 2)] | `Vocab/さん.md` |
| remove `Vocab/さん.md` | [〜さん.md, 山.md] — grammar before kanji | `Grammar/〜さん.md` |
| kindOrder = kanji, vocab, grammar (rebuild) | [山.md (rank 0), 〜さん.md (rank 2)] | `Kanji/山.md` |

#### Example: Own-note fallback (exclude.ts)

```typescript
export function linkMatches(text: string, trie: LinkTrie, ctx: LinkContext): Match[] {
  const out: Match[] = [];
  for (const part of includedRanges({ from: 0, to: text.length }, ctx.excluded)) {
    for (const match of scan(text.slice(part.from, part.to), trie, part.from)) {
      const targets = ctx.ownPath === null ? match.targets : match.targets.filter((t) => t.path !== ctx.ownPath);
      if (targets.length === 0) continue;               // only the own note owns it: no link (AC-10.3)
      out.push({ from: match.from, to: match.to, target: targets[0]!.path, targets });
    }
  }
  return out;
}
```

**Traced walkthrough:**

| Own note | Text | scan targets | Result |
|---|---|---|---|
| `Vocab/さん.md` | 田中さん | [さん.md, 山.md] | link → `Kanji/山.md`, 1 target → plain link, no marker (PRD F3.3) |
| `Vocab/さん.md` | 田中さん | [さん.md, 〜さん.md, 山.md] | link, targets [〜さん.md, 山.md] → ambiguous |
| `Vocab/食べ物.md` | 食べ物 | [食べ物.md] (longest) | dropped; 食べ is not retried because `scan` resumes after the longest match (PRD F3.4) |
| `Notes/x.md` | 田中さん | [さん.md, 山.md] | ambiguous, primary さん.md |

#### Example: Strip lifecycle and preview (linker-targets.ts)

**Why this example**: the strip, the word and the preview popover must count as one hover area, or the popover's anchor is removed under it (Obsidian moves an orphaned popover to the top-left corner).

```typescript
class TargetStrip implements HoverParent {
  hoverPopover: HoverPopover | null = null;
  private hideTimer: number | null = null;
  show(link: HTMLElement, targets: readonly LinkTarget[], host: TargetHost): void {
    // one element per window: created in link.doc.body, reused; entries rebuilt
    // position: above link.getBoundingClientRect(); below when there is no room above
    // entry: <a class="mnb-target-entry" data-href> "1 さん · vocab"
    //   mouseover → host.workspace.trigger("hover-link", { event, source: TARGETS_HOVER_SOURCE, hoverParent: this, targetEl: entry, linktext, sourcePath: host.sourcePath })
    //   click/auxclick → host.workspace.openLinkText(linktext, host.sourcePath, Keymap.isModEvent(event) || event.button === 1)
    // while shown: doc listeners (capture) for scroll, pointerdown outside, keydown Escape → hide()
  }
  scheduleHide(): void { /* 300 ms; cancelled by pointer entering link, strip or this.hoverPopover?.hoverEl */ }
  hide(): void { /* remove listeners, detach element, clear timer */ }
}
```

#### Test Examples as Interface Documentation

```typescript
describe("linkMatches own-note fallback", () => {
  it("links to the next owner when the own note owns the term", () => {
    const trie = buildTrie([
      { path: "Vocab/さん.md", kind: "vocab", terms: [{ key: "さん", source: "title" }] },
      { path: "Kanji/山.md", kind: "kanji", terms: [{ key: "さん", source: "alias" }] },
    ]);
    const [m] = linkMatches("田中さん", trie, { excluded: [], ownPath: "Vocab/さん.md" });
    expect(m).toMatchObject({ from: 2, to: 4, target: "Kanji/山.md" });
    expect(m!.targets).toEqual([{ path: "Kanji/山.md", kind: "kanji" }]);
  });
});
```

## Runtime View

### Primary Flow

#### Primary Flow: Hover an ambiguous word, preview and open a target

1. Renderer draws `a.mnb-auto-link.mnb-ambiguous` (no `internal-link`, so Obsidian adds no preview or click of its own).
2. Pointer enters the word → renderer calls `controller.pointerEnter(link, host)` → strip shows above the word.
3. Pointer rests on entry 2 → strip triggers `hover-link` with source `manabi-targets` → Page preview shows `Kanji/山.md` (no Mod needed by default).
4. User clicks entry 2 → `openLinkText("Kanji/山", sourcePath, newLeaf)` → strip hides.

```mermaid
sequenceDiagram
    actor User
    participant R as Renderer (LP / Reading)
    participant C as TargetController
    participant S as TargetStrip
    participant P as Page preview
    participant W as Workspace
    User->>R: pointer enters さん
    R->>C: pointerEnter(link, host)
    C->>S: show(link, targetsOf(link), host)
    User->>S: pointer rests on "2 山 · kanji"
    S->>P: trigger hover-link (source manabi-targets)
    User->>S: click entry 2
    S->>W: openLinkText("Kanji/山", sourcePath, mod)
    S->>S: hide()
```

#### Secondary flows

- **Click on the ambiguous word:** `controller.open(link, host, event)` → `openLinkText(primary, sourcePath, Keymap.isModEvent(event) || middle button)`; Live Preview keeps the existing `mousedown` `preventDefault` so the cursor stays off the line.
- **Keyboard (Reading view):** the anchor has `tabindex=0`; Enter → `open`; Shift+F10 / Menu key → `contextmenu` → menu at the anchor rect.
- **Right-click (desktop):** `contextmenu` → `preventDefault`, `stopPropagation` → `Menu` with one item per target (`"1 さん · vocab"`), `showAtMouseEvent`; item click → `openLinkText(..., Keymap.isModEvent(evt))`; `onHide` returns focus to the editor (Live Preview) or the anchor (Reading view).
- **Long-press (touch/pen pointer):** `pointerdown` starts a 500 ms timer; move > 10 px, `pointerup` or `pointercancel` cancels; on fire → strip shows and the next `click` on the link is swallowed. A `contextmenu` from a touch long-press (Android) also shows the strip. A short tap → `open` (primary).
- **Command:** `editorCheckCallback`: `EditorView.findFromDOM(view.contentEl.querySelector(".cm-editor"))`; line text at the cursor → `linkMatches(lineText, trie, {excluded: [], ownPath})`; match whose range contains or touches the cursor column → `showMenuAt(targets, host, view.coordsAtPos(lineFrom + match.from))`; no match → `Notice("No automatic link at the cursor.")`. Available only in Live Preview/Source of a Markdown view and when linking is on for the note (`shouldLink`).
- **Settings change:** kindOrder/enabled/excludedFolders/folders change `linkerKey` → `reconfigure()` (rebuild, atomic swap, `onChange`); numberedTargets changes `displayKey` → `refreshDisplay()` → `onChange` without rebuild; both renderers redraw on `onChange` (facet swap / coalesced Reading re-render); the controller hides any open strip on `onChange`.

### Error Handling

- **Target note deleted or renamed while the strip is open:** index change → trie patch → `onChange` → strip hides; the next hover reads the new targets. Strip and menu therefore never offer a path the trie no longer holds.
- **Page preview core plugin disabled:** `hover-link` has no listener; entries still open on click. No error.
- **Popout window:** strip and listeners live in `link.doc`; a strip open in another window hides when a new one opens (one visible strip per controller, PRD Rule 5).
- **Invalid `kindOrder` in data.json** (missing kind, duplicate, unknown): reader falls back to the default order; no notice (consistent with other readers).
- **Newer schema (read-only):** page rendered with disabled controls via `asReadOnly` (lists and pages recurse).
- **Command without an EditorView** (e.g. Reading mode): `editorCheckCallback` returns false, the command is hidden.

### Complex Logic

```
ALGORITHM: Ranked targets for a key (insert)
INPUT: node, owner {path, isTitle, kind}
1. owners = node.owners is PackedOwners ? ownersOf(node) (unpack to Owner[]) : node.owners is number ? [fromCode(node.path, code)] : []
2. insert owner at first index i where not outranks(owners[i], owner)      // title > alias > rank(kind) > path
3. if owners.length == 1: node.path = owner.path; node.owners = soleCode(owner)
   else: node.path = owners[0].path; node.owners = pack(owners)   // flat [path, code, …], exact length
REMOVE: filter by path, then the same step 3 (or null when empty)

ALGORITHM: targets of a match (scan)
- node.owners is PackedOwners → targets = targetsOf(node): one {path: pathAt(i), kind: kind of codeAt(i)} per pair   // shared keys only
- node.owners is number → targets = [{ path: node.path, kind: fromCode(...).kind }]
```

## Deployment View

No change: shipped in the plugin bundle (`main.js`, `styles.css`) through the existing semantic-release flow. Settings migrate implicitly (defaults). The new hover source "Manabi link targets" appears in Obsidian's Page preview settings after the update.

## Cross-Cutting Concepts

### Pattern Documentation

```yaml
- pattern: Pure core / thin services / declarative settings (spec 001 ADR-4, ADR-10)
  relevance: CRITICAL
  why: "Ranking and fallback stay pure and unit-tested; UI wiring stays thin"
- pattern: Facet swap + workspace.updateOptions() for Live Preview reconfigure (spec 001)
  relevance: HIGH
  why: "Display changes reach editors without rebuilding the trie"
- pattern: Mockup-first with live screenshot scenarios (spec 001 ADR-15)
  relevance: HIGH
  why: "Every new mockup state needs a screenshot scenario or an UNREACHABLE entry"
```

### User Interface & UX

**Information Architecture:**
- Navigation: Settings → Manabi → "Linking" (page; main page shows "On" / "Off" / "Off — Virtual Linker" as display value).
- Content Organization (page): Automatic links toggle · Virtual Linker warning · Excluded folders (help + list) · Target order (reorderable list: Vocab, Grammar, Kanji) · Numbered targets toggle.
- User Flows: see Runtime View.

**Design System:**
- Components: Obsidian `Menu`, settings `page`/`list` (`onReorder`), Page preview.
- Tokens: `--link-color`, `--link-color-hover`, `--background-primary`, `--background-modifier-border`, `--shadow-s`, `--radius-s`, `--font-ui-smaller`.
- Patterns: double underline for ambiguous (`border-bottom: 3px double currentcolor`, replaces the dotted 1px), strip as a small popover-like box with entries `n title · kind`.

**Interaction Design:**
- State: one strip per controller; entries rebuilt per show.
- Feedback: hover highlight on entries; strip hides on leave (300 ms grace), scroll, edit, Escape, outside pointerdown, linker change.
- Accessibility: ambiguous anchor `role=link`, `tabindex=0`, `aria-label="<text>, <n> targets"`; numbers `aria-hidden` (strip and menu are the accessible route); keyboard via Enter, Shift+F10/Menu key (Reading view) and the command (Live Preview); marker is not colour-only (double line).

```
Reading view / Live Preview (desktop hover)
  ┌──────────────────────────────┐
  │ 1 さん · vocab   2 山 · kanji │   ← entries: hover = preview, click = open
  └──────────────────────────────┘
  田中さんは先生です。
      ═══                           ← double underline = several targets

Numbered targets on:   田中さん[1|2]は先生です。
```

```mermaid
stateDiagram-v2
    [*] --> Hidden
    Hidden --> Shown: pointer enters ambiguous word / long-press
    Shown --> Pending: pointer leaves word, strip and popover
    Pending --> Shown: pointer re-enters within 300 ms
    Pending --> Hidden: 300 ms elapsed
    Shown --> Hidden: entry clicked / Escape / scroll / edit / outside pointerdown / linker change
```

### System-Wide Patterns

- Security: text-only DOM (`createEl`, `setText`), no `innerHTML`; no data leaves the vault.
- Error Handling: see Runtime View; no thrown errors in event handlers (guards return early).
- Performance: ambiguous-only work; sole-owner keys get no extra memory; matches allocate one `targets` array.
- i18n/L10n: UI strings in English like the rest of the plugin; kind labels `vocab`/`grammar`/`kanji`.
- Logging/Auditing: none (no telemetry).

## Architecture Decisions

- [x] ADR-1 Ranking inside the trie: owners carry `kind`; `outranks` = title > alias > configured kind order > path; kind order is a `LinkTrie` option, so a change rebuilds through the existing `reconfigure()`. `Match` gains `targets` (ranked, ≥ 1); `target` stays the primary. `linkMatches` removes the own note from `targets` and drops a match only when none remain.
  - Rationale: the trie already ranks owners per key; ranking once at insert keeps `scan` cheap; the fallback becomes a filter.
  - Trade-offs: changing the kind order costs a full time-sliced rebuild (two tries in memory briefly); sole-owner kind is packed into the `owners` slot (small encode/decode code) to stay inside the memory budget. Shared keys are packed flat (`[path, code, …]`) for the same reason: T5.3 measured 20.5 MB > 20 MB with `Owner` objects, 18.4 MB after packing (2026-12-06).
  - User confirmed: 2026-12-03

- [x] ADR-2 Manabi handles the ambiguous word itself: ambiguous anchors drop the `internal-link` class, so Obsidian shows no preview and opens nothing for them; Manabi opens the primary target on click (`openLinkText`, Mod/middle → new tab) and shows the strip on hover. Single-target links are unchanged (native delegation, spec 001 ADR-4).
  - Rationale: PRD requires that hovering an ambiguous word shows only the strip; native delegation cannot be suppressed per link otherwise.
  - Trade-offs: Manabi re-implements click for ambiguous words (small, tested); Obsidian's own link context menu does not appear on ambiguous words.
  - User confirmed: 2026-12-03

- [x] ADR-3 Strip previews through a separate hover source `manabi-targets` ("Manabi link targets", `defaultMod: false`): strip entries live outside the note DOM, so Manabi triggers `hover-link` itself with the strip as `hoverParent`. Numbered targets stay inside the text as plain `a.internal-link` and use native behaviour.
  - Rationale: the strip exists to preview targets, so preview without Mod is the default; users can require Mod in Page preview settings.
  - Trade-offs: a second hover source in Page preview settings; the strip must treat its popover as part of its hover area.
  - User confirmed: 2026-12-03 (incl. "without Mod")

- [x] ADR-4 One floating strip element per window, owned by `TargetController`: positioned at the word (above, else below), closes on leave (300 ms grace incl. popover), scroll, edit, linker change, Escape, outside pointerdown. Mobile: long-press (500 ms pointer timer, or a touch `contextmenu`) opens the strip; desktop right-click opens an Obsidian `Menu`.
  - Rationale: floating avoids reflow of dense Japanese text (Virtual Linker's hover swap reflows); one element keeps DOM and listeners minimal.
  - Trade-offs: own long-press handling must be verified on iOS and Android.
  - User confirmed: 2026-12-03

- [x] ADR-5 Settings: `linker.kindOrder` (default vocab, grammar, kanji; permutation-validated) and `linker.numberedTargets` (default false); no schema bump. `linkerKey` (rebuild) covers enabled, excludedFolders, kindOrder, folders; `numberedTargets` only redraws via `Linker.refreshDisplay()`. The Linking group becomes a `type: "page"`; kind order is a `list` with `onReorder` (plus move buttons if drag is not usable on mobile).
  - Rationale: reuses the defaults-merging reader and the Templates page precedent; display toggles should not rebuild a 100k-key trie.
  - Trade-offs: a second settings key in composition (`displayKey`).
  - User confirmed: 2026-12-03

- [x] ADR-6 Command "Show all targets of the link at the cursor": `EditorView.findFromDOM`, `linkMatches` on the cursor line, menu at `coordsAtPos`.
  - Rationale: the cursor line has no rendered links (AC-10.3 cursor exclusion), so the command computes matches instead of reading the DOM; `findFromDOM` is typed CM6 API (no access to private `editor.cm`).
  - Trade-offs: the menu is positioned from text coordinates, not from a link element.
  - User confirmed: 2026-12-03

## Quality Requirements

- **Performance:** spec 001 budgets unchanged and measured with a shared-key scenario (10 % of keys owned by 2–3 notes of mixed kinds): structure < 20 MB at 100k keys; Live Preview update ≤ 4 ms desktop / ≤ 8 ms mobile per 50-line viewport; one-note patch < 5 ms. Strip show ≤ 16 ms (one frame) for up to 20 targets. Warn-only (`npm run test:perf`), run on the user's go.
- **Usability:** text never reflows on hover (strip floats; numbers, when on, are always visible); strip and menu entries show number, title and kind in ranking order.
- **Accessibility:** ambiguous links have an accessible name with the target count; every target is reachable without a pointer (Reading view keyboard, Live Preview command); the marker is not colour-only.
- **Reliability:** no strip outlives its link (hide on doc change, scroll, linker change, unload); all listeners removed on unload (`Component` children); popout-safe.
- **Security:** text-only DOM; no network.

## Acceptance Criteria

**F1 Ranked targets (PRD F1.1–F1.5)**
- [x] AC-1.1 IF a term is owned by one note as title and another as alias, THEN THE SYSTEM SHALL rank the title owner first regardless of kind order.
- [x] AC-1.2 WHERE the default kind order applies, THE SYSTEM SHALL rank owners of equal title/alias status vocab, then grammar, then kanji.
- [x] AC-1.3 IF two owners have equal status and kind, THEN THE SYSTEM SHALL rank them by file path.
- [x] AC-1.4 WHEN `linker.kindOrder` changes, THE SYSTEM SHALL rebuild the trie and redraw open Live Preview and Reading views without a restart.
- [x] AC-1.5 IF a note owns a term as title and alias, THEN THE SYSTEM SHALL list it once as a title owner.

**F2 Marker and strip (PRD F2.1–F2.10)**
- [x] AC-2.1 THE SYSTEM SHALL draw links with ≥ 2 targets with the `mnb-ambiguous` double underline and links with one target unchanged.
- [x] AC-2.2 WHEN the pointer enters an ambiguous word on desktop, THE SYSTEM SHALL show the strip above it (below when no room) listing every target as "n title · kind" in ranking order, without changing the text layout.
- [x] AC-2.3 WHEN the pointer enters an ambiguous word, THE SYSTEM SHALL NOT show a page preview for the word itself; single-target links keep Obsidian's preview.
- [x] AC-2.4 WHEN the pointer rests on a strip entry, THE SYSTEM SHALL trigger `hover-link` with source `manabi-targets` for that target; WHEN an entry is clicked, THE SYSTEM SHALL open it, in a new tab with Mod or middle button.
- [x] AC-2.5 WHEN an ambiguous word is clicked or activated with Enter, THE SYSTEM SHALL open the primary target (new tab with Mod or middle button).
- [x] AC-2.6 WHEN the pointer has left the word, the strip and the strip's preview for 300 ms, THE SYSTEM SHALL hide the strip.
- [ ] AC-2.7 WHEN a touch or pen pointer is held on an ambiguous word for 500 ms without moving more than 10 px, THE SYSTEM SHALL show the strip and swallow the following click; WHEN it is tapped briefly, THE SYSTEM SHALL open the primary target. (device check deferred to after release, T5.2; unit-tested)
- [x] AC-2.8 THE SYSTEM SHALL give an ambiguous link the accessible name "<text>, <n> targets".
- [x] AC-2.9 IF the entries do not fit on one line, THEN THE SYSTEM SHALL wrap the strip and list all entries, shortening long titles with an ellipsis.
- [x] AC-2.10 THE SYSTEM SHALL provide marker, strip, previews and clicks identically in Live Preview and Reading view.

**F3 Own-note fallback (PRD F3.1–F3.4)**
- [x] AC-3.1 WHEN a term in the current note is also owned by other notes, THE SYSTEM SHALL link it to them in ranking order and exclude the current note.
- [x] AC-3.2 IF only the current note owns the term, THEN THE SYSTEM SHALL not link it.
- [x] AC-3.3 IF exactly one other owner remains, THEN THE SYSTEM SHALL draw a single-target link without marker or strip.
- [x] AC-3.4 IF the current note is the only owner of the longest match, THEN THE SYSTEM SHALL NOT link a shorter term inside it.

**F4 Linking page (PRD F4.1–F4.4)**
- [x] AC-4.1 THE SYSTEM SHALL show one "Linking" page entry on the main settings page holding the automatic-links toggle, the Virtual Linker warning and button, the excluded folders, the target order and numbered targets; none of these remain on the main page.
- [x] AC-4.2 WHILE automatic links are off, THE SYSTEM SHALL show "Off" (or "Off — Virtual Linker") as the page's display value and disable target order and numbered targets.
- [x] AC-4.3 WHEN settings saved by an earlier version are loaded, THE SYSTEM SHALL keep `linker.enabled` and `linker.excludedFolders` and default `kindOrder` and `numberedTargets`; IF `kindOrder` is not a permutation of vocab, grammar, kanji, THEN THE SYSTEM SHALL use the default.
- [x] AC-4.4 WHILE settings come from a newer schema, THE SYSTEM SHALL render the Linking page read-only.

**F5 Menu and command (PRD F5.1–F5.4)**
- [x] AC-5.1 WHEN an ambiguous link is right-clicked on desktop, THE SYSTEM SHALL show a `Menu` listing every target as "n title · kind" in ranking order, open the chosen one (new tab with Mod), and prevent Obsidian's editor menu.
- [x] AC-5.2 WHEN the command "Show all targets of the link at the cursor" runs with the cursor inside or adjacent to an automatically linked term in a Markdown editor, THE SYSTEM SHALL show the same menu at the term; IF there is none, THEN THE SYSTEM SHALL show the notice "No automatic link at the cursor."
- [x] AC-5.3 WHEN the menu closes, THE SYSTEM SHALL return focus to the editor or the link.
- [x] AC-5.4 IF a link has one target, THEN THE SYSTEM SHALL add no menu and leave right-click to Obsidian.

**F6 Numbered targets (PRD F6.1–F6.3)**
- [x] AC-6.1 WHERE `linker.numberedTargets` is on, THE SYSTEM SHALL draw `[1|2…]` after every ambiguous link, one `a.internal-link` per target in ranking order.
- [x] AC-6.2 THE SYSTEM SHALL let each number use Obsidian's native hover preview and click for its target.
- [x] AC-6.3 WHEN `linker.numberedTargets` changes, THE SYSTEM SHALL redraw open views without rebuilding the trie, and the numbers SHALL be always visible.

**Edge cases (PRD Detailed Spec)**
- [x] AC-7.1 WHEN the linker publishes a change, the document changes, the view scrolls, Escape is pressed or a pointer goes down outside the strip, THE SYSTEM SHALL hide the strip.
- [x] AC-7.2 WHILE an input method composition is active, THE SYSTEM SHALL not show a strip.
- [x] AC-7.3 THE SYSTEM SHALL show at most one strip at a time and never list notes from excluded folders.

Evidence: T5.5 audit (plan/phase-5.md); spec-005 AC ids are referenced in test comments.

## Risks and Technical Debt

### Known Technical Issues

- iOS WKWebView may not deliver `contextmenu` for long-press; Android may open the link on release after a long-press (forum #79360). Mitigation: own pointer timer and click suppression; verify on devices.
- Page preview popover jumps to the top-left when its `targetEl` is detached (forum #109208). Mitigation: the strip counts its popover as hover area and hides only after the grace period.
- Perf baseline has only 2.4 MB memory headroom; the existing perf test has no shared keys.

### Technical Debt

- Strip, menu and long-press logic are new UI without an existing pattern in the codebase; keep them in one module (`linker-targets.ts`) to avoid scattering.
- `test/live/mockups.ts` hard-codes the 001 mockup path; acceptable because this spec extends that mockup (decision 2026-12-03).

### Implementation Gotchas

- `AutoLinkWidget.eq` must compare text, every target path and `numbered`, or CM6 reuses a stale DOM (and a stale WeakMap entry).
- The existing `mousedown` `preventDefault` uses `closest("a.mnb-auto-link")`; ambiguous anchors keep the `mnb-auto-link` class so the cursor still stays off the line.
- Live Preview `eventHandlers` run before Obsidian's; `contextmenu` must `preventDefault` and return true.
- `fallbackEvents` (opt-in) must not handle ambiguous anchors (they are not `internal-link`); guard by class.
- Reading view re-renders sections on every linker change; listeners are attached per element in the post-processor, so they go with the element — no global bookkeeping.
- Use `link.doc`/`link.win` and `activeWindow.setTimeout` equivalents for timers in popouts; clear timers on hide and unload.
- `readPlain` accepts any string list for arrays; `kindOrder` needs its own reader (permutation check).
- Mockup states added to `SCREENS` need a scenario in `test/live/screenScenarios.ts` or an `UNREACHABLE` entry, or `test/live-unit/mockups.test.ts` fails.
- `buildTrie` and `NoteTerms` are used by `test/perf/linker.test.ts`; update the generator with kinds.

## Glossary

### Domain Terms

| Term | Definition | Context |
|------|------------|---------|
| Term | Title or alias of a vocab, grammar or kanji note that is linked automatically | Keys of the trie |
| Target | A note owning a term | `LinkTarget` |
| Ambiguous link | Automatic link with ≥ 2 targets after the own note is removed | Marker, strip, menu, numbers |
| Primary target | First target in ranking order; the word opens it | `Match.target` |
| Target order | User-defined order of vocab, grammar, kanji used after title/alias (UI label; stored as kind order) | `linker.kindOrder` |

### Technical Terms

| Term | Definition | Context |
|------|------------|---------|
| Trie | Character tree of folded terms used for longest-match scanning | `core/linker/trie.ts` |
| Sole-owner code | Small number in a node's `owners` slot encoding kind and title flag of a single owner; shared keys reuse it per owner in the packed array | Memory budget |
| Packed owners | Flat ranked `[path, code, path, code, …]` array holding the owners of a shared key (no `Owner` objects at rest) | Memory budget |
| Strip | Floating box listing the targets of an ambiguous link | `TargetStrip` |
| Hover source | Named source of `hover-link` events with its own Mod-key setting in Page preview | `manabi-targets` |
| EARS | Easy Approach to Requirements Syntax (WHEN/WHILE/WHERE/IF … THE SYSTEM SHALL) | Acceptance Criteria |

### API/Interface Terms

| Term | Definition | Context |
|------|------------|---------|
| `hover-link` | Workspace event that asks Page preview to show a note preview | Strip entries |
| `openLinkText` | Workspace method that opens a note by link text | Word click, entries, menu |
| `Decoration.replace` widget | CM6 mechanism that draws the link in Live Preview | `AutoLinkWidget` |
| `type: "page"` | Obsidian declarative settings sub-page (since 1.13) | Linking page |
