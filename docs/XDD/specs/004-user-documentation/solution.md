---
title: "User documentation with screenshots from the demo vault"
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

CON-1 Obsidian cannot run in Claude's container. The screenshot command runs only on the maintainer's Mac
(Obsidian 1.15, `OBSIDIAN_BIN`, `OBSIDIAN_EXPECT_VERSION`), started by the maintainer in another shell; Claude
designs scenes blind and iterates on the PNGs and the run report.

CON-2 TypeScript strict, ESLint and the existing live harness (`test/live/`, run through vite-node); no new
runtime dependency of the plugin and no new dev dependency (no image tool: the PNGs come straight from Chromium).
English for code and docs; Markdown style per the repo (`docs/configuration.md`).

CON-3 The committed demo vault `manabi-demo/` is read-only for this feature (spec 003: only `npm run demo:build`
writes it). Screenshots show only demo content: no user name, no local path, no temp folder name (PRD UD-4.3).
Obsidian's developer policies: network use disclosed in the README; no telemetry.

CON-4 README images must load in Obsidian's plugin browser and on the community directory, which fetch the README
from the default branch and rewrite relative Markdown images only; `<picture>`/`srcset`, Git LFS and GitHub alerts
break there (research 2026-11-28).

## Implementation Context

### Required Context Sources

#### Documentation Context
```yaml
- doc: docs/XDD/specs/004-user-documentation/requirements.md
  relevance: HIGH
  why: "PRD UD-1.1 … UD-8.1"
- doc: docs/live-testing.md
  relevance: HIGH
  why: "How the live harness launches Obsidian, isolates the profile, captures and checks themes; gets a section for the docs screenshots"
- doc: README.md
  relevance: HIGH
  why: "Rewritten as the overview; its developer sections, Note review, Note schema and Templater sections move"
- doc: docs/configuration.md
  relevance: HIGH
  why: "Becomes the Settings page: reordered to the tab, banners and format lines added, screenshots"
- doc: scripts/README.md
  relevance: MEDIUM
  why: "Points at README sections that move (demo vault, release gates)"
- doc: docs/ai/memory/tools.md
  relevance: LOW
  why: "Mentions README sections; links follow the move (UD-6.1)"
- url: https://docs.obsidian.md/Plugins/Releasing/Submit+your+plugin
  relevance: MEDIUM
  why: "README purpose; relative links and images rewritten against the repository"
- url: https://docs.obsidian.md/Developer+policies
  relevance: MEDIUM
  why: "README disclosures (network use)"
```

#### Code Context
```yaml
- file: test/live/harness.ts
  relevance: HIGH
  why: "launchObsidian, copyVault, ownedVaults cleanup, DEMO_VAULT_DIR, liveConfig"
- file: test/live/vault.ts
  relevance: HIGH
  why: "copyTempVault: gets the vault folder name and the kept file times (ADR-3, ADR-6)"
- file: test/live/capture.ts
  relevance: HIGH
  why: "CaptureWindow (window marking, settings window target, fit, frames), ensureTheme, verifiedShot; gets a clipped shot"
- file: test/live/cdp.ts
  relevance: HIGH
  why: "CdpClient.screenshot (Page.captureScreenshot, no clip today)"
- file: test/live/driver.ts
  relevance: HIGH
  why: "Driver: open, command, untilForm, setField, openSettings, closeAll, mouseAway, onCleanup"
- file: test/live/cleanups.ts
  relevance: HIGH
  why: "runScenario + CleanupStack: capture even after a setup error, undo newest first"
- file: test/live/page.ts
  relevance: HIGH
  why: "In-page snippets (theme, marking, settings rows, closeAll); new snippets for region rects and the clean state"
- file: test/live/screenScenarios.ts
  relevance: MEDIUM
  why: "Patterns for scenes: settings sub-pages, type picker, forms (the fixture-vault paths do not apply)"
- file: test/live/screenshots.test.ts
  relevance: MEDIUM
  why: "captureState / shootVerified (file-local): the model for the light-only capture"
- file: test/live/openSession.ts
  relevance: MEDIUM
  why: "Pattern for a vite-node entry that drives the harness (demo:open)"
- file: test/live/png.ts
  relevance: MEDIUM
  why: "PNG decode and brightness; dimensions for the size check"
- file: src/ui/commands.ts
  relevance: HIGH
  why: "Command names, ribbon, folder and editor menus the docs must cover (UD-3.1)"
- file: src/ui/settings/SettingsTab.ts
  relevance: HIGH
  why: "Section order of the settings tab (UD-2.5)"
- file: src/ui/views/registry.ts
  relevance: MEDIUM
  why: "The manabi-* code blocks (UD-3.1)"
- file: test/docs/configuration.test.ts
  relevance: MEDIUM
  why: "Existing check that every setting is documented; stays the owner of setting coverage"
- file: test/helpers/pluginEnv.ts
  relevance: MEDIUM
  why: "loadPlugin: registers the real commands in the mock app for the command-coverage check"
- file: package.json
  relevance: MEDIUM
  why: "npm scripts; gets docs:screenshots"
```

#### External APIs (if applicable)
```yaml
- service: Chrome DevTools Protocol (Obsidian's Electron)
  doc: https://chromedevtools.github.io/devtools-protocol/tot/Page/#method-captureScreenshot
  relevance: HIGH
  why: "Page.captureScreenshot with clip {x, y, width, height, scale}; Emulation.setDeviceMetricsOverride"
- service: raw.githubusercontent.com
  doc: https://docs.github.com/en/repositories/working-with-files/using-files/viewing-and-understanding-files
  relevance: MEDIUM
  why: "Absolute README image addresses on the default branch (ADR-8)"
```

### Implementation Boundaries

- **Must Preserve**: the mockup screenshot run (`test/live/screenshots.test.ts`) and every existing live test;
  `CaptureWindow`, `verifiedShot`, `copyTempVault` behaviour for their current callers; `manabi-demo/` untouched;
  the plugin's source (`src/`) unchanged (no UI text change, PRD Won't).
- **Can Modify**: `test/live/{vault,harness,capture,cdp,page}.ts` (additive options and methods), `README.md`,
  `docs/configuration.md`, `docs/live-testing.md`, `scripts/README.md`, memory docs, `package.json` scripts,
  `.gitignore`.
- **Must Not Touch**: `manabi-demo/` (written only by `npm run demo:build`), `../manabi-privat`, `src/`.

### External Interfaces

#### System Context Diagram

```mermaid
graph TB
    Maintainer[Maintainer on the Mac] -->|npm run docs:screenshots| Cmd[Screenshot command]
    Cmd -->|copy, file times kept| Copy[(Temp vault 'Manabi demo')]
    Demo[(manabi-demo/ read-only)] --> Copy
    Build[(build/ plugin)] --> Copy
    Cmd -->|spawn + CDP| Obsidian[Obsidian 1.15 desktop]
    Obsidian --> Copy
    Cmd -->|PNG| Images[(docs/images/*.png)]
    Cmd -->|report, diagnosis| Out[(test/live/output/docs-shots/)]
    Claude[Claude in the container] -->|reads| Images
    Claude -->|reads| Out
    Claude -->|writes| Docs[README.md, docs/*.md]
    Docs -->|reference| Images
    Tests[npm test: docs checks] -->|verify| Docs
    Tests -->|verify| Images
    Readers[Readers: GitHub, Obsidian plugin browser] -->|read| Docs
```

#### Interface Specifications

```yaml
inbound:
  - name: "Screenshot command"
    type: CLI (npm script, vite-node)
    format: "npm run docs:screenshots [-- --only <name>[,<name>…]]"
    authentication: none (local)
    data_flow: "Maintainer starts a run; output: PNGs, terminal report, exit code"

outbound:
  - name: "Obsidian over CDP"
    type: WebSocket (remote debugging port, localhost)
    format: CDP JSON
    authentication: none (local, isolated profile)
    data_flow: "Runtime.evaluate for scenes and probes; Emulation.setDeviceMetricsOverride; Page.captureScreenshot with clip"
    criticality: HIGH

data:
  - name: "docs/images/"
    type: files (PNG, committed)
    data_flow: "One file per shot name; written only when the shot succeeds"
  - name: "test/live/output/docs-shots/"
    type: files (gitignored)
    data_flow: "report.json (per shot: name, file, size, status, reason, brightness, cleanup errors, Obsidian version, window); failed/<name>.png (whole window) and failed/<name>.json (window state)"
```

### Cross-Component Boundaries (if applicable)

- **API Contracts**: the shot registry (`DOC_SHOTS` names) is the contract between the command, the docs and the
  docs check: a name is a file `docs/images/<name>.png`.
- **Team Ownership**: Claude writes code and docs; the maintainer runs the command and adds demo content through
  the private vault (handoff of 2026-11-28).
- **Shared Resources**: `manabi-demo/` (read-only here), `build/` (the plugin build the command installs).
- **Breaking Change Policy**: renaming a shot renames its file and every reference in one change; the docs check
  fails on any mismatch.

### Project Commands

```bash
Install: npm install
Dev:     npm run dev
Test:    npm test                      # includes the new docs checks
Lint:    npm run lint
Build:   npm run build                 # also the plugin build the screenshot command installs
Live:    npm run test:live             # existing live tests (unchanged)
Demo:    npm run demo:open             # existing: open a copy of the demo vault
Shots:   npm run build && OBSIDIAN_EXPECT_VERSION=1.15.0 npm run docs:screenshots   # NEW, on the Mac
         npm run docs:screenshots -- --only=form-new-vocab,note-book                # NEW, some shots (also `--only a,b`)
```

## Solution Strategy

- Architecture Pattern: a small pipeline on top of the existing live harness. A declarative **shot registry**
  (name, region, scene) is run by a **shot runner** in one Obsidian session; the docs are plain Markdown that
  reference the shots by name, and a **docs check** in the unit suite keeps docs, images and plugin in step.
- Integration Approach: reuse launch, isolation, window marking, theme check and cleanup stack of the mockup run;
  add three small capabilities the harness lacks (a clipped shot, a named vault copy that keeps file times, a
  clean-state snippet). The entry point mirrors `demo:open` (`scripts/live-open.ts` → `test/live/openSession.ts`).
- Justification: the mockup screenshots already solved launching, the settings window and theme verification on
  1.15; a script (not a vitest file) prints progress, runs only when started and supports `--only` (ADR-1).
- Key Decisions: ADR-1 … ADR-9 below.

## Building Block View

### Components

```mermaid
graph LR
    Entry[scripts/docs-screenshots.ts] --> Runner[test/live/docShots.ts<br/>shot runner]
    Runner --> Registry[test/live/docScenes.ts<br/>DOC_SHOTS registry + scenes]
    Runner --> Harness[harness.ts<br/>launch, named copy]
    Runner --> Capture[capture.ts<br/>CaptureWindow.shoot clip]
    Registry --> Driver[driver.ts]
    Registry --> Page[page.ts snippets<br/>region rect, clean state]
    Capture --> Cdp[cdp.ts]
    Runner --> Images[(docs/images)]
    Runner --> Report[(test/live/output/docs-shots)]
    Check[test/docs/user-docs.test.ts<br/>docs check] --> Registry
    Check --> DocsMd[README.md + docs/*.md]
    Check --> Images
    Check --> Plugin[real commands via loadPlugin]
```

| Component | Responsibility (exactly one) | PRD |
|---|---|---|
| Shot registry `test/live/docScenes.ts` | What each picture shows: name, region, size, scene (set-up steps) | UD-4.2, UD-8.1, scene part of UD-2.2/2.3/2.5/7.1 |
| Shot runner `test/live/docShots.ts` | Running a list of shots against a stage (`ShotStage`, live: `driverStage`) that opens a frame (`ShotFrame`) per shot: reset to the start layout, clean state, capture, verify, write, report, diagnosis, cleanup; `prepareDocWindow` records the start layout | UD-4.1, UD-4.4, UD-4.7, UD-5.1–5.5 |
| Harness additions (`vault.ts`, `harness.ts`) | A temp copy named `Manabi demo` with the demo's file times, removed with its parent | UD-4.1, UD-4.3, UD-5.5 |
| Capture addition (`capture.ts`, `cdp.ts`) | A screenshot of a rectangle in the captured window | UD-4.2 |
| Page snippets (`page.ts`) | Measuring a region in the captured window's document; the clean state (no caret, tooltips, notices; status bar in clipped shots) | UD-4.2, UD-4.4 |
| Entry `scripts/docs-screenshots.ts` + npm script | Parsing `--only a,b` / `--only=a,b`, starting the runner, exit code | UD-5.4 |
| Docs pages (`README.md`, `docs/*.md`) | The text: overview, guides, reference, developer docs | UD-1.x, UD-2.x, UD-3.x, UD-6.1, UD-7.x |
| Docs check `test/docs/user-docs.test.ts` | Links and anchors, image references ↔ registry ↔ files, image size and dimensions, command coverage, banned terms, README image addresses | UD-1.2, UD-2.7, UD-3.1, UD-3.2, UD-4.5 (alt present), UD-4.6, UD-4.7 (size), UD-8.1 (dimensions) |
| Live-testing docs (`docs/live-testing.md`) | How to run the command, what it needs, where output goes | UD-5.6 |

### Directory Map

**Component**: screenshot command
```
.
├── scripts/
│   └── docs-screenshots.ts            # NEW: entry (vite-node), --only, exit code
├── test/live/
│   ├── docScenes.ts                   # NEW: DOC_SHOTS registry and scenes (no harness import)
│   ├── docShots.ts                    # NEW: shot runner (one session, report, diagnosis)
│   ├── capture.ts                     # MODIFY: CaptureWindow.shoot(clip?), setHeight(height) on the window's own client
│   ├── cdp.ts                         # MODIFY: screenshot({ clip }) option
│   ├── page.ts                        # MODIFY: regionRectSnippet, cleanStateSnippet (+ undo)
│   ├── vault.ts                       # MODIFY: copyTempVault options { name, keepTimes }
│   └── harness.ts                     # MODIFY: copyVault(source, { name, keepTimes }); owned root removal
├── test/live-unit/
│   ├── docShots.test.ts               # NEW: runner logic with a fake driver (report, keep old file on failure, --only)
│   ├── vault.test.ts                  # MODIFY: name + kept file times
│   └── capture.test.ts                # MODIFY (or NEW): clip passed through, rect rounding
├── package.json                       # MODIFY: "docs:screenshots"
└── .gitignore                         # (test/live/output/ already ignored)
```

**Component**: documentation
```
.
├── README.md                          # MODIFY: overview (UD-1)
└── docs/
    ├── README.md                      # NEW: index (UD-2.1)
    ├── getting-started.md             # NEW: tutorial (UD-2.2)
    ├── note-kinds.md                  # NEW: reference + schema table (UD-2.3, UD-3.3, UD-3.5)
    ├── flashcards-and-review.md       # NEW: how-to (UD-2.4)
    ├── configuration.md               # MODIFY: the Settings page (UD-2.5)
    ├── templates.md                   # NEW (Should): UD-7.1
    ├── migrating-from-templater.md    # NEW (Should): UD-7.2
    ├── another-quick-switcher.md      # NEW (Should): UD-7.3
    ├── development.md                 # NEW: developer sections from the README (UD-6.1)
    ├── live-testing.md                # MODIFY: docs screenshots section (UD-5.6)
    └── images/                        # NEW: <name>.png, one per DOC_SHOTS entry
```

**Component**: docs check
```
.
└── test/docs/
    └── user-docs.test.ts              # NEW
```

### Interface Specifications

#### Interface Documentation References

```yaml
interfaces:
  - name: "Live harness API"
    doc: docs/live-testing.md#harness-api-testliveharnessts
    relevance: HIGH
    sections: [launchObsidian, copyVault, Driver]
    why: "The runner is built on it; the additions are documented there"
  - name: "Docs screenshots"
    doc: docs/live-testing.md (NEW section "Docs screenshots")
    relevance: HIGH
    why: "UD-5.6"
```

#### Data Storage Changes

No database. Files only:

```yaml
docs/images/<name>.png:            # committed; written only on success; never deleted by the runner
  format: PNG from Page.captureScreenshot, deviceScaleFactor 1
  size: ≤ 500 KB (UD-4.7)
  dimensions: README shots 1200 × 800 (UD-8.1); others the region's size
test/live/output/docs-shots/report.json:   # gitignored, written after every shot (the last write is the final report)
  obsidian: string                  # app version
  window: { width: 1200, height: 800 }
  shots: [{ name, file, status: "taken" | "failed" | "skipped", reason?, bytes?, width?, height?, brightness?, cleanupErrors: string[] }]
test/live/output/docs-shots/failed/<name>.png   # whole window when the shot failed
test/live/output/docs-shots/failed/<name>.json  # { name, reason, region, cleanupErrors, window } (window: driver diagnose, open modals, leaves)
                                                # a shot taken later removes its stale failed/<name>.png and .json
```

#### Internal API Changes

```yaml
copyTempVault(source, options):            # test/live/vault.ts
  options:
    pluginDir: string                      # existing
    tmpRoot?: string                       # existing
    + name?: string                        # NEW: the vault folder's name inside the temp dir (default: the temp dir itself)
    + keepTimes?: boolean                  # NEW: copy keeps access and modification times (fs.cp preserveTimestamps)
  returns: vault path (real path)          # unchanged; with name: <tmp>/<random>/<name>

copyVault(source, options?)                # test/live/harness.ts
  + options: { name?, keepTimes? }         # NEW, passed through; the owned entry removes the random parent too

CdpClient.screenshot(options)              # test/live/cdp.ts
  + clip?: { x, y, width, height }         # NEW: sent as clip with scale 1 (CSS px, integers)

CaptureWindow.shoot(clip?)                 # test/live/capture.ts, NEW
  returns: Buffer                          # PNG of the window this capture marked (main or settings window)

CaptureWindow.setHeight(height)            # test/live/capture.ts, NEW
  effect: the captured window gets that height (a taller clipped shot); close() returns it to the base size

regionRectSnippet(selector | HeadingSpan | EditorLines)   # test/live/page.ts, NEW
  returns: { x, y, width, height } | null  # in the captured window's document (window.__mnbMarked), rounded outward;
                                           # { heading } = a settings section: from that heading to the next one of its level;
                                           # { heading, through } = on to the end of the section of the later heading `through`;
                                           # { editorLines: { from, before } } = the active editor's lines from the line `from`
                                           #   (and `before` lines above it) to the last non-empty line, padded by 12 px (CodeMirror view)

cleanStateSnippet({ hideStatusBar? }) / undoCleanStateSnippet()   # test/live/page.ts, NEW
  effect: style element hiding caret, tooltips, hover popovers and notices (and the status bar with hideStatusBar); blur the active element

DOC_SHOTS: readonly DocShot[]              # test/live/docScenes.ts, NEW

prepareDocWindow(ui): Promise<void>        # test/live/docShots.ts, NEW
  effect: after launch: viewport 1200 × 800, index, Homepage note and Notebook Navigator in, start-up popups closed;
          the window set to the start layout (one main-area tab with the home note, sidebars as at start) and recorded;
          failures name the main-area leaves

interface ShotStage { ui, cleanups, reset(), openFrame({ height, hideStatusBar }): Promise<ShotFrame>, diagnose() }
interface ShotFrame { rect(region), shoot(clip?), settle(), close() }   # test/live/docShots.ts, NEW
driverStage(ui): ShotStage                 # the live stage (Driver + CaptureWindow); reset() = closeAll, back to the recorded start layout, mouse away
runDocShots(stage, shots, out): Promise<DocRun>   # test/live/docShots.ts, NEW; out = { images, report, obsidian, log, only? }
```

#### Application Data Models

```pseudocode
ENTITY: DocShot (NEW, test/live/docScenes.ts)
  FIELDS:
    name: string            # kebab-case; the file docs/images/<name>.png and the --only key
    region: Region          # what to clip
    height?: number         # window height (CSS px) for a clipped shot taller than 800; never for "window" shots (README)
    scene: (ui: Driver) => Promise<void>   # sets up the state; registers undo with ui.onCleanup
  INVARIANTS:
    names unique; region "window" ⇒ the shot is 1200 × 800 and sets no height

TYPE: Region =
    "window"                               # the whole 1200 × 800 viewport (README shots, layout)
  | { selector: string }                   # first match in the captured window, e.g. ".workspace-leaf.mod-active .view-content"
  | HeadingSpan                            # { heading, through? }: a settings section by its heading text, on through the section of a later heading
  | EditorLines                            # { editorLines: { from, before } }: lines of the active editor from the line `from` (and `before` lines above) to the last non-empty line

ENTITY: ShotResult (NEW, test/live/docShots.ts)
  FIELDS: name, status ("taken" | "failed" | "skipped"), reason?, bytes?, width?, height?, brightness?, cleanupErrors[]

ENTITY: DocRun (NEW)
  FIELDS: obsidian, window, shots: ShotResult[]
  BEHAVIORS: summary(): "taken n · failed m: <names>" (+ " · skipped k" with --only); failed(): boolean
```

#### Integration Points

```yaml
- from: shot runner
  to: Obsidian
    - protocol: CDP over WebSocket (existing CdpClient)
    - data_flow: "scenes via Runtime.evaluate (Driver), metrics override 1200 × 800 @1x, clipped screenshots"
- from: docs check
  to: shot registry
    - protocol: TypeScript import (pure; docScenes.ts imports Driver as a type only)
    - data_flow: "the list of shot names"
- from: docs check
  to: plugin
    - protocol: loadPlugin (test/helpers/pluginEnv.ts) on the Obsidian mock
    - data_flow: "registered command names (app.commands.commands)"
```

### Implementation Examples

#### Example: a shot in the registry

**Why this example**: shows how a scene, its region and its undo fit together.

```typescript
// test/live/docScenes.ts — guidance, not prescriptive
const V = "日本語の柱 - にほんごのはしら (Pillars of Japanese)/語彙 - ごい (Vocabulary)";

export const DOC_SHOTS: readonly DocShot[] = [
	{
		name: "note-vocab",
		region: { selector: ".workspace-leaf.mod-active .view-content" },
		scene: async (ui) => {
			await ui.open(`${V}/いらっしゃる.md`, "preview");
			await ui.untilTrue(`!!document.querySelector(".workspace-leaf.mod-active .block-language-manabi-vocab .mnb-vocab-card")`, "the vocab card");
		},
	},
	{
		name: "form-new-vocab",
		region: { selector: ".workspace-leaf.mod-active .view-content" },
		scene: async (ui) => {
			await ui.command("manabi:new-vocab");
			await ui.untilForm((f) => "title" in f.fields, "the New vocab form");
			await ui.setField("title", "食べる"); // never Create: nothing is written (PRD rule 1)
		},
	},
	{
		name: "settings-flashcards",
		region: { heading: "Flashcards" },
		scene: async (ui) => {
			await ui.openSettings("manabi"); // closed by the runner's clean step
		},
	},
];
```

#### Example: the runner's loop

**Why this example**: the failure rule (old file stays, diagnosis kept) and the clean state are the subtle parts.

```typescript
// test/live/docShots.ts — guidance
for (const shot of shots) {
	const outcome = await runScenario(async () => {
		await stage.reset();                 // modals, forms, settings closed; the recorded start layout (prepareDocWindow)
		await shot.scene(stage.ui);
	}, async () => {
		const frame = await stage.openFrame({ height: shot.height ?? 800, hideStatusBar: shot.region !== "window" });
		try {                                // theme, clean state (undone by frame.close)
			const clip = shot.region === "window" ? undefined : checkClip(shot.region, await frame.rect(shot.region));
			const png = await frame.shoot(clip); // checked light, as verifiedShot
			await writeAtomic(target(shot.name), png);   // written next to the target, then renamed
			return [shot.name];
		} finally { await frame.close(); }
	}, stage.cleanups);
	// outcome.error ⇒ failed: keep docs/images/<name>.png, save whole window + diagnose() to output/failed/; report.json is written after every shot
}
```

#### Test Examples as Interface Documentation

```typescript
// test/docs/user-docs.test.ts — guidance
it("UD-4.6 references every shot of the registry and only those, and each file exists", () => {
	const referenced = imageRefs(allDocs()).map(shotNameOf);      // docs/images/<name>.png or the raw.githubusercontent address
	expect(new Set(referenced)).toEqual(new Set(DOC_SHOTS.map((s) => s.name)));
	for (const name of referenced) expect(existsSync(`docs/images/${name}.png`)).toBe(true);
});

it("UD-1.2 addresses README images on the default branch", () => {
	for (const src of imageRefs([readme]).map((r) => r.src)) {
		expect(src).toMatch(/^https:\/\/raw\.githubusercontent\.com\/MMoMM-org\/obsidian-manabi\/main\/docs\/images\/[a-z0-9-]+\.png$/);
	}
});
```

## Runtime View

### Primary Flow

#### Primary Flow: the maintainer takes the screenshots

1. The maintainer runs `npm run build`, then `npm run docs:screenshots` (optionally `-- --only a,b`).
2. The entry checks `--only` names against `DOC_SHOTS` (unknown name → exit 1 before launching).
3. The runner copies `manabi-demo/` to `<tmp>/<random>/Manabi demo`, file times kept, plugin build installed.
4. `launchObsidian` starts Obsidian with an isolated profile, waits for the layout, community plugins and Manabi;
   the runner waits for the index, the Homepage note and Notebook Navigator, then closes start-up popups.
5. For each shot: clean state → scene → capture (clip) → light check → write → undo; print `name: taken` or
   `name: failed — reason`.
6. The runner writes `report.json`, prints `taken n · failed m: names`, closes Obsidian, removes the copy; exit 1
   when a shot failed.
7. Claude reads the PNGs and the report, adjusts scenes or pages; the maintainer re-runs `--only` the shots
   concerned.

```mermaid
sequenceDiagram
    actor M as Maintainer
    participant E as docs-screenshots.ts
    participant R as docShots runner
    participant H as harness
    participant O as Obsidian (CDP)
    M->>E: npm run docs:screenshots -- --only x
    E->>R: runDocShots(selected)
    R->>H: copyVault(demo, {name:"Manabi demo", keepTimes})
    R->>H: launchObsidian(vault)
    H->>O: spawn, wait layout + plugins
    loop each shot
        R->>O: clean state, scene
        R->>O: region rect
        R->>O: Page.captureScreenshot(clip)
        O-->>R: PNG
        R->>R: light check, write docs/images/x.png
        R->>O: undo (cleanup stack)
    end
    R->>H: session.close() (quit, remove copy)
    R-->>M: summary, exit code
```

### Error Handling

- Unknown `--only` name: exit 1 before launching, listing the valid names.
- Obsidian missing, wrong version, launch timeout: the harness's error (exists today) is printed; no shot taken;
  exit 1.
- Scene fails (path missing, view not rendered, dialog not opened within the Driver timeout): the shot is
  `failed` with the Driver's message; the whole window and `diagnose()` go to `output/docs-shots/failed/`; the old
  `docs/images/<name>.png` stays; the next shot runs.
- Region not found or zero-sized: `failed`, reason names the region.
- Region outside the window (a cut-off picture is a wrong one): `failed`, the reason gives the region, its size and
  position and the window size.
- `--only` (also `--only=a,b`): the other shots are `skipped` in the report; the summary adds `· skipped k`.
- The vault name is validated as one folder name (`copyTempVault` throws otherwise).
- Light check fails (mean brightness ≤ 140 on 3 tries): `failed` with the value (a dark crop shows a real theme
  problem or a wrong region).
- Cleanup step fails: recorded in `cleanupErrors`; the next shot's clean step (`closeAll`, which throws on a
  leftover dialog) fails that shot rather than capturing a polluted screen.
- Ctrl-C or crash: the harness's emergency cleanup kills Obsidian and removes the temp dirs (exists today; the
  named copy's random parent is registered too).

## Deployment View

No change to the plugin's deployment. The command is a dev tool; it runs on the maintainer's Mac only. README
images show in Obsidian's plugin browser after the branch is merged to `main` (CON-4).

## Cross-Cutting Concepts

### Pattern Documentation

```yaml
- pattern: test/live mockup screenshots (screenshots.test.ts, docs/live-testing.md "Mockup screenshots")
  relevance: HIGH
  why: "Window marking, settings window target, theme verification, runScenario + cleanup stack are reused"
- pattern: vite-node entry for the harness (scripts/live-open.ts → test/live/openSession.ts)
  relevance: MEDIUM
  why: "Same shape for scripts/docs-screenshots.ts → test/live/docShots.ts"
- pattern: docs checks in the unit suite (test/docs/configuration.test.ts, demo-vault.test.ts)
  relevance: MEDIUM
  why: "Same style for user-docs.test.ts"
- pattern: Diátaxis-lite page set (NEW for this repo)
  relevance: MEDIUM
  why: "Tutorial (getting started), how-to (flashcards and review, templates, migration), reference (note kinds, settings)"
```

### User Interface & UX (if applicable)

**Information Architecture:**
- README (amended 2026-11-28): tagline · 3 screenshots with captions · features (each links to a guide) · Works well
  with · Privacy (a short list; links `PRIVACY.md` for the details and `SECURITY.md`) · Installation (the only home
  of install details; other pages link it) · Documentation (link to `docs/README.md`) · License. Links to doc pages use absolute
  `https://github.com/MMoMM-org/obsidian-manabi/blob/main/docs/<page>.md` addresses (CON-4: the plugin browser's
  handling of relative non-image links is unverified).
- `docs/README.md` (amended 2026-11-28): Start here (getting started) · Guides (flashcards and review, templates,
  migrating from Templater, Another Quick Switcher) · Reference (note kinds, settings) · For developers
  (`development.md`, `live-testing.md`, `submission-checklist.md`).
- Settings page (amended 2026-11-28): `docs/configuration.md`, title "Settings", link text "Settings".
- Each user page: one opening sentence (who, what you have at the end), task sections, "Next" links at the end.
  Developer pages (`development.md`, `live-testing.md`, `submission-checklist.md`) have no "Next" section (amended
  2026-11-28).
- One home per topic (amended 2026-11-28): Spaced Repetition behaviour only on `flashcards-and-review.md` (other
  pages link its anchors); install details only in the README's Installation; privacy details only in `PRIVACY.md`.
- Doc pages link each other relatively (`note-kinds.md#vocab`) and show images relatively (`images/<name>.png`).

**Screenshot set** (registry names; the scenes are set in `docScenes.ts`, adjusted while iterating):

| Page | Shots |
|---|---|
| README (window, 1200 × 800) | `readme-vocab-form`, `readme-chapter`, `readme-home` |
| Getting started | `setup-preview`, `type-picker`, `form-new-vocab`, `note-book`, `form-new-chapter`, `note-chapter`, `side-panel` |
| Note kinds | `note-vocab`, `note-kanji`, `form-new-kanji`, `note-grammar`, `note-collection`, `note-personal`, `note-exercise` (book and chapter reuse `note-book`, `note-chapter`) |
| Flashcards and review | `flashcard-line`, `review-tags` |
| Settings | `settings-languages`, `settings-romaji`, `settings-linking`, `settings-flashcards`, `settings-reviews`, `settings-notes`, `settings-display`, `settings-folders`, `settings-templates` |
| Templates (Should) | `template-updates` |
| Another Quick Switcher (Should) | `quick-switcher-romaji` |

A shot may appear on more than one page; every registry name is used at least once (UD-4.6).

**Accessibility:** every image has alt text that says what it shows (not the file name); captions under README
images (amended 2026-11-28: the caption is a separate italic paragraph under the image); headings in order;
descriptive link texts.

### System-Wide Patterns

- Security / privacy: the copy is named `Manabi demo` (Obsidian shows the folder name as the vault name); captures
  are page content only (no native title bar); only demo content is opened; Claude checks every new picture for
  paths and names (UD-4.3).
- Error Handling: per shot, isolated (above); the run never stops at the first failure.
- Performance: not a target (perf is noise here); a full run is expected to take a few minutes.
- i18n/L10n: docs in English; the demo's native language (German) appears in screenshots as content.
- Logging: terminal lines per shot plus `report.json`; Obsidian's own log path is printed by the harness.

## Architecture Decisions

- [x] ADR-1 Command shape: a standalone vite-node script `scripts/docs-screenshots.ts` with the runner in
  `test/live/docShots.ts`, not a vitest live test.
  - Rationale: prints progress per shot (the live vitest config filters console output), runs only when started,
    supports `--only`, sets its own exit code; mirrors `demo:open`.
  - Trade-offs: the runner's logic is unit-tested in `test/live-unit/` with a fake driver instead of being a test.
  - User confirmed: 2026-11-28

- [x] ADR-2 Resolution (amended 2026-11-28): viewport 1200 × 800 at device scale factor 1 by default; README shots
  are the whole viewport (fixed at 1200 × 800), the others a clip of it; a clipped shot may set a taller window
  (`DocShot.height`) when its region is taller than 800.
  - Rationale: README shots fit the directory listing size (UD-8.1) without a second export; PNG sizes stay well
    under 500 KB; one viewport for all shots keeps the layout the same in every picture.
  - Trade-offs: less sharp on retina screens.
  - Amendment: the first Mac runs (T1.4) showed settings sections taller than 800 px; cutting them would show a
    wrong picture. The window is restored to 1200 × 800 after the shot.
  - User confirmed: 2026-11-28

- [x] ADR-3 Time labels: the copy keeps the demo's file times (`fs.cp` `preserveTimestamps`); no frozen clock, no
  fixed relative times; a picture that changed only in its time labels is not committed (UD-4.4 amended).
  - Rationale: the user found strict time determinism unnecessary; keeping the file times avoids "just now" on
    every note at one option's cost.
  - Trade-offs: the home note's recent list can differ between runs and clones (checkout times).
  - User confirmed: 2026-11-28 ("ist doch eigentlich egal" → the light variant)

- [x] ADR-4 (amended 2026-11-28) Docs checks in `npm test` (`test/docs/user-docs.test.ts`): links and anchors resolve; images
  referenced ↔ registry ↔ files; alt text present; PNG ≤ 500 KB and README shots 1200 × 800; README image
  addresses absolute on `main`; every registered command name (dev-only excepted) appears in the docs; "own note"
  absent. Setting coverage stays in `configuration.test.ts`; the schema table is reviewed by hand.
  - Amendment (2026-11-28): absolute repo links (`github.com/MMoMM-org/obsidian-manabi/blob|tree/main/...`) are
    resolved against the working tree like relative ones; the "own note" check is a word-boundary match; named
    exception sets (`UNREFERENCED_SHOT_EXCEPTIONS`, `UNDOCUMENTED_COMMAND_EXCEPTIONS`) apply behind the
    `PAGES_COMPLETE` flag, now on; reference-style links and linked images are parsed;
    `test/docs/reviews.test.ts` (spec 002 RV checks) now reads `docs/flashcards-and-review.md`.
  - Rationale: catches the drift the PRD names (UD-2.7, UD-3.1, UD-3.2, UD-4.6) on every run, in the container.
  - Trade-offs: a docs-only change can fail the suite (wanted); the image checks need the PNGs committed.
  - User confirmed: 2026-11-28

- [x] ADR-5 Region capture: CDP `Page.captureScreenshot` with `clip`, measured in the captured window's document
  (`window.__mnbMarked`) after the clean step; regions are a CSS selector, a settings section by heading, or the
  whole window. No PNG encoder or image library.
  - Rationale: Chromium crops exactly and fast; the settings window is reached through the existing window
    marking; no new dependency (CON-2).
  - Trade-offs: a selector tied to Obsidian's or Manabi's DOM can break with a version; it fails by name.
  - User confirmed: 2026-11-28

- [x] ADR-6 Vault name and cleanup: the copy lives at `<tmp>/<random>/Manabi demo`; the harness removes the random
  parent with the vault (on close and in the emergency cleanup).
  - Rationale: Obsidian shows the vault folder's name; `manabi-live-vault-XXXX` would appear in pictures (UD-4.3).
  - Trade-offs: an additive option in `copyTempVault`/`copyVault`.
  - User confirmed: 2026-11-28

- [x] ADR-7 Clean state per shot (amended 2026-11-28): `closeAll()`, the window returned to the recorded start
  layout (one main-area tab with the home note, the sidebars as at start), mouse moved away, active element blurred, a temporary style hiding the caret,
  tooltips, hover popovers and notices, and in clipped shots the status bar (README shots keep it), undone after
  the shot; start-up popups (Homepage, release notes) closed once after launch, then the start layout recorded.
  - Rationale: UD-4.4 without touching the plugin or the demo vault.
  - Trade-offs: the hiding style must not hide what a picture is about (a notice is never a docs subject here).
  - Amendment: the first Mac runs (T1.4) showed that the Homepage plugin's home note is the layout a user sees, so
    "one empty tab" was replaced by the recorded start layout; the status bar showed in clipped pictures.
  - User confirmed: 2026-11-28

- [x] ADR-8 Image addresses: README images as plain Markdown with absolute
  `https://raw.githubusercontent.com/MMoMM-org/obsidian-manabi/main/docs/images/<name>.png`; README links to doc
  pages absolute on `github.com/…/blob/main/`; doc pages use relative paths; no `<picture>`, no LFS, no GitHub
  alerts in the README.
  - Rationale: works on GitHub, in the plugin browser and on the directory whatever their rewriting does (CON-4).
  - Trade-offs: README images show only after the merge to `main` (also true for relative ones in the plugin
    browser); on the branch they show on GitHub only once `main` has them.
  - User confirmed: 2026-11-28

- [x] ADR-9 Failure output: a failed shot never overwrites `docs/images/<name>.png`; its whole window and window
  state go to `test/live/output/docs-shots/failed/` (gitignored); each successful PNG is written next to its target
  and renamed over it.
  - Rationale: UD-5.3; a half-written file never replaces a good one.
  - Trade-offs: the maintainer sends Claude the failed folder's files when a failure is unclear (they are in the
    repo working tree, which Claude can read).
  - User confirmed: 2026-11-28

## Quality Requirements

- Usability: every guide page has at least one screenshot; every image has alt text; README shows 3 captioned
  screenshots; pages start with who/what and end with "Next".
- Correctness: zero broken links or anchors; zero missing or unused images; every registered command name in the
  docs; "own note" absent (all checked in `npm test`).
- Size: every PNG ≤ 500 KB; README shots exactly 1200 × 800 (checked in `npm test`).
- Privacy: no picture shows a user name, local path or temp folder name (Claude's review of each new picture).
- Reliability: one failing shot does not stop the run; no Obsidian process or temp vault left after a run or
  Ctrl-C; two runs differ at most in time labels.
- Performance: no target (perf tests are noise in this environment).

## Acceptance Criteria

**Command (PRD UD-5.x, UD-4.1, UD-4.4, UD-4.7)**
- [ ] WHEN the maintainer runs `npm run docs:screenshots`, THE SYSTEM SHALL take every `DOC_SHOTS` entry in one
  Obsidian session on a copy of `manabi-demo/` and write each successful shot to `docs/images/<name>.png` (UD-5.1, UD-4.1)
- [ ] WHEN a shot finishes, THE SYSTEM SHALL print its name and "taken" or "failed — <reason>"; at the end it SHALL
  print the counts and the failed names and exit 1 if any failed (UD-5.2)
- [ ] IF a shot's scene, region or light check fails, THEN THE SYSTEM SHALL keep the existing image file, save the
  whole window and the window state under `test/live/output/docs-shots/failed/`, and continue (UD-5.3)
- [ ] WHEN `--only a,b` is given, THE SYSTEM SHALL take only those shots; IF a name is unknown, THEN it SHALL exit 1
  before launching and list the valid names (UD-5.4)
- [ ] WHEN the run ends or is interrupted, THE SYSTEM SHALL quit the Obsidian it started and remove the temp vault
  and its parent folder (UD-5.5)
- [ ] THE SYSTEM SHALL leave `manabi-demo/` unchanged by a run (UD-4.1)
- [ ] WHILE taking a shot, THE SYSTEM SHALL show no caret, tooltip, hover popover, notice, leftover dialog or extra
  tab (UD-4.4)

**Pictures (PRD UD-4.2, UD-4.3, UD-8.1, UD-4.7)**
- [ ] WHERE a shot's region is a selector or a settings heading, THE SYSTEM SHALL capture exactly that rectangle of
  the window showing it (main or settings window) (UD-4.2)
- [ ] THE SYSTEM SHALL name the vault copy `Manabi demo`, so no temp folder name can appear (UD-4.3)
- [ ] THE SYSTEM SHALL capture at 1200 × 800, scale 1; README shots SHALL be the whole viewport (UD-8.1)

**Docs check (PRD UD-1.2, UD-2.7, UD-3.1, UD-3.2, UD-4.5, UD-4.6, UD-4.7)**
- [ ] THE SYSTEM SHALL fail `npm test` when a relative link or anchor in `README.md` or `docs/*.md` has no target;
  absolute repo links count as relative (amended 2026-11-28) (UD-2.7)
- [ ] THE SYSTEM SHALL fail `npm test` when a referenced image is missing, an image file or registry name is not
  referenced, or an image has no alt text (UD-4.5, UD-4.6)
- [ ] THE SYSTEM SHALL fail `npm test` when a PNG exceeds 500 KB or a README shot is not 1200 × 800 (UD-4.7, UD-8.1)
- [ ] THE SYSTEM SHALL fail `npm test` when a README image address is not
  `https://raw.githubusercontent.com/MMoMM-org/obsidian-manabi/main/docs/images/<name>.png` (UD-1.2)
- [ ] THE SYSTEM SHALL fail `npm test` when a command the plugin registers (dev-only excepted) is not named in the
  docs, or when "own note" appears as a word (amended 2026-11-28) (UD-3.1, UD-3.2)

**Docs content (PRD UD-1.1, UD-1.3, UD-1.4, UD-2.1–2.6, UD-3.3–3.5, UD-6.1, UD-7.x, UD-5.6)** — verified by
review against the code (spec-compliance review per task), not by the suite:
- [ ] THE README SHALL hold the overview sections and no developer section; `docs/development.md` SHALL hold each
  moved section, and links to them SHALL point there (UD-1.1, UD-1.3, UD-6.1)
- [ ] THE README's Privacy section SHALL name every network use (UD-1.4)
- [ ] THE docs SHALL hold the pages and content of UD-2.1–2.6, UD-3.3–3.5, UD-7.1–7.3, and `docs/live-testing.md`
  the command's section (UD-5.6)

## Risks and Technical Debt

### Known Technical Issues

- Issue #26: "New chapter" from the command palette cannot create a chapter; the `form-new-chapter` scene opens
  the form from the book note's Add chapter button.
- The demo has no kanji, exercise, adjective, kanji-titled vocab, grammar with pattern/JLPT or chapter-tagged
  vocab until the handoff of 2026-11-28 is done; those shots fail by name until then (`note-kanji`,
  `form-new-kanji` may use a filled form only if the note is still missing — decided while iterating).
- Translate is not in the demo: forms show no translation suggestions.

### Technical Debt

- `captureState`/`shootVerified` in `screenshots.test.ts` stay file-local; the docs runner has its own light-only
  loop (about 30 lines) instead of a shared helper. Extracting one would touch the mockup run (Must Preserve).

### Implementation Gotchas

- The Homepage plugin opens `Manabi.md` at start in addition to the `workspace.json` tab; wait for it before the
  first shot, and reset tabs per shot (`closeAll()` does not close tabs).
- Measure the clip after the clean step and after the scene settles: layout shifts with the style and with
  CodeMirror rendering more lines.
- The settings open in their own window on desktop 1.15: region rects must come from that document
  (`window.__mnbMarked`), and the screenshot from that window's client (`CaptureWindow`'s own client).
- A settings section is not one element: the rect spans from its heading to the next heading of the same level.
- The form view is a workspace leaf (`manabi-form`), not a modal; never press Create.
- `fs.cp` `preserveTimestamps` keeps times of copied files; the plugin build installed afterwards gets new times
  (irrelevant to the pictures).
- README images show in the plugin browser only from `main`; check them there after the merge.

## Glossary

### Domain Terms

| Term | Definition | Context |
|------|------------|---------|
| Demo vault | `manabi-demo/`, the public vault built from the author's notes tagged `manabi/demo` (spec 003) | The only source of screenshot content |
| Note kind | Vocab, kanji, grammar, collection, personal note, book, chapter, exercise | One section each in "Note kinds" |
| Shot | One screenshot: a name, a region and a scene | `DOC_SHOTS` entry, file `docs/images/<name>.png` |
| Scene | The steps that bring Obsidian into the state a shot shows, with their undo | `DocShot.scene` |

### Technical Terms

| Term | Definition | Context |
|------|------------|---------|
| CDP | Chrome DevTools Protocol, how the harness drives Obsidian's Electron window | Scenes, metrics, screenshots |
| Clip | The rectangle `Page.captureScreenshot` captures | Region capture (ADR-5) |
| Live harness | `test/live/`: launches an isolated Obsidian and drives it over CDP | Base of the command |
| Diátaxis | Docs split into tutorial, how-to, reference and explanation | Page set |

### API/Interface Terms

| Term | Definition | Context |
|------|------------|---------|
| `--only` | Comma-separated shot names to take | `npm run docs:screenshots -- --only a,b` |
| raw.githubusercontent address | Absolute URL of a file on a branch | README images (ADR-8) |
