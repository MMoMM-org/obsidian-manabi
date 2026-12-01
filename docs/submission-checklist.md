# Submission checklist

Obsidian community-plugin rules that can be checked locally, with their status
before submission. Last run: 2026-12-01 (release 0.7.4); first run 2026-11-12 (T7.6).

The **community developer scorecard** (PRD Success Metrics: ≥ 90 with no
failures) cannot be measured locally. Only the submission portal or bot
produces it, so it is checked at submission time (T7.7, by the user). This list
covers what the scorecard checks that can be verified in the repository.

## Manifest (`manifest.json`)

| Rule | Status |
|------|--------|
| `id` does not contain "obsidian" (`manabi`) | Pass |
| `id` is still free in the community list | Free on 2026-12-01 (11 051 plugins); re-check at publish |
| `author` contains no email address (`authorUrl` holds the link) | Pass |
| `description` ≤ 250 characters (127) | Pass |
| `description` ends with `.`, `!`, `?` or `)` | Pass |
| `description` does not contain "Obsidian", emoji or special characters, and does not start with "This is a plugin" | Pass |
| `fundingUrl` is set only if donations are accepted (ko-fi, GitHub Sponsors) | Done (2026-11-17), same links as the other MMoMM plugins |
| `minAppVersion` = 1.15.0, the live-tested version (decision 2026-11-12) | Pass; the newest API in use, `SettingTab.icon` (#25), needs 1.11 |
| `versions.json` maps each release to its `minAppVersion` | Pass: 0.1.0 … 0.7.4 → 1.15.0, filled by `version-bump.mjs` during each release |
| `isDesktopOnly: false`, no Node or Electron modules in the bundle | Pass (`obsidianmd/no-nodejs-modules`, `test/guards.test.ts`) |

## Code

| Rule | Status |
|------|--------|
| No network APIs (`fetch`, `requestUrl`, `XMLHttpRequest`, `WebSocket`, …) in source or bundle | Pass: lint rules and the source and bundle scan in `test/guards.test.ts`; see [PRIVACY.md](../PRIVACY.md) |
| Bundle scan: no unknown URLs, unsafe HTML sinks or Node built-ins | Pass (`test/guards.test.ts`, `BUNDLE_URL_ALLOWLIST`) |
| No `innerHTML`, `outerHTML` or `insertAdjacentHTML` | Pass |
| ESLint with the `obsidianmd` recommended rules, `--max-warnings 0`, no disabled rules | Pass (`npm run lint`) |
| Sentence case in UI text (`obsidianmd/ui/sentence-case`) | Pass (lint) |
| No `console.log` (only `console.debug`) | Pass |
| Command ids and names carry no plugin id or name (`obsidianmd/commands/*`) | Pass (lint) |
| No default hotkeys, inline styles, `workspace.activeLeaf` or global `app` | Pass |
| No sample-plugin residue (`MyPlugin`, `SampleSettingTab`, …) in `src/` | Pass |
| No leftover blueprint files | Done: `scripts/api-inspect.template.mjs` removed (2026-11-17) |

## Styles

| Rule | Status |
|------|--------|
| CSS browser compatibility (`stylelint-no-unsupported-browser-features`, part of `npm run lint`) | Pass against `browserslist` `chrome 150` |
| `browserslist` matches the Chromium of the minimum Obsidian version | Pass: Obsidian 1.15.0 runs Electron 43.8.4 with Chromium 150.0.7871.250 (live run 2026-11-12, launch line of `npm run test:live`); `browserslist` is `chrome 150`, `npm run lint` passes |

## Repository and release

| Rule | Status |
|------|--------|
| README describes features, usage and privacy | Pass ([README.md](../README.md)) |
| LICENSE present (MIT) | Pass |
| PRIVACY.md and SECURITY.md present | Pass |
| Release assets `main.js`, `manifest.json`, `styles.css` attached to the GitHub release | Pass: release 0.7.4 carries them, plus `manabi-demo.zip` |
| Build provenance attestation for the release assets | Configured; skipped while the repo is private (attestations need a public repo). After going public, check that the next release runs the step and `gh attestation verify main.js --owner MMoMM-org` passes |
| Release gates: build, tests with coverage, guard scan, traceability, lint, mutation | See [development.md](development.md#release-gates) |

## Open review items

1. `fundingUrl`: done (2026-11-17): ko-fi and GitHub Sponsors, as in the other MMoMM plugins.
2. Plugin id `manabi` is free in the community plugin list (checked 2026-11-17 with 10 521 plugins, 2026-12-01 with 11 051); re-check at submission.
3. Community developer scorecard ≥ 90 with no failures: checked at submission (T7.7, user).
4. After making the repository public: the first release must attest its assets (see Repository and release), the README images (raw.githubusercontent URLs) and the guide link on the home note must load (UD-1.2), and the merge guard ruleset from #20 must be applied.
