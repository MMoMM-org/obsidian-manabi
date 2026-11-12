# Submission checklist

Obsidian community-plugin rules that can be checked locally, with their status
before submission. Last run: 2026-11-12 (T7.6).

The **community developer scorecard** (PRD Success Metrics: ≥ 90 with no
failures) cannot be measured locally. Only the submission portal or bot
produces it, so it is checked at submission time (T7.7, by the user). This list
covers what the scorecard checks that can be verified in the repository.

## Manifest (`manifest.json`)

| Rule | Status |
|------|--------|
| `id` does not contain "obsidian" (`manabi`) | Pass |
| `id` is still free in the community list | Re-check at publish |
| `author` contains no email address (`authorUrl` holds the link) | Pass |
| `description` ≤ 250 characters (127) | Pass |
| `description` ends with `.`, `!`, `?` or `)` | Pass |
| `description` does not contain "Obsidian", emoji or special characters, and does not start with "This is a plugin" | Pass |
| `fundingUrl` is set only if donations are accepted (Buy Me a Coffee, GitHub Sponsors) | **Open:** the user confirms |
| `minAppVersion` = 1.15.0, the live-tested version (decision 2026-11-12) | Pass on `feat/001-manabi-core` (a3788ad) |
| `versions.json` maps each release to its `minAppVersion` | Filled by `version-bump.mjs` during the release; `{}` before the first one |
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
| No leftover blueprint files | **Open:** delete `scripts/api-inspect.template.mjs` before submission |

## Styles

| Rule | Status |
|------|--------|
| CSS browser compatibility (`stylelint-no-unsupported-browser-features`, part of `npm run lint`) | Pass against `browserslist` `chrome 114` |
| `browserslist` matches the Chromium of the minimum Obsidian version | **Open:** read `process.versions.chrome` in the developer console of Obsidian 1.15.0 during the next live run, set `browserslist` to it and run `npm run lint` again |

## Repository and release

| Rule | Status |
|------|--------|
| README describes features, usage and privacy | Pass ([README.md](../README.md)) |
| LICENSE present (MIT) | Pass |
| PRIVACY.md and SECURITY.md present | Pass |
| Release assets `main.js`, `manifest.json`, `styles.css` attached to the GitHub release | Configured (`.releaserc.json`, `.github/workflows/release.yml`) |
| Build provenance attestation for the release assets | Configured (`actions/attest-build-provenance` in the release workflow) |
| Release gates: build, tests with coverage, guard scan, traceability, lint, mutation | See README, "Release gates" |

## Open review items

1. `fundingUrl`: the user confirms that donations are accepted, or removes the field.
2. `browserslist` `chrome 114` vs the Chromium version of Obsidian 1.15.0: read it in the next live run.
3. Delete `scripts/api-inspect.template.mjs` (blueprint leftover) before submission.
4. Community developer scorecard ≥ 90 with no failures: checked at submission (T7.7, user).
