# Tools Memory

- vitest projects (vitest.config.ts): `pure` = node env (test/core, test/kinds); `dom` = jsdom (all other test/**); `perf` only with `--mode perf` (`npm run test:perf`). test/live excluded everywhere.
- vitest ignores tsconfig `baseUrl`: src imports must be relative.
- `.md` imports in tests resolve via the md-as-text plugin (mirrors esbuild `.md` text loader).
- Stryker (`npm run test:mutation`): `vitest.related: false` so an empty mutate set dry-runs and exits 0; `ignorePatterns` keeps claude-docker-home out of the sandbox (rotating files crash the copy).
- Static guard (`test/guards.test.ts`) scans `src/` including comments for bare network identifiers: never write the word `fetch` (or `requestUrl`, `XMLHttpRequest`, `WebSocket`, `innerHTML`) in `src/` comments — say "download"/"retrieve". New URLs in the bundle must be added to `BUNDLE_URL_ALLOWLIST` (`test/helpers/staticGuards.ts`).
- obsidianmd lint rules cannot be suppressed: inline disables are forbidden by the plugin config and config overrides are blocked by a repo hook. Fix the code instead.
