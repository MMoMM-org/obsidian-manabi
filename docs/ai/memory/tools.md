# Tools Memory

- vitest projects (vitest.config.ts): `pure` = node env (test/core, test/kinds); `dom` = jsdom (all other test/**); `perf` only with `--mode perf` (`npm run test:perf`). test/live excluded everywhere.
- vitest ignores tsconfig `baseUrl`: src imports must be relative.
- `.md` imports in tests resolve via the md-as-text plugin (mirrors esbuild `.md` text loader).
- Stryker (`npm run test:mutation`): `vitest.related: false` so an empty mutate set dry-runs and exits 0; `ignorePatterns` keeps claude-docker-home out of the sandbox (rotating files crash the copy).
