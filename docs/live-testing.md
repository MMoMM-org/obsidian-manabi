# Live testing

Most of Manabi's tests run against a behavioural fake of Obsidian (`npm test`). A few checks need the real app: the linker in Live Preview, layout, settings search, IME and the 5k-note perf smoke (SDD ADR-14, research §6.3). The live harness runs those checks on your machine. It starts real Obsidian on a temporary vault and drives it over the Chrome DevTools Protocol (CDP).

## Prerequisites

- macOS with Obsidian installed. The default binary is `/Applications/Obsidian.app/Contents/MacOS/Obsidian`.
- Node 22 or newer. The harness uses Node's built-in `WebSocket`, so it needs no extra dependency.
- A production build of the plugin in `build/` (`main.js`, `manifest.json`, `styles.css`).

## Run it

```bash
npm run build && npm run test:live
```

`npm run test:live` does not build the plugin. Run `npm run build` first every time, or the test runs your last build. If `build/main.js` is missing, the test fails and tells you to build.

The live files run one after another, one Obsidian at a time.

**Logs.** The terminal shows only the progress, one line per Obsidian launch and the summary. Everything else goes to `test/live/output/` (gitignored):

- `live-<timestamp>.log`: the whole run, with every test result, error stack and console line (`[live] LINK-EVENTS`, `[live] SYNTAX-NODES`, diagnostics). **Send this file back after a run.**
- `obsidian-<timestamp>-<pid>-<n>.log`: the stdout and stderr of one Obsidian launch. Its path is in the launch line and in launch errors.

A failed wait prints what it expected, the last value it saw and the window state: open modals, the settings dialog, the active and all leaves, notices, body classes and the index state.

A failing `beforeAll` or `afterAll` makes vitest report that file's tests as skipped; the log names it as `SUITE ERROR … (its tests are reported as skipped)` with the stack, and the summary counts it. The launch line also names Electron and Chromium of the running app (`process.versions`), for the browserslist target.

Settings opened by a test are closed after it (`app.setting.close()`), also when it failed. `closeAll()` closes modals and prompts (a SuggestModal such as the type picker renders in 1.15 as a bare `.prompt`: no title, no close button) by their close buttons, then Escape on the focused top dialog, then a click on the backdrop; whatever is still open after that fails the step by name, so one leaked dialog cannot cover every later screenshot. Wait for a prompt with `untilPrompt(placeholder)`, not `untilModal(title)`. A failed settings open adds a settings probe (the settings object's keys and elements, body children, popouts) and the CDP target list.

Cmd+Enter over CDP: on macOS, CDP cannot deliver Cmd+Enter to the page (host runs 2 and 3, 2026-11-12). The IME test sends it over CDP and also dispatches the same keydown on the focused field, during the composition as an IME key (`isComposing`, keyCode 229). That keydown passes Obsidian's keymap to the form view's scope and the form's keyboard guard, which is what the test proves. One line sums up what was used: `[live] IME proof: Mod+Enter via CDP|synthetic, compositionend real|synthetic`. A plain Enter during the composition always goes through CDP. A real Cmd+Enter with a real IME stays a manual check: see the IME rows in `test/manual/results.md` (T7.5).

When no Obsidian binary is found (Linux container, CI), every live test is skipped and the run exits 0. The CDP client's socket test (`test/live/cdp.socket.test.ts`) still runs, because it uses a fake DevTools endpoint.

What the run includes:

| File | What it checks |
|------|----------------|
| `test/live/harness.selftest.test.ts` | The vault opens with Manabi loaded. A Manabi command runs via `app.commands.executeCommandById`, and the result is read from disk. Cleanup is checked. |
| `test/live/firstRun.test.ts` | An empty vault shows "Set up Manabi" once and writes nothing; "Not now" sticks across a plugin reload; a vault with notes gets one notice (AC-1.1, 1.2, 1.3, 1.7). |
| `test/live/init.test.ts` | Initialize vault: preview before any write, Create, report counts, an existing template kept unchanged, a second run with nothing to do and no file changed (AC-1.4, 1.5, 1.6). |
| `test/live/nfd.test.ts` | A vocab folder written NFD on disk is found through the NFC setting; init creates no NFC twin (AC-18.5). |
| `test/live/form.test.ts` | Vocab with kanji through the real form (frontmatter, tags, `linker-include`, kanji companion), the form tab surviving another note, "Create anyway", the edit conflict after an external write, IME composition + Enter (AC-2.1, 2.2, 2.6, 3.6, 3.7, 10.7, 11.6, 18.1, 18.2). |
| `test/live/mobile.test.ts` | `app.emulateMobile(true)` on a 390 × 844 viewport: More collapsed, Create/Cancel on screen, targets ≥ 44 px (AC-18.3, secondary: no on-screen keyboard). |
| `test/live/linker.test.ts` | Automatic links in Live Preview and Reading view, none in code, links, math, comments, tags, embeds, properties or the cursor line; hover preview and click open; the file never changes (AC-10.1, 10.3, 10.4). Prints `[live] LINK-EVENTS` lines (see below). |
| `test/live/linker.targets.test.ts` | Words with several targets (spec 005, #46) in Live Preview and Reading view: double underline, no `href` or `internal-link`, link colour; hover shows the target strip and no page preview of the word; strip entries preview without the modifier (hover source "Manabi link targets"), the preview stays while the pointer is on it and the strip hides after leaving; entry click, word click (primary), Mod-click and middle click (new tab, cursor stays off the line), right-click menu with focus return; the command (inside, at the edges, source mode, notice, unavailable in Reading view and with links off); own-note fallback; numbered targets `[1\|2\|3]` with native preview, toggled without a rebuild; target order re-ranks without a reload; strip hides on Escape, scroll, linker change and edit; strip placement for a wrapped word (Reading view, its paragraph narrowed so さん breaks) and in a scrolled note (both views): attached to the word's first or last line box, inside the window, above the word in the scrolled note; no strip while a CDP IME composition is active in Live Preview, the strip again after it ends; Tab and Enter in Reading view. Prints `[live] TARGETS …` diagnostics (hover colour, z-index, hide delay, strip and word rects, menu position, focus after a menu item, Tab order, Shift+F10 / Menu key, whether CodeMirror saw the composition). What stays manual: [Manual checks for ambiguous links](#manual-checks-for-ambiguous-links). |
| `test/live/linker.wordTypes.test.ts` | Word type colours (spec 006), with the sample note side by side in Live Preview and Reading view: verb, noun, adjective and adverb links (and the conjugated form 食べます) carry `data-mnb-word-type` and their accessible name; "other", kanji-only, disagreeing targets and German/romaji text stay in the link colour; changing a word type in the Edit vocab form recolours the open note without reload; `manabi-plain` in `cssclasses` (a twin note, then added and removed) shows the link colour; hovering a coloured link shows the page preview and no Obsidian tooltip (fails as an ADR-6 deviation otherwise); the toggle command in open views and in `data.json`; the colour pickers open on the theme colour, not black; dragging a picker saves once, reset writes null. Prints `[live] WORD-TYPES …` diagnostics (computed colours, hover colour, recolour time, saves). |
| `test/live/wordTypes.contrast.test.ts` | Contrast of the default word type colours (spec 006): the computed colour of every coloured link against the background behind it (the callout's translucent tint resolved over the note, `test/live/contrast.ts`), in the sample note and inside a `[!note]` callout, Live Preview and Reading view, Obsidian's default light and dark theme: WCAG ratio ≥ 4.5:1. Then a theme without `--color-blue/orange/purple/cyan` (emulated by a style that sets them to `initial`): every type shows the link colour mixed 50 % with the text colour. Prints `[live] WORD-TYPES-CONTRAST …` lines with every measured ratio. |
| `test/live/views.test.ts` | A `manabi-verbs` view refreshes after another note is created or edited (AC-13.1). |
| `test/live/rename.test.ts` | Settings → Folders → Vocab → Change folder with "Rename existing folder too": folder moved, links rewritten (AC-20.1). |
| `test/live/settingsSearch.test.ts` | Obsidian's settings search finds Manabi settings (AC-17.5). |
| `test/live/syntaxNodes.dev.test.ts` | Opt-in, dev build: the syntax-node dump on the linker sample note (see below). |
| `test/live/screenshots.test.ts` | Opt-in: every mockup screen and state captured for review (see below). |
| `test/live/perf.smoke.test.ts` | Long frames on a 5k-note vault. This is an indicator, not a gate, and it takes minutes. It is skipped unless `MANABI_LIVE_PERF=1` is set (see below). |
| `test/live/cdp.socket.test.ts` | The CDP client over a real WebSocket, against a fake endpoint. |

Each file builds its own temp vault and Obsidian instance. The page-side helpers (`test/live/page.ts`), fixtures (`fixtures.ts`), disk read-back (`disk.ts`) and the mockup registry (`mockups.ts`, `screenScenarios.ts`) are unit-tested in `test/live-unit/` and run with `npm test`.

### Link events (native hover and click)

`linker.test.ts` hovers (with Cmd/Ctrl) and clicks an automatic link in Live Preview and in Reading view and logs one line per action:

```
[live] LINK-EVENTS {"view":"live-preview","action":"hover","events":{"hover":{"preview":1},"opens":[]},"outcome":"preview shown"}
```

`hover` counts the workspace `hover-link` triggers by source, `opens` lists the `openLinkText` calls. Obsidian's own delegation handles the `a.internal-link` widgets (verified on 1.15.0, 2026-11-12), so linker-cm6 `fallbackEvents` is off by default: the tests require exactly one `hover-link` per hover, none from source `manabi`, and one open per click.

### Manual checks for ambiguous links

`linker.targets.test.ts` cannot drive or judge these; check them by hand (`npm run live:open`, the diary note of the shared word, or a vault with a word owned by several notes) and record them in [test/manual/results.md](../test/manual/results.md):

- **IME with a real input method**: no strip while composing over a hovered word. The live test uses CDP's `Input.imeSetComposition`; when CodeMirror does not see that composition it logs `[live] TARGETS {"what":"ime","composed":false,…}` and asserts nothing.
- **Popout window**: strip, entry preview, clicks and menu in a note moved to a popout. The driver sends CDP mouse input to the main window only.
- **Strip placement in a popout**: above the word, below it at the top of the view, inside the popout's edges (same cause).
- **Shift+F10 and the Menu key**: the test only reports what happens; it sends both keys as `rawKeyDown`, the only key event Chromium opens a keyboard context menu on. Chromium never does so for Shift+F10 on macOS, so on a Mac the `keyboard menu` line for Shift+F10 always shows `items: null`: check Shift+F10 by hand on Windows or Linux. When a line shows a menu away from the word, check by hand where Electron puts the menu (it reports clientX/Y for keyboard context menus differently per platform).
- **Focus after choosing a menu item**: the `focus after menu item` line shows where the focus ended up; whether it jumps back to the old editor while the new tab opens is a timing race, so confirm by eye that typing goes to the opened note.
- **Hover colour**: the `hover colour` line reports the computed colours; whether the hover state looks right in the theme is a visual judgement.
- **Long-press on touch devices** (plan T5.2): long-press shows the strip without opening the link or Obsidian's menu, a tap opens the primary, a tap on an entry opens it, tap outside or scroll closes the strip, target order can be reordered by touch. Phones and tablets only; the emulated phone has no touch input.

### Syntax-node dump (dev build, opt-in)

The dev command "Dump syntax nodes of the active editor" exists only in a dev build. `npm run build:dev` writes one to `build-dev/` (no watch, the test vault is left alone); `MANABI_LIVE_DEV=1` runs the dump test and points the harness at `build-dev/` unless `MANABI_PLUGIN_DIR` is set:

```bash
npm run build:dev
OBSIDIAN_EXPECT_VERSION=1.15.0 MANABI_LIVE_DEV=1 \
  npx vitest run --config vitest.live.config.ts test/live/syntaxNodes.dev.test.ts
```

It prints `[live] SYNTAX-NODES …` tables (Live Preview and source mode) and writes `test/live/output/syntax-nodes-<version>.json` (gitignored). The verified names go into `docs/ai/memory/tools.md` and `EXCLUDED_NODE_PATTERNS`.

### Inspect by hand

```bash
npm run build
npm run live:open                 # the screenshot vault
npm run live:open -- --empty      # an empty vault: Manabi's first-run dialog
npm run live:open -- --keep       # keep the temp vault afterwards (its path is printed)
npm run demo:open                 # a copy of the demo vault manabi-demo/ (same as live:open -- --demo)
```

`demo:open` copies `manabi-demo/` (its own config, theme, snippets, plugins and start layout `workspace.json`, without
`workspace-mobile.json` and `.trash/`; a symbolic link stops the copy) into a temp vault and installs the plugin from `build/` over its
Manabi folder, so you need not copy Manabi's files into `manabi-demo/` by hand, and nothing Obsidian or a
plugin writes reaches the committed vault. Its third-party plugins load because the harness turns community
plugins on. `--keep` works as for the other vaults; `--empty` and `--demo` exclude each other.

Opens a throw-away Obsidian launched exactly like the live tests: a temp profile (your own Obsidian profile and vaults are never touched), a trusted temp vault with the plugin from `build/` (or `MANABI_PLUGIN_DIR`), the version check when `OBSIDIAN_EXPECT_VERSION` is set, and the window sized and placed per `MANABI_LIVE_WINDOW`. It prints the vault path and the Obsidian log path and stays open until you quit Obsidian or press Ctrl-C; then the temp profile and (without `--keep`) the vault are removed. It does not build: run `npm run build` first. It runs through `vite-node`, which comes with vitest.

### Mockup screenshots (opt-in)

```bash
npm run build
OBSIDIAN_EXPECT_VERSION=1.15.0 MANABI_LIVE_SCREENSHOTS=1 \
  npx vitest run --config vitest.live.config.ts test/live/screenshots.test.ts
```

Every state of the mockup registry (`SCREENS` in `docs/XDD/specs/001-manabi-core/mockups/index.html`) is set up in real Obsidian and captured on desktop (1920 × 1200, the window size below; settings in their own window get the same viewport) and the emulated phone layout (390 × 844, pixel ratio 2), light and dark, as `test/live/screenshots/<screen>-<state>-<desktop|mobile>-<light|dark>.png`, with `manifest.json` (captures, setup errors, unreachable states). The folder is gitignored: the PNGs are for the side-by-side review with the mockups only (ADR-15). Scenarios that need another plugin or a failure set it up at run time and undo it afterwards: Translate and Virtual Linker as stand-ins in `app.plugins` (nothing installed), older templates through the data.json template manifest, the Templates page's status mix (`settings:templates`: the bundled defaults written at the configured paths, Kanji recorded as an older version, Grammar edited, Chapter removed; the scenario fails unless the page shows exactly that mix, `test/live/templateMix.ts`), a failing write by patching `app.vault.create` for that scenario, the empty-vault home by another tag root. The word type states (spec 006) add the word type notes of the live tests (`wordTypeFixture`) and a diary with さん, かえる and かみ for their scenario only and remove them afterwards, so the other states keep their vault. A failed scenario still saves what was on screen and fails its test.

Each capture is taken from the window that shows the state (`test/live/capture.ts`). On desktop, Obsidian 1.15 opens the settings in a window of their own: the run marks that window's `<html>` (`data-mnb-capture`), finds the CDP page target that carries the mark, gives it the same viewport and screenshots it there. When the settings are in another window but no target carries the mark, the capture fails with the target list instead of saving the main window. On the phone layout the settings are in the main window. Before each shot the theme is switched in every window (`app.changeTheme` plus the body classes) and the run waits up to 3 s until the captured window shows it: the right body class and a background whose luminance matches, on two probes in a row, re-applied once when it flips back (a late `changeTheme` of the previous switch). A theme that does not settle fails the capture instead of writing a light image named dark. The DOM check alone is not enough (a late flip or a stale compositor frame still gave light "-dark" images), so each image is checked too (`test/live/png.ts`, a small PNG decoder): its mean brightness must be under 110 for dark and over 140 for light (0–255; the wrong frames measured 240–255). A wrong image is retaken after two animation frames and a fresh theme check, up to 3 attempts; then the capture fails with the measured value. Every shot waits two animation frames first. Each image's brightness is in `manifest.json` (`shots`): check how close real captures come to the thresholds.

Before the shots the viewport grows to show the state in full (`test/live/viewport.ts`). The run measures, for each visible scroller of the captured window (note views, form and panel content, dialogs, the settings list), where its real content ends: the bottom of its last laid-out text, media, form control, progress bar or details element, or box with a background or border (CodeMirror's structure and gutters excepted), not `scrollHeight`, because Obsidian's scroll-past-end padding grows with the viewport and would leave a blank band. Content that is hidden, transparent or beside the scroller's box does not count (on desktop the main settings list stays laid out next to a sub-page such as Templates while it slides in), and the run measures only after running animations have ended (at most 2 s); each capture starts at the base size. For the editor and Reading view the sizer's height without its bottom padding counts too, so lines CodeMirror has not rendered yet are included. It sets the viewport height to the current height plus the largest overflow (plus a 16 px margin, only for content that runs past its box), waits a frame, measures once more and stops when the content fits. The width stays (1920 desktop, 390 phone). The height is capped by Chromium's capture limit, 16000 device pixels: 16000 CSS px on desktop, 8000 on the phone (pixel ratio 2). Content that is still longer is captured in tiles by scrolling the scroller with the most content left: `<name>.png`, `<name>-p2.png`, …, the last tile ending at the content's end; the log says `[live] <state>/<device>: viewport … px (capped), tiled into N parts`, and names any other scroller that is still cut off (`also overflows (not tiled): …`). The scroller is scrolled back to the top afterwards. Content inside an inner scrolling pane (the Template updates dialog's diff) counts only down to that pane, and a box that does not clip (overflow visible) cuts nothing off. Overflowing content that nothing can scroll fails the capture, naming the element, instead of being cut off. The first settings scenario of a run logs `[live] SETTINGS-LAYOUT {…}`: for Manabi's tab and for Obsidian's first core tab (General), the content column (`.vertical-tab-content`), its first child and first `.setting-item`, with their position, width, computed max-width / margin-left / padding-left and the stylesheet rules that set width, margins or padding (selector, values, stylesheet and @media), to tell Obsidian's own layout from Manabi's styles. A scenario can keep the base viewport (`CAPTURE_FIT` in `test/live/screenScenarios.ts`): `notices:toolarge`, whose note is long on purpose. The viewport is reset to the base size (1200 / 844 high) after the capture. `manifest.json` records each state's viewport height (and whether the cap cut it), its tile count, every file, and each image's brightness and passing attempt. `closeSettings()` closes the settings' own window too: by `window.close()`, else over CDP (`Page.close`); a window that stays fails by name.

The index-loading states (`vocab:index`, `chapter:loading`, `panel:loading`) are skipped tests with their reason (`UNREACHABLE` in `test/live/screenScenarios.ts`): the index is ready within milliseconds, and holding it would need app-wide patches. Review them against the mockup only, or capture them by hand on a large vault. A key `screen:state@device` skips a state on that device only: `linker:hover@mobile` and `linker:strip-preview@mobile` (phones have no hover; the desktop captures cover them). The spec 005 states use the diary note of the shared word さん (`sharedTermFixture({ grammar: false })`: the vocab note さん and the kanji 山). The strip and menu states are captured at the base viewport (`CAPTURE_FIT`), from a real hover or right-click in Reading view; on the emulated phone the strip comes from a mouse hover too, the long-press is a device check. `linker:strip-below` stays unreachable: the strip flips below the word only when the window (not the view) has no room above it, which the tab and view headers prevent. The Linking page states (`settings:linking-page*`, `settings:vlinker*`) open the Linking page by its row on the main page. `manifest.json` lists each unreachable state with the devices it is skipped on.

The perf smoke never runs as part of a plain `npm run test:live`. Perf runs need the user's explicit go and a quiet machine. To run it on purpose:

```bash
npm run build && MANABI_LIVE_PERF=1 npm run test:live
```

To run only the self-test:

```bash
npm run build && npx vitest run --config vitest.live.config.ts test/live/harness.selftest.test.ts
```

### Docs screenshots

```bash
npm run build
OBSIDIAN_EXPECT_VERSION=1.15.0 npm run docs:screenshots
npm run docs:screenshots -- --only form-new-vocab,note-book   # some shots only
```

Takes the pictures of the user docs in real Obsidian and writes each as `docs/images/<name>.png` (committed). It needs a plugin build in `build/` (it does not build) and Obsidian on the Mac (`OBSIDIAN_BIN`, version checked with `OBSIDIAN_EXPECT_VERSION`), like the live tests; it runs through `vite-node` (spec 004, `scripts/docs-screenshots.ts` → `test/live/docShots.ts`).

The shots are the registry `DOC_SHOTS` in `test/live/docScenes.ts`: a name (the file name and the `--only` key), a region and a scene. The run copies `manabi-demo/` to `<tmp>/<random>/Manabi demo` (the name Obsidian shows; the demo's file times kept, so time labels come from the demo, not from the copy) with the plugin from `build/`, launches Obsidian once, waits for the index, the Homepage note (`Manabi.md`) and Notebook Navigator, and closes start-up popups. Then, per shot: dialogs, forms and settings closed, the window back to the start layout (one tab with the home note, the sidebars as `workspace.json` has them), the mouse moved away, the scene, then a capture of the window that shows the state (the settings in their own window) at 1200 × 800, pixel ratio 1, light theme, with a style that hides the caret, tooltips, hover popovers and notices, and in clipped shots also Obsidian's floating status bar (it lies over the bottom of a note view; the README shots keep it). A clipped shot whose region is taller than 800 px sets its own window height (`height` in the registry: the Display, Folders and Templates settings); the window is back at 1200 × 800 after the shot, and the README shots always use 1200 × 800. The region is measured in that window after this clean step: `"window"` (the README shots), a CSS selector (its first visible match), a settings section by its heading (down to the next heading of its level that starts its group; a following group that starts with other rows counts whole, and `through` runs on to the end of a later heading's section, as for Display and its line order list) or lines of the active editor (`editorLines`: from the line with a given text, with some lines above, to the note's last non-empty line, padded; the Flashcard section of `flashcard-line`). A region that is missing, has no size or runs past the window fails the shot. The image must be light (mean brightness over 140, up to 3 attempts). It is written next to its target and renamed over it. Scenes never press Create; whatever a scene changes (an older template for `template-updates`) it undoes afterwards.

Each shot prints `<name>: taken` or `<name>: failed — <reason>`; at the end `taken n · failed m: <names>` and the exit code is 1 when a shot failed. `--only` takes a comma list (also `--only=a,b`); an unknown name fails before launch, listing the valid names; the other shots count as skipped. Output in `test/live/output/docs-shots/` (gitignored):

- `report.json`: the Obsidian version, the window size and every shot with `status` (`taken`, `failed`, `skipped`), `reason`, `bytes`, `width`, `height`, `brightness` and `cleanupErrors` (undo steps that failed; the next shot's clean step fails if they left a dialog open).
- `failed/<name>.png`: the whole window when the shot failed, and `failed/<name>.json`: the reason, the region and the window state (dialogs, leaves, active note, notices). The old `docs/images/<name>.png` stays as it was. A shot that is taken later removes its `failed/` files.

When it finishes or is stopped (Ctrl-C), Obsidian is quit and the temp vault with its random parent folder is removed, as for the live tests.

## Environment variables

| Variable | Default | Effect |
|----------|---------|--------|
| `OBSIDIAN_BIN` | `/Applications/Obsidian.app/Contents/MacOS/Obsidian` | The Obsidian executable to launch. |
| `OBSIDIAN_ASAR` | unset | Path to an unpacked `obsidian-<x.y.z>.asar` (see `scripts/fetch-obsidian-asar.mjs`). It is copied into the temp profile so the installer runs that app version. |
| `OBSIDIAN_EXPECT_VERSION` | unset | The launch fails unless Obsidian reports this version, for example `1.15.0`. |
| `OBSIDIAN_VERSION_LABEL` | the expected version, else `asar <file>`, else `default` | A label shown in test names and logs. |
| `MANABI_PLUGIN_DIR` | `build/` (`build-dev/` with `MANABI_LIVE_DEV=1`) | The folder the plugin files are copied from. |
| `MANABI_LIVE` | unset | Set to `0` to skip live tests even when Obsidian is installed. |
| `MANABI_LIVE_PERF` | unset | Set to `1` to also run the 5k-note perf smoke. Any other value skips it. |
| `MANABI_LIVE_DEV` | unset | Set to `1` to run the dev-build checks (syntax-node dump). The plugin folder then defaults to `build-dev/` (`npm run build:dev`). |
| `MANABI_LIVE_SCREENSHOTS` | unset | Set to `1` to run the mockup screenshot capture. |
| `MANABI_LIVE_WINDOW` | `1920x1200` | Size of Obsidian's window (CSS px) and of the desktop captures, as `WIDTHxHEIGHT` (640x480 to 16000x16000). Right after launch the harness sizes the window and puts it at the top left of the screen's work area, never larger than the work area: Electron's `BrowserWindow.setBounds` (works on 1.15), else CDP `Browser.setWindowBounds` (not in Electron 43), else `window.moveTo` + `resizeTo`. The log says which worked and where (`[live] window 1920x1200 via … (inner 1920x1170) at 0,25 (outer …)`) or warns when none did; the menu bar costing up to 40 px of height is accepted, and the captures still use the full size. |

## Choosing the Obsidian version

`minAppVersion` is **1.15.0**, and that is the version the live tests run on: the minimum supported version is the tested version (decision 2026-11-12).

A fresh profile runs the app version **bundled with the installer** you launch, not the version your everyday Obsidian has downloaded. For example, a 1.10.6 installer runs 1.10.6 even if your daily Obsidian shows 1.15. The harness checks the running version against the plugin's `minAppVersion` (from `build/manifest.json`). It fails fast below that version, because live results there would be meaningless.

**Default run: an installer that bundles 1.15.0 or newer.** Download the current dmg from the [obsidian-releases GitHub releases](https://github.com/obsidianmd/obsidian-releases/releases) if your installed app is older:

```bash
npm run build
OBSIDIAN_EXPECT_VERSION=1.15.0 \
  npx vitest run --config vitest.live.config.ts test/live/harness.selftest.test.ts
```

**Older installer: run the latest app over it with `OBSIDIAN_ASAR`.** Fetch the app asar and pass its path:

```bash
npm run build
OBSIDIAN_ASAR=$(node scripts/fetch-obsidian-asar.mjs latest) OBSIDIAN_VERSION_LABEL=latest \
  npx vitest run --config vitest.live.config.ts test/live/harness.selftest.test.ts
```

`node scripts/fetch-obsidian-asar.mjs <x.y.z|latest>` downloads `obsidian-<x.y.z>.asar.gz` from the GitHub releases and unpacks it into `.obsidian-cache/`, which is gitignored. It prints only the path on stdout and reuses a cached file without downloading again. `latest` is read from that repo's `desktop-releases.json`.

Trust rests on TLS and the obsidianmd/obsidian-releases repo. Obsidian publishes no hash for older app versions, so the script checks none. It checks every redirect hop before following it: https only, and only to the GitHub hosts `github.com`, `release-assets.githubusercontent.com`, `objects.githubusercontent.com` and `raw.githubusercontent.com`. It gives up after a timeout (30 s for the JSON, 10 min for the asar) or past a size cap (1 MB of JSON, 500 MB compressed, 1 GB unpacked). A partial file is always removed.

The harness copies the asar into the temporary profile under its own name, `obsidian-<x.y.z>.asar`. That is the name Obsidian's loader looks for in its user data folder, and it is the same approach wdio-obsidian-service uses. App updates stay off (`updateDisabled`), so the version cannot change during a run. Your real profile is never read or written.

**An asar only upgrades.** The loader uses an asar only when it is newer than the installer's bundled app; an installer that bundles a newer app ignores an older asar. The launch then fails with "OBSIDIAN_ASAR is obsidian-x.y.z.asar but Obsidian runs …". For example, a 1.15.0 installer ignored the 1.13.4 asar on the host run of 2026-11-12. To test an older version, install that version's installer dmg from its GitHub release under another name (for example `/Applications/Obsidian-1.15.0.app`) and point `OBSIDIAN_BIN` at `…/Contents/MacOS/Obsidian`. The installer must also be new enough for the app: `desktop-releases.json` lists the minimum installer for the latest release (currently 1.1.9).

The version Obsidian reports is logged as `[live] Obsidian <version> (<label>) on <vault>` and is available as `session.appVersion`.

History: `minAppVersion` was 1.13.1, then 1.13.4 (1.13.1 was an insider build with no public asar), then 1.15.0, so that the minimum is the version the live tests run on.

## How the harness isolates your Obsidian

Each launch works only on temporary files. Your real Obsidian profile and vaults are never touched:

- **Vault:** `buildVault(files)` writes the fixture files into a new folder under the OS temp dir (`manabi-live-vault-*`). It also writes `.obsidian/community-plugins.json` with `manabi` enabled, an `.obsidian/app.json` with `nativeMenus: false` (on macOS Obsidian 1.15 draws a desktop `Menu` natively by default, which CDP can neither see nor click), and copies the plugin build to `.obsidian/plugins/manabi/`. Fixture files may override the generated config files.
- **Profile:** Obsidian is started with `--user-data-dir=<temp>/manabi-live-profile-*`. That folder gets its own `obsidian.json`, which lists only the temp vault, marked as open, and turns app updates off (`updateDisabled`). Obsidian opens that vault on start and never reads `~/Library/Application Support/obsidian`. The temp profile has its own single-instance lock, so a live run works while your normal Obsidian is open.
- **Restricted mode:** a fresh profile starts with community plugins off and can show the trust prompt. The harness sets Obsidian's per-vault flag (`localStorage["enable-plugin-<app.appId>"]`) in the temp profile and reloads the window, so the vault starts like a trusted one. If that flag does not work in some version, the harness falls back to `app.plugins.setEnable(true)` and `enablePlugin("manabi")`. Manabi's own first-run setup dialog still appears, as it would for a user.
- **CDP:** Obsidian listens on `--remote-debugging-port=<free port>` on localhost only, for as long as the run lasts.
- **Cleanup:** `close()` quits Obsidian with SIGTERM, sends SIGKILL after 10 s, then deletes the temp profile and the temp vault. It deletes only vaults that `buildVault` created; a path you passed in yourself is never deleted. A failed launch runs the same cleanup before it reports the error. If the test process exits or gets Ctrl-C (SIGINT or SIGTERM) before `close()`, the harness kills the Obsidian it started and removes that launch's temp profile and owned vault, then re-raises the signal (`test/live/emergency.ts`).

## Harness API (`test/live/harness.ts`)

- `liveAvailable`: `false` when the binary is missing or `MANABI_LIVE=0`. Live suites use `describe.skipIf(!liveAvailable)`.
- `livePerf`: `true` only with `MANABI_LIVE_PERF=1`. Perf suites skip unless both `liveAvailable` and `livePerf` are true.
- `liveConfig`: the resolved settings (`bin`, `expectVersion`, `label`, `pluginDir`).
- `buildVault(files: Record<string, string>): Promise<string>`: vault-relative paths mapped to content. Returns the real path of the temp vault.
- `launchObsidian(vaultPath): Promise<LiveSession>`: resolves once the workspace layout is ready, community plugins are on and Manabi is loaded.
- `LiveSession`: `cdp`, `vaultPath`, `profileDir`, `appVersion`, `close()`.
- `cdp` (a `CdpClient`):
  - `evaluate<T>(expr, { timeoutMs })` runs `Runtime.evaluate` with `awaitPromise` and `returnByValue`. It rejects with the page's exception text.
  - `send(method, params)` sends any other CDP call.
  - `screenshot()` returns PNG bytes via `Page.captureScreenshot`.
  - `imeSetComposition(text)`, `insertText(text)` and `pressKey({ key, code, keyCode, text, modifiers })` drive the `Input` domain.
  - For the mobile layout, use `cdp.evaluate("app.emulateMobile(true)")`.

## Troubleshooting

- **"Plugin build not found … Run `npm run build` first":** `build/` is missing or incomplete. Run `npm run build`, or point `MANABI_PLUGIN_DIR` at a folder with `main.js` and `manifest.json`.
- **"Obsidian not available at …":** the binary path is wrong. Set `OBSIDIAN_BIN` to the executable inside the app bundle (`…/Obsidian.app/Contents/MacOS/Obsidian`), not to the `.app` folder.
- **"Obsidian exited during start":** the error includes the last lines of Obsidian's output. Start the bundle once by hand to clear the macOS first-open prompt.
- **"Timed out … waiting for the vault window's CDP target", with "vault chooser" in the message:** Obsidian ignored the temp profile's vault registry and showed its vault chooser. The `obsidian.json` format may have changed in that version. Check `writeProfile` in `test/live/vault.ts`.
- **"Expected Obsidian x.y.z … but it runs a.b.c":** `OBSIDIAN_ASAR` or `OBSIDIAN_BIN` points at a different version than you intended.
- **"Obsidian a.b.c is below the plugin's minAppVersion …":** the installer's bundled app is too old. Pass a newer app with `OBSIDIAN_ASAR=$(node scripts/fetch-obsidian-asar.mjs latest)`.
- **"No public asar for Obsidian x.y.z":** that version has no GitHub release (an insider build, or a typo). Pick a version from the releases page.
- **"Timed out … waiting for plugin "manabi" to load":** the plugin failed to load. Its `minAppVersion` may be above the app version, or `onload` may have thrown. Run with a longer pause, or reproduce by opening `test/Manabi-Test` by hand and checking the developer console.
- **WebSocket connection refused with HTTP 403:** Chromium rejects DevTools connections that send an `Origin` header. Node's WebSocket sends none. If a Node version starts sending one, add `--remote-allow-origins=http://127.0.0.1` to the spawn arguments in `test/live/harness.ts`.
- **Obsidian or temp folders left behind after a crash:** quit any stray Obsidian started with `--user-data-dir=…manabi-live-profile-…`. Then delete `$TMPDIR/manabi-live-*`.
