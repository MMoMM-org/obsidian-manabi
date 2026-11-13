# Tools Memory

- vitest projects (vitest.config.ts): `pure` = node env (test/core, test/kinds); `dom` = jsdom (all other test/**); `perf` only with `--mode perf` (`npm run test:perf`). test/live excluded everywhere.
- Perf runs are indicators: a missed budget only warns (`expectBudget`, test/perf/budget.ts). Only `npm run test:perf:strict` (`PERF_STRICT=1`) fails on a miss.
- vitest ignores tsconfig `baseUrl`: src imports must be relative.
- `.md` imports in tests resolve via the md-as-text plugin (mirrors esbuild `.md` text loader).
- Stryker (`npm run test:mutation`): `vitest.related: false` so an empty mutate set dry-runs and exits 0; `ignorePatterns` keeps claude-docker-home out of the sandbox (rotating files crash the copy); docs are ignored as `/docs/**` with `!/docs/XDD/specs/**/requirements.md` re-included for the traceability test (`/docs/**`, not `/docs/`: the negation re-opens the parent directories, and only a file-level rule keeps their other files out).
- Mutation testing needs Node 22+ (@stryker-mutator/core 10.x engines); CI runs Node 22 only (PRs and main); mutation testing runs locally, so no `engines` field is set — run `npm run test:mutation` locally on Node 22+.
- Static guard (`test/guards.test.ts`) scans `src/` including comments for bare network identifiers: never write the word `fetch` (or `requestUrl`, `XMLHttpRequest`, `WebSocket`, `innerHTML`) in `src/` comments — say "download"/"retrieve". New URLs in the bundle must be added to `BUNDLE_URL_ALLOWLIST` (`test/helpers/staticGuards.ts`).
- obsidianmd lint rules cannot be suppressed: inline disables are forbidden by the plugin config and config overrides are blocked by a repo hook. Fix the code instead.
- Stryker 10 has no `--thresholds.*` CLI flag (`unknown option`): per-run gates live in `stryker.core.config.mjs` (core, break 85) and `stryker.modules.config.mjs` (5 modules: romaji, codes, aliases, flashcard, template engine; break 90), each spreading the base config; run via `npm run test:mutation:core` / `test:mutation:modules`; `stryker.kinds.config.mjs` (`npm run test:mutation:kinds`, src/kinds, break 80) since T7.6.
- vitest glob coverage thresholds are aggregates over all matched files (no `perFile`): one uncovered branch in `src/core` does not fail the gate. v8 counts no branches inside a never-called function, only its lines (T2.11 check).
- DOM mock: `createFragment` fragments carry `createEl`/`createDiv`/`createSpan`/`appendText` like Obsidian's (used for Notices with buttons).

## Deferred leaves in tests (2026-11-11, T5.1)
- Real `revealLeaf` (since 1.7.2) and the fake both load deferred leaves, so an explicit `loadIfDeferred()` before reading `leaf.view` can only be guarded by call order: pass-through spies + `expect(load).toHaveBeenCalledBefore(reveal)`.

## Syntax-node dump (2026-11-11, T6.4)
- Dev-only command "Dump syntax nodes of the active editor" (`manabi:dump-syntax-nodes`, `src/services/linker-dev.ts`): exists only in the dev build (`npm run dev`, `__MANABI_DEV__` define from `esbuild.shared.mjs` `devDefine`; vitest defines it true). Open a note in `test/Manabi-Test`, run it from the command palette, read the `console.debug` list (developer console, Verbose level): each node name once with count, sample range/text and whether `EXCLUDED_NODE_PATTERNS` excludes it.
- Verification of the node names against Obsidian 1.15.0 (minAppVersion; and adding new ones to `EXCLUDED_NODE_PATTERNS`) is pending the host run of `test/live/syntaxNodes.dev.test.ts` (T7.3: `npm run build:dev && MANABI_LIVE_DEV=1 …`, writes `test/live/output/syntax-nodes-<version>.json`).
- Traceability (T7.6): `STRICT_BY_DEFAULT` in `test/traceability/lib.ts` is the one-line flip (T7.7); `TRACEABILITY_STRICT=1`/`0` overrides. Manual ACs (`MANUAL_ACS`) count only via `test/manual/results.md`. CI runs it as a named step with `TRACEABILITY_STRICT: "0"` plus `npm run test:coverage` instead of `npm test`.
- `test/docs/configuration.test.ts` fails when a settings key (definitions or stored leaf) is missing from `docs/configuration.md` in backticks — document new settings there. Any test that reads a file under `docs/` needs a `!/docs/...` re-include in `stryker.config.mjs` `ignorePatterns`, or the Stryker dry run fails with ENOENT (T7.6).

## Live end-to-end tests (2026-11-12, T7.3)
- One temp vault + Obsidian per `test/live/*.test.ts`; `Driver` (`driver.ts`) wraps commands, forms, modals, disk and CDP mouse/keys; waits poll and print the last state seen. Page code lives in `page.ts` snippets with JSON-literal arguments, unit-tested in jsdom (`test/live-unit/page.test.ts`, `// @vitest-environment jsdom`; jsdom has no layout, so tests set `globalThis.__mnbLaidOut`).
- Opt-ins: `MANABI_LIVE_DEV=1` (dev dump; plugin dir defaults to `build-dev/` from `npm run build:dev`), `MANABI_LIVE_SCREENSHOTS=1` (mockup capture into gitignored `test/live/screenshots/`). The mockup registry is parsed from `mockups/index.html`; `test/live-unit/mockups.test.ts` fails when a state is neither a scenario nor in `UNREACHABLE`.
- `test/traceability.test.ts` scans all of `test/` recursively, so live test titles with AC ids count.
- Linker hover/click print `[live] LINK-EVENTS` (hover-link sources, openLinkText calls). ADR-4: native hover/click verified on 1.15.0, 2026-11-12 (Live Preview hover fired `preview` + `manabi` with the fallback on; the click opened once via Obsidian's onInternalLinkClick; Reading view native only), so `fallbackEvents` now defaults to false; the widget mousedown is still prevented.
- Reading view links the text of inline raw HTML (`<b>学生</b>`), Live Preview does not: Obsidian renders raw HTML as ordinary elements, indistinguishable from Markdown output; reported only (not in AC-10.3).

## Perf benchmarks (2026-11-12, T7.4)
- Budgets (SDD Quality Requirements / Performance) and where they are measured:
  - index build 20k: longest slice ≤ 16 ms, total < 1.5 s, zero `vault.read` → `test/perf/vaultIndexService.test.ts`
  - one-note update (index + trie patch) < 5 ms → `test/perf/incrementalUpdate.test.ts`, `test/perf/indexStore.test.ts`
  - 500-change burst → one event, one render per affected view (deterministic, in `npm test`) → `test/services/VaultIndexService.test.ts`, `test/ui/views/burst.test.ts`
  - side panel open < 100 ms at 20k, lists ≤ 100 rows → `test/perf/sidePanel.test.ts`
  - linker viewport ≤ 4 ms, trie < 20 MB at 100k keys, patch < 5 ms → `test/perf/linker.test.ts`
  - summaries ≤ 400 B → `test/perf/indexStore.test.ts`
  - live: no main-thread frame > 50 ms on 5k notes → `test/live/perf.smoke.test.ts` (`npm run build && MANABI_LIVE_PERF=1 npm run test:live` on the macOS host, only on the user's go; a plain `test:live` and any run without Obsidian skip it)
- Live harness (T7.2): `test/live/harness.ts` (+ `cdp.ts`, `vault.ts`, `config.ts`, `wait.ts`), docs `docs/live-testing.md`. Temp `--user-data-dir` profile whose `obsidian.json` lists only the temp vault (`open: true`, `updateDisabled`); restricted mode lifted via `localStorage["enable-plugin-" + app.appId]` + reload; the user's profile is never touched. A fresh profile runs the installer's bundled app (host run 2026-11-12: 1.10.6, below minAppVersion), so pick the version with `OBSIDIAN_ASAR=$(node scripts/fetch-obsidian-asar.mjs <x.y.z|latest>)` (copied into the profile as `obsidian-<x.y.z>.asar`, cache `.obsidian-cache/`); the launch fails below manifest minAppVersion. minAppVersion = tested version = 1.15.0 (2026-11-12; history 1.13.1 → 1.13.4 → 1.15.0, 1.13.1 was insider-only). An asar only upgrades: a 1.15.0 installer ignored the 1.13.4 asar (guard reported it), so an older version needs its own installer dmg via `OBSIDIAN_BIN`. Host run 2026-11-12, Obsidian 1.15.0: self-test 5/5 green. Harness logic is unit-tested in `test/live-unit/` (pure project); the unit projects' network guard replaces global `WebSocket`, so the real-socket test is `test/live/cdp.socket.test.ts` (fake DevTools endpoint, runs in `test:live`).
- `makeVault` tags vocab `manabi/vocab/<type>` (`vocabTag`), so all generated notes classify; the 20k benches assert all 20k are indexed.
- Runs only on the user's go on a quiet machine (`~/Kouzou/standards/performance-testing.md`). A miss is a warning; a miss repeated on a quiet machine is raised with the user, never made a gate.

### Results (live smoke run 2026-11-12; `test:perf` pending)
| Date | Machine / conditions | Mode | Budget | Measured | Limit | OK/MISS |
|------|----------------------|------|--------|----------|-------|---------|
| — | — | `test:perf` | index build longest slice (median) | — | 16 ms | — |
| — | — | `test:perf` | index build total (median) | — | 1500 ms | — |
| — | — | `test:perf` | incremental update median / p99 | — | 5 ms | — |
| — | — | `test:perf` | store update median / p99 | — | 5 ms | — |
| — | — | `test:perf` | note summary size | — | 400 B | — |
| — | — | `test:perf` | side panel open (chapter / vocab) | — | 100 ms | — |
| — | — | `test:perf` | linker viewport scan / live preview viewport | — | 4 ms | — |
| — | — | `test:perf` | linker trie heap | — | 20 MB | — |
| — | — | `test:perf` | linker patch | — | 5 ms | — |
| 2026-11-12 | macOS host, Obsidian 1.15.0 (Electron 43.8.4), 1920×1170 window, `long-animation-frame` observer | `test:live` (`MANABI_LIVE_PERF=1`) | live longest frame per phase (5k notes): index build, open long note, scroll, type, side panel, 500-change burst | 0 frames > 50 ms in every phase (the observer reports only frames over 50 ms, so "max 0" means none) | 50 ms | OK |
- Obsidian 1.15.0 runs Electron 43.8.4, Chromium 150.0.7871.250 (live launch line, 2026-11-12) → `browserslist` `chrome 150` (stylelint browser-feature check).
- Live 1.15.0 findings (2026-11-12): Obsidian's keymap takes Mod+Enter before any DOM listener, so form shortcuts go through the view `scope` (FormView); CDP `Input.dispatchKeyEvent` cannot deliver Cmd+Enter on macOS at all (the IME test dispatches it on the field and logs `[live] IME proof`); metadataCache `resolved` can fire before onload in an empty vault (the index starts at layout-ready when every note is cached); settings and dialogs opened from them can live outside the main `document` (page snippets search `DOCUMENTS`); the settings search shows a result list, and a setting appears only after a result is clicked.
- Live screenshots (2026-11-12): desktop 1920×1200 window placed at the work area via `@electron/remote` `setBounds` (CDP Browser domain absent in Electron 43); captures fit to the measured content end (not scrollHeight: scroll-past-end padding), tile beyond 16000 device px, and every PNG's brightness is verified. The centred ~700 px settings column is Obsidian's own (`.setting-group` max-width in app.css), identical for core tabs — not a plugin bug (checked by hand). `npm run live:open [-- --empty|--keep]` opens a throw-away Obsidian for inspection.
- Syntax nodes verified on Obsidian 1.15.0 (dev dump 2026-11-12, `test/live/output/syntax-nodes-1.15.0.json`): 41 names in Live Preview and source mode; `EXCLUDED_NODE_PATTERNS` (code, link, url, embed, frontmatter, comment, math, hashtag, html) excludes every construct of the sample note ("constructs without a matching node name: none"). Unmatched names that stay linkable are harmless: `Document`, headers (`header_header-1`, `HyperMD-header…`, `formatting-header`), and the inline-HTML tag tokens `tag` / `bracket_tag` (only "b", ">"; the text inside `<b>…</b>` renders as HTML in Live Preview and is not linked). Do not add a bare `tag` pattern: it would not match hashtags anyway (`hashtag` does) and adds nothing.
