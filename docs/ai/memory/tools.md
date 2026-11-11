# Tools Memory

- vitest projects (vitest.config.ts): `pure` = node env (test/core, test/kinds); `dom` = jsdom (all other test/**); `perf` only with `--mode perf` (`npm run test:perf`). test/live excluded everywhere.
- Perf runs are indicators: a missed budget only warns (`expectBudget`, test/perf/budget.ts). Only `npm run test:perf:strict` (`PERF_STRICT=1`) fails on a miss.
- vitest ignores tsconfig `baseUrl`: src imports must be relative.
- `.md` imports in tests resolve via the md-as-text plugin (mirrors esbuild `.md` text loader).
- Stryker (`npm run test:mutation`): `vitest.related: false` so an empty mutate set dry-runs and exits 0; `ignorePatterns` keeps claude-docker-home out of the sandbox (rotating files crash the copy); docs are ignored as `/docs/**` with `!/docs/XDD/specs/**/requirements.md` re-included for the traceability test (`/docs/**`, not `/docs/`: the negation re-opens the parent directories, and only a file-level rule keeps their other files out).
- Mutation testing needs Node 22+ (@stryker-mutator/core 10.x engines); CI runs Node 22 only (PRs and main); mutation testing runs locally, so no `engines` field is set — run `npm run test:mutation` locally on Node 22+.
- Static guard (`test/guards.test.ts`) scans `src/` including comments for bare network identifiers: never write the word `fetch` (or `requestUrl`, `XMLHttpRequest`, `WebSocket`, `innerHTML`) in `src/` comments — say "download"/"retrieve". New URLs in the bundle must be added to `BUNDLE_URL_ALLOWLIST` (`test/helpers/staticGuards.ts`).
- obsidianmd lint rules cannot be suppressed: inline disables are forbidden by the plugin config and config overrides are blocked by a repo hook. Fix the code instead.
- Stryker 10 has no `--thresholds.*` CLI flag (`unknown option`): per-run gates live in `stryker.core.config.mjs` (core, break 85) and `stryker.modules.config.mjs` (5 modules: romaji, codes, aliases, flashcard, template engine; break 90), each spreading the base config; run via `npm run test:mutation:core` / `test:mutation:modules`.
- vitest glob coverage thresholds are aggregates over all matched files (no `perFile`): one uncovered branch in `src/core` does not fail the gate. v8 counts no branches inside a never-called function, only its lines (T2.11 check).
- DOM mock: `createFragment` fragments carry `createEl`/`createDiv`/`createSpan`/`appendText` like Obsidian's (used for Notices with buttons).

## Deferred leaves in tests (2026-11-11, T5.1)
- Real `revealLeaf` (since 1.7.2) and the fake both load deferred leaves, so an explicit `loadIfDeferred()` before reading `leaf.view` can only be guarded by call order: pass-through spies + `expect(load).toHaveBeenCalledBefore(reveal)`.

## Syntax-node dump (2026-11-11, T6.4)
- Dev-only command "Dump syntax nodes of the active editor" (`manabi:dump-syntax-nodes`, `src/services/linker-dev.ts`): exists only in the dev build (`npm run dev`, `__MANABI_DEV__` define from `esbuild.shared.mjs` `devDefine`; vitest defines it true). Open a note in `test/Manabi`, run it from the command palette, read the `console.debug` list (developer console, Verbose level): each node name once with count, sample range/text and whether `EXCLUDED_NODE_PATTERNS` excludes it.
- Verification of the node names against Obsidian 1.13.1 (and adding new ones to `EXCLUDED_NODE_PATTERNS`) is pending T7.3 (live harness T7.2).
