---
title: "Word type colours: colour automatically linked words by the vocab note's word type"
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

CON-1 **Platform:** Obsidian desktop and mobile, `minAppVersion` 1.15.0 (manifest); TypeScript strict, esbuild bundle, no new runtime dependency. CSS features without support on older mobile WebViews (`color-mix`) must degrade to the normal link colour, never to unreadable text.
CON-2 **Repo rules:** TDD (src/CLAUDE.md); `main.ts` stays thin; no runtime `<style>` injection (styles live in `styles.css`); Obsidian review rules (no `innerHTML`, no static inline style assignment — CSS custom properties via `setCssProps`); UI changes first in the clickable mockup of spec 001, approved before implementation; live screenshot test and mockup coverage test cover the new states.
CON-3 **Behaviour to keep:** spec 001 linker budgets (Live Preview update ≤ 4 ms desktop / ≤ 8 ms mobile per 50-line viewport); spec 005 link shapes, click/hover behaviour, target order, strip and menu; no file is changed by linking. No data leaves the device (no network, no telemetry).

## Implementation Context

### Required Context Sources

#### Documentation Context
```yaml
- doc: docs/XDD/specs/006-part-of-speech-highlighting/requirements.md
  relevance: CRITICAL
  why: "Approved PRD: 6 features, 29 ACs, business rules for several targets"

- doc: docs/XDD/specs/005-linker-ambiguous-targets/solution.md
  relevance: HIGH
  why: "Ambiguous link DOM, strip, menu, numbered targets; this spec extends them"

- doc: docs/XDD/specs/001-manabi-core/solution.md
  relevance: MEDIUM
  why: "Linker architecture (trie, Live Preview ViewPlugin, Reading post processor), performance budgets"

- doc: docs/XDD/specs/001-manabi-core/mockups/index.html
  relevance: HIGH
  why: "Visual contract; screens `linker` (line ~894) and `settings` (line ~898) get the new states"

- doc: docs/configuration.md
  relevance: MEDIUM
  why: "User documentation of the Linking page; gets the word type colour section"

- doc: docs/live-testing.md
  relevance: MEDIUM
  why: "How the live and screenshot tests run"

- url: https://www.w3.org/TR/WCAG22/
  relevance: MEDIUM
  why: "1.4.1 use of colour, 1.4.3 contrast (4.5:1), 1.4.11 non-text contrast (3:1)"
```

#### Code Context
```yaml
- file: src/core/linker/trie.ts
  relevance: HIGH
  why: "LinkKind, LinkTarget {path, kind}, Match {from, to, target, targets}; unchanged by this spec"

- file: src/core/schema.ts
  relevance: HIGH
  why: "VOCAB_TYPES, vocabTag(root, type) = `<root>/vocab/<type>`"

- file: src/ui/views/shared.ts
  relevance: MEDIUM
  why: "vocabTypeOf (first matching tag) — the new strict helper lives in core, next to the schema"

- file: src/services/Linker.ts
  relevance: CRITICAL
  why: "LinkerDisplay, LinkerConfig, refreshDisplay, display(), patchGeneration, publish"

- file: src/services/autoLink.ts
  relevance: CRITICAL
  why: "createAutoLink — the one place that builds the link DOM for both views"

- file: src/services/linker-cm6.ts
  relevance: HIGH
  why: "AutoLinkWidget (eq, toDOM), buildDecorations"

- file: src/services/linker-reading.ts
  relevance: HIGH
  why: "linkTextNode / linkReadingSection, 400 ms re-render on publish"

- file: src/services/linker-targets.ts
  relevance: HIGH
  why: "Strip entries and menu titles (`n title · kind`)"

- file: src/core/settings.ts
  relevance: HIGH
  why: "Settings.linker shape, defaults, readSettings (section/merge of stored data)"

- file: src/ui/settings/definitions/linking.ts
  relevance: HIGH
  why: "Linking page items; disabled state while linking is off"

- file: src/ui/settings/SettingsTab.ts
  relevance: MEDIUM
  why: "getControlValue / setControlValue by dotted key"

- file: src/composition.ts
  relevance: HIGH
  why: "settingsChanged: linkerKey (rebuild) vs displayKey (redraw)"

- file: src/ui/commands.ts
  relevance: MEDIUM
  why: "Command registration; gets the toggle command"

- file: styles.css
  relevance: HIGH
  why: "Automatic link styles (lines ~1005–1096): dotted/double border in currentcolor, link colours"

- file: test/services/autoLink.test.ts, test/services/linker-cm6*.test.ts, test/services/linker-reading.test.ts, test/services/Linker.test.ts, test/services/linker-targets.test.ts, test/core/settings.test.ts, test/ui/settings/SettingsTab.linking.test.ts, test/composition.linker.test.ts
  relevance: HIGH
  why: "Existing unit tests to extend"

- file: test/live/linker.test.ts, test/live/linker.targets.test.ts, test/live/screenshots.test.ts, test/live/mockups.ts, test/live-unit/mockups.test.ts
  relevance: HIGH
  why: "Live tests, screenshots and the mockup coverage check"
```

#### External APIs (if applicable)

None. Obsidian API only (`SettingColorControl` since 1.13.0, `setCssProps`, `addCommand`).

### Implementation Boundaries

- **Must Preserve:** trie structure and ranking; `Match` and `LinkTarget`; spec 005 DOM classes (`mnb-auto-link`, `mnb-ambiguous`, numbers, strip) and click/hover/keyboard behaviour; underline shapes; existing settings and their stored form; Live Preview and Reading view performance budgets.
- **Can Modify:** `LinkerDisplay`, `LinkerConfig`, `createAutoLink` signature, `AutoLinkWidget`, strip/menu entry text, `patchGeneration`, Linking settings page, `styles.css` automatic-link section, mockup screens `linker` and `settings`.
- **Must Not Touch:** vocab form and note templates (word type stays a tag), index store and its dirty flags, files in the vault.

### External Interfaces

#### System Context Diagram

```mermaid
graph TB
    Learner[Reading learner] -->|reads notes| Obsidian
    Curator[Vault curator] -->|settings, command, cssclasses, vocab edits| Obsidian
    Obsidian[Obsidian workspace: Live Preview / Reading view] --> Manabi[Manabi plugin]
    Manabi -->|reads| Index[(Vault index: NoteSummary incl. tags)]
    Manabi -->|loadData / saveData| Data[(data.json settings)]
    Theme[Active theme CSS variables] -->|--color-blue … --text-normal| Styles[styles.css]
    Manabi --> Styles
```

#### Interface Specifications

```yaml
inbound:
  - name: "Settings tab (Linking page)"
    type: Obsidian SettingDefinition controls
    data_flow: "toggle and colour values under linker.wordTypes.*"
  - name: "Command 'Toggle word type colours'"
    type: Obsidian command
    data_flow: "flips linker.wordTypes.enabled"
  - name: "Note property cssclasses: manabi-plain"
    type: Obsidian view class
    data_flow: "CSS-only opt-out per note"

outbound: []   # no network

data:
  - name: "Vault index"
    type: in-memory (VaultIndex)
    data_flow: "NoteSummary.tags of vocab notes → word type; change events with dirty flags"
  - name: "Plugin data (data.json)"
    type: Obsidian loadData/saveData
    data_flow: "linker.wordTypes settings"
```

### Cross-Component Boundaries (if applicable)

Single plugin, single owner. Public contract with users: the stored settings shape (must stay readable by later versions) and the CSS hooks `data-mnb-word-type`, `--mnb-word-type-color` and the `manabi-plain` class (documented for CSS snippets in docs/configuration.md).

### Project Commands

```bash
Install: npm install
Dev:     npm run dev            # esbuild watch
Test:    npm test               # vitest unit tests
         npm run test:coverage
Lint:    npm run lint           # eslint with obsidianmd rules
Build:   npm run build          # tsc + esbuild production build → build/main.js
Live:    see docs/live-testing.md (live + screenshot tests against a real Obsidian)
```

## Solution Strategy

- **Architecture Pattern:** extend the existing linker pipeline (pure core functions + Linker service publishing immutable display snapshots + two renderers sharing one DOM builder). No new service, no global DOM state.
- **Integration Approach:** the word type is resolved **at render time** from the index (ADR-1) and attached to each target; the colour decision is a pure core function; the DOM builder writes a data attribute (and a per-link CSS custom property for custom colours, ADR-2); `styles.css` maps the attribute to theme colours mixed for contrast (ADR-3). Settings changes travel through the existing `displayKey → refreshDisplay → publish` path; word type edits through `patchGeneration → publish` (ADR-4).
- **Justification:** the linker already finds every form of every vocab word, so colour is a display concern on top of existing matches; resolving at render time keeps the trie and its memory/rebuild cost unchanged; per-link styling avoids popout-window and lifecycle handling for body-level state.
- **Key Decisions:** ADR-1 … ADR-6 below, all confirmed 2026-12-09.

## Building Block View

### Components

```mermaid
graph LR
    Index[(VaultIndex)] -->|get path → NoteSummary| Linker
    Settings[Settings.linker.wordTypes] --> Linker
    Linker[Linker service] -->|LinkerConfig: trie, display, wordTypeOf| LP[Live Preview renderer linker-cm6]
    Linker -->|LinkerConfig| RV[Reading renderer linker-reading]
    WT[core/linker/wordType] --> Linker
    WT --> LP
    WT --> RV
    LP -->|text, typed targets, display| AL[autoLink DOM builder]
    RV -->|text, typed targets, display| AL
    AL -->|typed targets WeakMap| Strip[Strip and menu linker-targets]
    AL -->|data-mnb-word-type, --mnb-word-type-color, aria-description| CSS[styles.css]
    SettingsUI[Linking page] --> Settings
    Cmd[Toggle command] --> Settings
```

| Component | Responsibility (single owner) |
|---|---|
| **WordType core** (`src/core/linker/wordType.ts`, NEW) | Word type rules: strict word type of a note; typed targets; agreed word type of a target list; colour decision from display settings. Pure, no Obsidian imports. |
| **Linker service** (`src/services/Linker.ts`) | Supplies `wordTypeOf(path)` from the index; carries word type display settings in `LinkerDisplay`; publishes on display change and on word type change of a vocab note. |
| **autoLink DOM builder** (`src/services/autoLink.ts`) | Writes `data-mnb-word-type`, the custom colour property and the accessible description (`aria-description`, the word type) onto the link; stores typed targets for the strip. |
| **Live Preview renderer** (`src/services/linker-cm6.ts`) | Resolves typed targets per match; widget equality includes word types and word type display. |
| **Reading renderer** (`src/services/linker-reading.ts`) | Resolves typed targets per match. |
| **Strip and menu** (`src/services/linker-targets.ts`) | Shows each vocab target's word type in strip entries and menu titles. |
| **Settings model** (`src/core/settings.ts`) | `linker.wordTypes` shape, defaults, reading of stored data. |
| **Linking page** (`src/ui/settings/definitions/linking.ts`) | "Word type colours" section: main toggle, per-type toggle, colour, reset, legend; disabled states. |
| **Composition** (`src/composition.ts`) | Adds `wordTypes` to `displayKey` so changes redraw without rebuild. |
| **Toggle command** (`src/ui/commands.ts`) | "Toggle word type colours". |
| **Styles** (`styles.css`) | Theme default colours (mixed for contrast), custom colour, hover, `manabi-plain` opt-out, fallbacks. |
| **Mockup and live tests** (`docs/XDD/specs/001-manabi-core/mockups/index.html`, `test/live/*`) | Visual contract and end-to-end evidence (colours, contrast, tooltip check, cssclasses). |

### Directory Map

**Component**: word type colours
```
.
├── src/
│   ├── core/
│   │   ├── linker/
│   │   │   └── wordType.ts                # NEW: WordType, strictVocabType, typedTargets, agreedWordType, colouredWordType
│   │   └── settings.ts                    # MODIFY: Settings.linker.wordTypes, defaults, readSettings
│   ├── services/
│   │   ├── Linker.ts                      # MODIFY: LinkerDisplay.wordTypes, LinkerConfig.wordTypeOf, refreshDisplay, patchGeneration
│   │   ├── autoLink.ts                    # MODIFY: createAutoLink(text, TypedTarget[], display): attribute, colour, aria-description
│   │   ├── linker-cm6.ts                  # MODIFY: typed targets in buildDecorations; AutoLinkWidget.eq
│   │   ├── linker-reading.ts              # MODIFY: typed targets in linkTextNode; linkReadingSection(el, ReadingLinkConfig, ownPath)
│   │   └── linker-targets.ts              # MODIFY: word type in strip entry and menu title
│   ├── ui/
│   │   ├── commands.ts                    # MODIFY: toggle-word-type-colours
│   │   └── settings/definitions/linking.ts # MODIFY: "Word type colours" section
│   └── composition.ts                     # MODIFY: displayKey includes wordTypes
├── styles.css                             # MODIFY: word type colour rules
├── docs/
│   ├── configuration.md                   # MODIFY: section, CSS hooks, manabi-plain
│   └── XDD/specs/001-manabi-core/mockups/index.html # MODIFY: linker + settings states
└── test/
    ├── core/linker/wordType.test.ts       # NEW
    ├── styles/wordTypeStyles.test.ts      # NEW: styles.css read as text (rules, fallbacks, order)
    ├── core/settings.test.ts              # MODIFY
    ├── services/{autoLink,Linker,linker-cm6,linker-reading,linker-targets}.test.ts # MODIFY
    ├── ui/settings/SettingsTab.linking.test.ts # MODIFY
    ├── composition.linker.test.ts         # MODIFY
    └── live/{linker,linker.targets,screenshots}.test.ts # MODIFY (+ screenshots)
```

### Interface Specifications

#### Interface Documentation References

```yaml
interfaces:
  - name: "Automatic link DOM (spec 005)"
    doc: docs/XDD/specs/005-linker-ambiguous-targets/solution.md
    relevance: HIGH
    sections: [Internal API Changes, Implementation Examples]
    why: "The link DOM this spec extends with an attribute and accessible description"
```

#### Data Storage Changes

No vault file changes. Plugin data (`data.json`) gains one optional section; older data without it reads as the defaults (no migration step):

```yaml
Settings.linker.wordTypes (NEW, optional in stored data):
  enabled: boolean            # default true (PRD AC-3.1)
  verb:      { enabled: boolean, color: string | null }   # default { true, null }
  noun:      { enabled: boolean, color: string | null }
  adjective: { enabled: boolean, color: string | null }
  adverb:    { enabled: boolean, color: string | null }
# color: "#rrggbb" chosen by the user, or null = theme default (ADR-3).
# Read rules: unknown keys ignored; non-boolean enabled → default; color not matching /^#[0-9a-f]{6}$/i → null.
```

#### Internal API Changes

```yaml
Module: src/core/linker/wordType.ts (NEW)
  type WordType = "verb" | "noun" | "adjective" | "adverb"      # VocabType minus "other"
  const WORD_TYPES: readonly WordType[]
  strictVocabType(tags: readonly string[], root: string): VocabType | null
    # exactly one `<root>/vocab/<type>` tag (key-matched like vocabTypeOf) → that type; the same type tagged twice counts once; zero or several different types → null (ADR-5)
  interface TypedTarget extends LinkTarget { readonly wordType: VocabType | null }
  typedTargets(targets: readonly LinkTarget[], wordTypeOf: (path: string) => VocabType | null): TypedTarget[]
    # wordType = wordTypeOf(path) for kind "vocab" (may be "other"), null for kanji/grammar
  isColourable(type: VocabType | null): type is WordType      # verb | noun | adjective | adverb
  agreedWordType(targets: readonly TypedTarget[]): WordType | null
    # typed = targets with isColourable(wordType); none → null; all equal → that type; else null (PRD rules 1–4)
  colouredWordType(targets: readonly TypedTarget[], display: WordTypeDisplay): WordType | null
    # !display.enabled → null; t = agreedWordType(targets); t null or !display[t].enabled → null; else t
  type WordTypeDisplay = { readonly enabled: boolean }      # mirrors Settings.linker.wordTypes, readonly
    & { readonly [T in WordType]: { readonly enabled: boolean; readonly color: string | null } }
    # Settings.linker.wordTypes is checked against it with `satisfies` where the Linker builds its display
  sameWordTypeDisplay(a: WordTypeDisplay, b: WordTypeDisplay): boolean
    # value equality (main switch, per-type switch and colour); shared by Linker.refreshDisplay and AutoLinkWidget.eq

Module: src/services/Linker.ts (MODIFY)
  interface LinkerDisplay { readonly numberedTargets: boolean; + readonly wordTypes: WordTypeDisplay }
  interface LinkerConfig { …; + readonly wordTypeOf: (path: string) => VocabType | null }
    # stable function bound to the live index and the current tag root
  type LinkerSettings = Pick<Settings, "linker" | "folders" | "tagRoot">      # CHANGED: + tagRoot
  refreshDisplay(): publishes when the display (numberedTargets or wordTypes) differs by value
  patchGeneration: a changed vocab note whose strictVocabType(old.tags) !== strictVocabType(new.tags) counts as touched (no trie change)

Module: src/services/autoLink.ts (MODIFY)
  createAutoLink(text: string, targets: readonly TypedTarget[], display: LinkerDisplay): HTMLElement   # CHANGED parameter type
    # after building the anchor (single or ambiguous):
    #   type = agreedWordType(targets)
    #   aria-description: type when type (single and ambiguous; independent of colours), none otherwise (ADR-6)
    #   aria-label: unchanged from spec 005 — single: none; ambiguous: "<text>, <n> targets" (never the type: Obsidian shows it as a tooltip)
    #   coloured = colouredWordType(targets, display.wordTypes)
    #   coloured → anchor.dataset.mnbWordType = coloured (attribute data-mnb-word-type)
    #              and, when display.wordTypes[coloured].color, anchor.setCssProps({"--mnb-word-type-color": color})
  targetsOf(el): readonly TypedTarget[] | null     # CHANGED element type

Module: src/services/linker-reading.ts (MODIFY)
  type ReadingLinkConfig = Pick<LinkerConfig, "trie" | "display" | "wordTypeOf">
  linkReadingSection(el: HTMLElement, config: ReadingLinkConfig, ownPath: string | null): void   # CHANGED: was (el, trie, ownPath, display); null = no own note to skip
    # linkTextNode maps match.targets through typedTargets(…, config.wordTypeOf) before createAutoLink

Module: src/services/linker-targets.ts (MODIFY)
  menuTitleOf / strip entry: "n title · kind" → "n title · vocab · <type>" for vocab targets with any word type (verb … other, PRD AC-2.4); vocab without type, kanji and grammar unchanged
  kindLabelOf(target: TypedTarget): string   # one source for strip kind span and menu title
  "Show all targets of the link at the cursor": menu gets typedTargets(match.targets, config.wordTypeOf), so it names the type like the strip

Module: src/ui/commands.ts (MODIFY)
  command id "toggle-word-type-colours", name "Toggle word type colours": flips settings.linker.wordTypes.enabled, saves, calls settingsChanged()
    # unavailable while the settings are read-only (checkCallback → false): nothing would be saved or redrawn
```

#### Application Data Models

```pseudocode
ENTITY: Settings.linker (MODIFIED)
  FIELDS:
    enabled, excludedFolders, kindOrder, numberedTargets   (unchanged)
    + wordTypes: { enabled; verb; noun; adjective; adverb }  (NEW, see Data Storage Changes)

ENTITY: LinkerDisplay (MODIFIED)
  + wordTypes: WordTypeDisplay   — value copy of Settings.linker.wordTypes at publish time

ENTITY: TypedTarget (NEW, render-time only, never stored)
  path, kind (from LinkTarget) + wordType: VocabType | null (null for kanji/grammar/untyped)
```

#### Integration Points

```yaml
- from: Linker service
  to: Live Preview / Reading renderers
  protocol: in-process snapshot (LinkerConfig via onChange; Live Preview facet)
  data_flow: "trie, display (incl. wordTypes), wordTypeOf"
- from: Renderers
  to: autoLink DOM builder
  protocol: function call
  data_flow: "text, typed targets, display"
- from: autoLink DOM builder
  to: Strip and menu
  protocol: WeakMap<Element, TypedTarget[]> (targetsOf)
  data_flow: "typed targets of ambiguous links"
- from: Settings tab / command
  to: composition.settingsChanged
  protocol: function call
  data_flow: "displayKey change → linker.refreshDisplay()"
```

### Implementation Examples

#### Example: colour decision for a word (PRD Feature 2, rules 1–4)

**Why this example**: the agreement rule and the "switched-off type still counts" edge case are easy to get subtly wrong.

```typescript
// Guidance, not the final code.
export function agreedWordType(targets: readonly TypedTarget[]): WordType | null {
	let agreed: WordType | null = null;
	for (const { wordType } of targets) {
		if (!isColourable(wordType)) continue;     // kanji, grammar, "other", untyped: rule 4
		if (agreed === null) agreed = wordType;
		else if (agreed !== wordType) return null; // rule 3
	}
	return agreed;                              // null when no typed target: rule 2
}

export function colouredWordType(targets: readonly TypedTarget[], display: WordTypeDisplay): WordType | null {
	if (!display.enabled) return null;
	const type = agreedWordType(targets);          // disabled types still take part here
	return type !== null && display[type].enabled ? type : null;
}
```

**Traced walkthrough** (display: all on, verb switched off in row 5):

| Word | Targets (kind:wordType) | agreed | coloured | Shown |
|---|---|---|---|---|
| 食べます | vocab:verb | verb | verb | verb colour, dotted |
| さん | vocab:noun, vocab:noun, kanji:null | noun | noun | noun colour, double |
| 上 | vocab:noun, vocab:adverb | null | null | link colour, double |
| 日 | kanji:null | null | null | link colour, dotted |
| 見る | vocab:verb, vocab:noun (verb off) | null | null | link colour (not noun) |
| 見る | vocab:verb (verb off) | verb | null | link colour; aria-description still "verb" |
| ある | vocab:other | null | null | link colour |

#### Example: CSS layering

**Why this example**: specificity against the existing rules, `var()` fallbacks and `color-mix` support decide whether the colour shows at all.

```css
/* Theme colour per type; the link colour takes its place inside the mix when a theme lacks the variable. */
a.mnb-auto-link[data-mnb-word-type="verb"]      { --mnb-word-type-theme: var(--color-blue, var(--link-color)); }
a.mnb-auto-link[data-mnb-word-type="noun"]      { --mnb-word-type-theme: var(--color-orange, var(--link-color)); }
a.mnb-auto-link[data-mnb-word-type="adjective"] { --mnb-word-type-theme: var(--color-purple, var(--link-color)); }
a.mnb-auto-link[data-mnb-word-type="adverb"]    { --mnb-word-type-theme: var(--color-cyan, var(--link-color)); }

/* Same specificity (0,2,1) as a.internal-link.mnb-auto-link and a.mnb-auto-link.mnb-ambiguous; placed after them. */
a.mnb-auto-link[data-mnb-word-type] {
	color: var(--link-color);                                     /* no color-mix support → link colour */
	color: var(--mnb-word-type-color, color-mix(in srgb, var(--mnb-word-type-theme) 50%, var(--text-normal)));
}
a.mnb-auto-link[data-mnb-word-type]:hover {
	color: var(--link-color-hover);
	color: color-mix(in srgb, var(--mnb-word-type-color, color-mix(in srgb, var(--mnb-word-type-theme) 50%, var(--text-normal))) 75%, var(--text-normal));
}
/* Per-note opt-out (PRD AC-6.2): more specific, placed last. */
.manabi-plain a.mnb-auto-link[data-mnb-word-type] { color: var(--link-color); }
.manabi-plain a.mnb-auto-link[data-mnb-word-type]:hover { color: var(--link-color-hover); }
```

The border keeps `currentcolor`, so the dotted/double underline takes the word colour (PRD AC-1.5).

#### Test Examples as Interface Documentation

```typescript
describe("createAutoLink word types", () => {
	it("marks a single vocab verb and describes its type without an aria-label", () => {
		const el = createAutoLink("食べます", [{ path: "v/食べる.md", kind: "vocab", wordType: "verb" }], displayOn);
		expect(el.getAttribute("data-mnb-word-type")).toBe("verb");
		expect(el.hasAttribute("aria-label")).toBe(false);
		expect(el.getAttribute("aria-description")).toBe("verb");
	});
	it("leaves disagreeing targets uncoloured but keeps the double underline class", () => {
		const el = createAutoLink("上", [vocab("noun"), vocab("adverb")], displayOn);
		expect(el.hasAttribute("data-mnb-word-type")).toBe(false);
		expect(el.classList.contains("mnb-ambiguous")).toBe(true);
		expect(el.getAttribute("aria-label")).toBe("上, 2 targets");
		expect(el.hasAttribute("aria-description")).toBe(false);
	});
	it("writes a custom colour as a CSS custom property", () => {
		const el = createAutoLink("本", [vocab("noun")], withColour("noun", "#aa3300"));
		expect(el.style.getPropertyValue("--mnb-word-type-color")).toBe("#aa3300");
	});
});
```

## Runtime View

### Primary Flow

#### Primary Flow: render a note with word type colours

1. Obsidian renders a note (Live Preview viewport update or Reading view section).
2. The renderer finds matches with the trie (unchanged).
3. For each match it builds typed targets with `config.wordTypeOf` (index lookup per target).
4. `createAutoLink` decides the coloured type and writes attribute, custom colour and accessible description.
5. `styles.css` colours the word; the underline follows `currentcolor`.

```mermaid
sequenceDiagram
    participant View as Live Preview / Reading view
    participant R as Renderer
    participant T as LinkTrie
    participant L as LinkerConfig
    participant WT as wordType core
    participant AL as createAutoLink
    View->>R: render range / section
    R->>T: matches(text)
    T-->>R: Match[] (targets: path, kind)
    R->>WT: typedTargets(targets, L.wordTypeOf)
    WT-->>R: TypedTarget[]
    R->>AL: createAutoLink(text, typed, L.display)
    AL->>WT: agreedWordType / colouredWordType
    AL-->>View: <a data-mnb-word-type aria-description>
```

#### Secondary flow: word type of a vocab note changes

1. User changes the type in Manabi's form (or edits the tag); the index emits a change with `dirty` containing `tags`.
2. `patchGeneration` compares `strictVocabType(old.tags)` with `strictVocabType(new.tags)`; when different it reports touched → `publish()` with a new version.
3. Live Preview: facet changes → `needsRebuild` → decorations rebuilt → `AutoLinkWidget.eq` sees a different `wordType` → widget redrawn. Reading view: re-render after the existing 400 ms debounce.
4. Other tag changes (e.g. review tag) do not publish.

#### Secondary flow: settings change or command

1. User changes a word type setting or runs the command → settings saved → `settingsChanged()`.
2. `displayKey` (now including `wordTypes`) differs → `linker.refreshDisplay()` → publish with the new display → both views redraw as for `numberedTargets` today.

### Error Handling

- **Stored settings invalid** (wrong types, bad colour string): read as defaults per field (Data Storage Changes); no error shown.
- **Index lookup misses** (target path not in index, e.g. during a rename): `wordTypeOf` returns null → target untyped → no colour; next publish corrects it.
- **Theme lacks colour variables:** the link colour takes the theme variable's place inside the mix, so the word shows the link colour mixed 50 % with the text colour. **Old WebView without `color-mix`:** the fallback line gives the normal link colour (CON-1).
- **Two word type tags on one vocab note:** untyped (ADR-5); no notice (the form shows one type on edit anyway).
- **Settings tab colour picker with null colour:** the picker shows the computed theme colour, read from a hidden probe and retried each animation frame until the row is attached (at most `THEME_COLOUR_FRAMES` = 60 frames); if it cannot be read, the picker keeps its own value. Showing a colour never saves it: Obsidian's `ColorComponent` calls `onChange` on programmatic `setValue` too (observed live, Obsidian 1.15.0), so a `showing` guard skips the save while a colour is only shown; null stays stored until the user picks a colour, and the reset button writes null.

### Complex Logic (if applicable)

```
ALGORITHM: coloured word type of a link
INPUT: targets (path, kind), wordTypeOf, display.wordTypes
OUTPUT: WordType | null, accessible type | null

1. typed = for each target: kind == vocab ? wordTypeOf(path) : null      (strip shows it, incl. "other")
2. agreed = single distinct value among typed values in WORD_TYPES, else null
3. accessible type = agreed                      (independent of display, ADR-6)
4. coloured = display.enabled AND agreed != null AND display[agreed].enabled ? agreed : null
```

## Deployment View

No change. Ships in the plugin bundle (`main.js`, `styles.css`); no new dependency, no new file. The feature is on by default for new installs and updates (PRD AC-3.1); the stored settings gain `linker.wordTypes` on the next save.

## Cross-Cutting Concepts

### Pattern Documentation

```yaml
- pattern: Linker display snapshot (spec 005: numberedTargets via displayKey → refreshDisplay)
  relevance: CRITICAL
  why: "Word type settings use the same redraw-without-rebuild path"
- pattern: Shared link DOM builder (spec 005: createAutoLink for both views)
  relevance: CRITICAL
  why: "One place writes attribute, colour and accessible description for both views"
- pattern: Pure core + thin services (src/core has no Obsidian imports)
  relevance: HIGH
  why: "wordType.ts is pure and unit-tested without Obsidian"
```

### User Interface & UX (if applicable)

**Information Architecture:** settings → Manabi → Linking page → new section "Word type colours" below "Numbered targets".

```
┌────────────────────────────────────────────────────────────┐
│ Linking                                                    │
│ Automatic links                                 [●]        │
│ Excluded folders …                                         │
│ Target order …                                             │
│ Numbered targets                                [ ]        │
│ ── Word type colours ───────────────────────── ← NEW       │
│ Word type colours                               [●]        │
│   Colour linked words by the word type of their vocab note.│
│   Legend: verb · noun · adjective · adverb  (in colours)   │
│ Verbs            [●]   [■ colour]   [↺ reset]              │
│ Nouns            [●]   [■ colour]   [↺ reset]              │
│ Adjectives       [●]   [■ colour]   [↺ reset]              │
│ Adverbs          [●]   [■ colour]   [↺ reset]              │
│   Tip: add manabi-plain to a note's cssclasses to turn     │
│   colours off there.                                       │
└────────────────────────────────────────────────────────────┘
```

- Rows per type: one render item per row (the declarative API allows one control per row; the mockup puts toggle, colour picker and reset in one row). It writes through `ctx.setControlValue` (same guards as declarative controls); the picker has the accessible name "<Name> colour".
- Disabled states: whole section while automatic links are off (as "Numbered targets"); per-type rows while the main toggle is off (values kept, PRD AC-3.7).
- Sentence case labels; legend rendered with the same CSS as links (`data-mnb-word-type` on legend spans inside a `mnb-word-type-legend` container) so it shows the effective colours.
- Mockup: screens `linker` (new states: word type colours single/ambiguous agree/ambiguous disagree, hover, manabi-plain, colours off) and `settings` (`linking-page` with the section, main toggle off, linking off) in `docs/XDD/specs/001-manabi-core/mockups/index.html`; approval before implementation.

**Accessibility:** WCAG 2.2 AA: accessible description with the word type (ADR-6); default colours ≥ 4.5:1 (ADR-3); underline shape unchanged (not colour-only).

### System-Wide Patterns

- Security: no network, no HTML from data; colours are validated hex strings written as CSS custom properties.
- Error Handling: see Runtime View; no notices.
- Performance: per visible match `targets.length` map lookups plus a scan of the note's tags; no trie change; publish only on real word type changes.
- i18n/L10n: UI strings English (repo rule); word type names in accessible descriptions are English, like "targets" today.
- Logging: none added.

## Architecture Decisions

- [x] ADR-1 Word type resolved at render time: `LinkerConfig.wordTypeOf(path)` reads the index; `LinkTarget` and the trie stay unchanged.
  - Rationale: the trie stays a pure term index; no re-packing of owner codes; a type change needs no trie patch; cost is a few map lookups per visible match.
  - Trade-offs: renderers depend on a live index function inside an otherwise immutable snapshot; equality checks must include the resolved type.
  - User confirmed: 2026-12-09

- [x] ADR-2 Colour per link: `data-mnb-word-type` plus, for custom colours, `--mnb-word-type-color` via `setCssProps`; theme defaults in `styles.css`; settings travel in `LinkerDisplay` through `refreshDisplay`.
  - Rationale: no body-level state, so no popout-window or unload handling; one redraw path for all display options; `manabi-plain` is pure CSS.
  - Trade-offs: a colour change redraws visible links (as `numberedTargets` does); custom colours are repeated on every coloured link.
  - User confirmed: 2026-12-09

- [x] ADR-3 Default colours: theme variable mixed 50 % with `--text-normal` (`color-mix`); a missing theme variable falls back to the link colour inside the mix.
  - Rationale: plain theme colours miss 4.5:1 (light orange ≈ 3.0, light cyan ≈ 2.3, dark blue ≈ 4.2); the mix follows the theme. A 60 % mix was measured first (host live run, 2026-12-10) and missed 4.5:1 for the adverb on a light callout; the final mix is 50 % for every type (user choice, one rule for all types). Measured at 60 %: light note verb 8.2, noun 5.73, adjective 8.14, adverb 4.75; light callout 7.14, 4.99, 7.08, 4.14 (adverb fails); dark note ≥ 6.28, dark callout ≥ 5.69 (verb lowest). Measured at 50 % (host live run, 2026-12-10, Obsidian 1.15.0 default theme, verb/noun/adjective/adverb): light note 9.31 / 6.87 / 9.23 / 5.84; light callout 8.11 / 5.98 / 8.03 / 5.09; dark note 7.00 / 9.33 / 8.55 / 11.06; dark callout 6.35 / 8.46 / 7.75 / 10.02; lowest 5.09:1 (adverb, light callout). Custom colours are used unchanged.
  - Trade-offs: colours look slightly muted; the contrast values above were measured live from computed styles (host live run, 2026-12-10, Obsidian 1.15.0 default theme); other themes and callout tints are not measured.
  - User confirmed: 2026-12-09

- [x] ADR-4 Publish only on a real word type change: `patchGeneration` compares the strict word type before and after for changed vocab notes.
  - Rationale: tag changes are frequent (review tags, flashcards); only word type changes affect colours.
  - Trade-offs: one extra comparison per changed vocab note. Vocab notes inside an excluded folder are skipped by the check (`wordTypeChanged` in `Linker.ts`): they are no link targets, so their type change publishes nothing.
  - User confirmed: 2026-12-09

- [x] ADR-5 Strict word type: exactly one word type counts (the same `<root>/vocab/<type>` tag twice counts once); none or several different types → untyped. New pure helper `strictVocabType` in `src/core/linker/wordType.ts`; `vocabTypeOf` in views stays as is.
  - Rationale: a hand-edited note with two type tags is ambiguous; showing no colour is better than a wrong one (PRD edge case).
  - Trade-offs: two helpers with slightly different rules; documented at both.
  - User confirmed: 2026-12-09

- [x] ADR-6 Accessible description via `aria-description` with the agreed word type, independent of whether colours are shown; `aria-label` as in spec 005 (none for a single target, "<text>, <n> targets" for several); no `title` tooltip.
  - Rationale: colour is not the only carrier (WCAG 1.4.1); screen reader users get the type even with colours off.
  - Live finding (host live run, Obsidian 1.15.0): the first version put the type into the `aria-label` ("食べます, verb"). Mod-hover over a coloured single-target link in Live Preview showed Obsidian's tooltip with that label next to the page preview: Obsidian's tooltip reads `aria-label` only. Decision (deviation protocol): the type moves to `aria-description`, which Obsidian does not show; the `aria-label` goes back to spec 005.
  - Support: `aria-description` (ARIA 1.3) is exposed by Chromium, so by Obsidian's Electron on desktop and the Android WebView.
  - Trade-offs / risk: older screen readers or WebViews may not announce `aria-description`; those users then hear the link without its type (the strip and menu still name it). Accepted over a tooltip that competes with the page preview.
  - User confirmed: 2026-12-09 (aria-description: 2026-12-09, after the live run)

## Quality Requirements

- **Performance:** Live Preview update within spec 001 budgets (≤ 4 ms desktop / ≤ 8 ms mobile per 50-line viewport) with colours on; measured only on request (perf tests never gate).
- **Usability/Accessibility:** default colours ≥ 4.5:1 against note background in Obsidian's default light and dark themes and inside a callout (live contrast check from computed styles); accessible description carries the word type; underline shapes unchanged.
- **Reliability:** colour changes visible without reload within one publish (Live Preview immediately, Reading view ≤ 400 ms debounce + render); invalid stored settings never break loading.
- **Maintainability:** core rules unit-tested without Obsidian (100 % branch coverage of `wordType.ts`); no new dependency; bundle growth < 5 KB.

## Acceptance Criteria

**Colour by word type (PRD Feature 1)**
- [x] SDD-1 (PRD AC-1.1, 1.4): WHERE word type colours are enabled, WHEN a match's typed targets agree on an enabled word type, THE SYSTEM SHALL set `data-mnb-word-type` to that type on the automatic link in Live Preview and Reading view.
- [x] SDD-2 (PRD AC-1.2, 1.3): IF no target of a match is a vocab note with word type verb, noun, adjective or adverb, THEN THE SYSTEM SHALL render the link without `data-mnb-word-type`.
- [x] SDD-3 (PRD AC-1.5): THE SYSTEM SHALL keep the existing link classes and underline rules, so the border shape stays dotted (one target) or double (several) and takes the word colour via `currentcolor`.
- [x] SDD-4 (PRD AC-1.6): WHILE the pointer hovers a coloured link, THE SYSTEM SHALL show a hover variant derived from the word type colour.
- [x] SDD-5 (PRD AC-1.7, 1.8): THE SYSTEM SHALL add word type attributes only to automatic links created by the linker; WHILE linking is off or the note is excluded, no automatic links and therefore no colours are rendered.

**Several targets (PRD Feature 2)**
- [x] SDD-6 (PRD AC-2.1, 2.2, 2.3): THE SYSTEM SHALL compute the colour with `agreedWordType` over typed targets only (kanji, grammar, "other" and untyped vocab ignored) and colour only when all typed targets agree.
- [x] SDD-7 (PRD AC-2.4): WHEN the strip or the target menu lists a vocab target with a word type (including "other"), THE SYSTEM SHALL show "vocab · <type>" for it.

**Settings (PRD Feature 3)**
- [x] SDD-8 (PRD AC-3.1): IF stored settings lack `linker.wordTypes`, THEN THE SYSTEM SHALL use defaults: enabled, all four types enabled, colours null.
- [x] SDD-9 (PRD AC-3.2): WHERE a type's colour is null, THE SYSTEM SHALL colour it with its theme variable mixed 50 % with `--text-normal`; a theme without the variable gives `--link-color` in the same mix, and a WebView without `color-mix` gives `--link-color` (this fallback is covered by the CSS text test only; no live WebView without `color-mix` was run).
- [x] SDD-10 (PRD AC-3.3, 3.5): THE SYSTEM SHALL show on the Linking page a "Word type colours" section with main toggle, per-type toggle, colour control and reset (writes null), and a legend in the effective colours (each type's configured colour, also while that type is off).
- [x] SDD-11 (PRD AC-3.4, 3.6, 3.7): WHEN any word type setting changes, THE SYSTEM SHALL save it and publish a new display so open views redraw without reload; a disabled type or main toggle removes the attribute while keeping stored values.
- [x] SDD-12 (PRD AC-3.8): WHILE automatic linking is off, THE SYSTEM SHALL render the word type section disabled; WHILE the main toggle is off, the per-type rows are disabled.

**Live updates (PRD Feature 4)**
- [x] SDD-13 (PRD AC-4.1, 4.2, 4.3): WHEN a vocab note's strict word type changes (including to or from none), THE SYSTEM SHALL publish a new linker snapshot so open views redraw; IF only other tags change, THEN THE SYSTEM SHALL NOT publish.

**Accessibility (PRD Feature 5)**
- [x] SDD-14 (PRD AC-5.1, 5.2): THE SYSTEM SHALL set the accessible description (`aria-description`) "<type>" on single-target and ambiguous links whose typed targets agree, whether or not colours are shown; accessible names stay as in spec 005 (none on a single target, "<text>, <n> targets" on an ambiguous one) and never carry the type.
- [x] SDD-15 (PRD AC-5.3): THE SYSTEM SHALL NOT add a `title` attribute nor put the word type into an `aria-label`; a live test SHALL verify that hovering a coloured single-target link, with and without the modifier, shows Obsidian's page preview and no extra tooltip.

**Command and opt-out (PRD Feature 6)**
- [x] SDD-16 (PRD AC-6.1): WHEN the command "Toggle word type colours" runs, THE SYSTEM SHALL flip `linker.wordTypes.enabled`, save, and redraw open views.
- [x] SDD-17 (PRD AC-6.2, 6.3): WHERE a note's view carries the class `manabi-plain`, THE SYSTEM SHALL show its automatic links in the normal link colours via CSS only.

**Edge cases**
- [x] SDD-18: IF a vocab note has zero word type tags or tags for several different word types, THEN THE SYSTEM SHALL treat it as untyped.
- [x] SDD-19: IF a stored colour is not `#rrggbb`, THEN THE SYSTEM SHALL read it as null.

## Risks and Technical Debt

### Known Technical Issues

- Resolved: Obsidian shows a tooltip for `aria-label` on Mod-hover in Live Preview (host live run, Obsidian 1.15.0). The word type moved to `aria-description` (ADR-6), so a coloured single-target link has no `aria-label`; verified by SDD-15. Remaining risk: older screen readers may not announce `aria-description`.
- Contrast figures in ADR-3: the 60 % mix measured 4.14:1 for the adverb on a light callout (requirement 4.5:1), so all types now mix 50 %; the live check confirmed the 50 % figures (lowest 5.09:1, adverb on a light callout; ADR-3). Other callout tints and third-party themes are not measured; custom colours are the user's choice.

### Technical Debt

- Two word type helpers (`vocabTypeOf` in views: first tag wins; `strictVocabType` in core: exactly one). Kept apart on purpose (ADR-5); a later cleanup could move views to the strict helper.

### Implementation Gotchas

- **Specificity:** existing rules `a.internal-link.mnb-auto-link` and `a.mnb-auto-link.mnb-ambiguous` have specificity (0,2,1); word type rules must use `a.mnb-auto-link[data-mnb-word-type]` and come after them, the `manabi-plain` rules last.
- **`var()` failure:** a missing theme variable inside `color-mix` makes the whole declaration invalid at computed-value time (text then inherits, not the link colour) — every theme variable needs a `var(--x, var(--link-color))` fallback.
- **`color-mix` support:** older mobile WebViews drop the declaration; the preceding `color: var(--link-color)` keeps links readable.
- **Widget equality:** `AutoLinkWidget.eq` must compare each target's `wordType` and the word type display (enabled flags and colours), else CM6 reuses stale DOM.
- **`refreshDisplay`** compares only `numberedTargets` today; it must compare the whole display by value.
- **`patchGeneration`** is a free function without settings; the tag root must reach it (generation field) for `strictVocabType`.
- **Colour control:** the picker stores hex strings. Obsidian's `ColorComponent` calls `onChange` on the native `change` event (once per pick, never on `input`) and also on a programmatic `setValue` (both observed live, Obsidian 1.15.0). With a null colour the picker shows the computed theme colour, read from a hidden probe span (`.mnb-word-type-legend span[data-mnb-word-type]`) via `getComputedStyle` and `cssColourToHex`; Obsidian attaches a rendered row only some frames later, so the read is retried each animation frame until the row is attached, at most `THEME_COLOUR_FRAMES` = 60 frames, and the render item returns a cleanup that cancels a pending retry. A `showing` guard skips the save while `setValue` only shows a colour (stored or theme), so showing a colour never saves it. Picks are saved after a 400 ms trailing debounce (Obsidian `debounce`), kept as a guard should a picker report every `input`; reset cancels a pending save and writes null. Obsidian's typings have no `colorPickerEl`, so the component's `onChange` is the only hook.
- **cssclasses in Live Preview:** confirm in the live test that Obsidian puts `manabi-plain` on an ancestor of the editor content in Live Preview as well as in Reading view.
- **Legend in settings:** legend spans need a dedicated legend rule; they are not links. The rule is scoped to the legend container class `mnb-word-type-legend` (set in T4.2), so it never matches other spans that might carry `data-mnb-word-type`.

## Glossary

### Domain Terms

| Term | Definition | Context |
|------|------------|---------|
| Word type | The part of speech recorded in a vocab note: verb, noun, adjective, adverb or other | Stored as tag `<root>/vocab/<type>` |
| Typed target | A link target that is a vocab note with word type verb, noun, adjective or adverb | Colour decision |
| Agreed word type | The single word type shared by all typed targets of a word | Colour and accessible description |
| Automatic link | A word Manabi links to a note without changing the file | Spec 001 Feature 10 |
| Ambiguous link | An automatic link with several targets | Spec 005 |

### Technical Terms

| Term | Definition | Context |
|------|------------|---------|
| Trie | Term index of the linker | `src/core/linker/trie.ts` |
| Display snapshot | `LinkerDisplay` copy published with each linker config | Redraw without rebuild |
| `color-mix()` | CSS function mixing two colours in a colour space | Default colours (ADR-3) |
| Publish | Linker sends a new `LinkerConfig` to the views | Redraw trigger |

### API/Interface Terms

| Term | Definition | Context |
|------|------------|---------|
| `data-mnb-word-type` | Attribute on a coloured automatic link: verb, noun, adjective or adverb | CSS hook, documented for snippets |
| `--mnb-word-type-color` | CSS custom property with a user-chosen colour on the link | Custom colours |
| `manabi-plain` | cssclass that turns word type colours off for a note | Opt-out |
