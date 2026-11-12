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

When no Obsidian binary is found (Linux container, CI), every live test is skipped and the run exits 0. The CDP client's socket test (`test/live/cdp.socket.test.ts`) still runs, because it uses a fake DevTools endpoint.

What the run includes:

| File | What it checks |
|------|----------------|
| `test/live/harness.selftest.test.ts` | The vault opens with Manabi loaded. A Manabi command runs via `app.commands.executeCommandById`, and the result is read from disk. Cleanup is checked. |
| `test/live/perf.smoke.test.ts` | Long frames on a 5k-note vault. This is an indicator, not a gate, and it takes minutes. It is skipped unless `MANABI_LIVE_PERF=1` is set (see below). |
| `test/live/cdp.socket.test.ts` | The CDP client over a real WebSocket, against a fake endpoint. |

The perf smoke never runs as part of a plain `npm run test:live`. Perf runs need the user's explicit go and a quiet machine. To run it on purpose:

```bash
npm run build && MANABI_LIVE_PERF=1 npm run test:live
```

To run only the self-test:

```bash
npm run build && npx vitest run --config vitest.live.config.ts test/live/harness.selftest.test.ts
```

## Environment variables

| Variable | Default | Effect |
|----------|---------|--------|
| `OBSIDIAN_BIN` | `/Applications/Obsidian.app/Contents/MacOS/Obsidian` | The Obsidian executable to launch. |
| `OBSIDIAN_EXPECT_VERSION` | unset | The launch fails unless Obsidian reports this version, for example `1.13.1`. |
| `OBSIDIAN_VERSION_LABEL` | the expected version, else `default` | A label shown in test names and logs. |
| `MANABI_PLUGIN_DIR` | `build/` | The folder the plugin files are copied from. |
| `MANABI_LIVE` | unset | Set to `0` to skip live tests even when Obsidian is installed. |
| `MANABI_LIVE_PERF` | unset | Set to `1` to also run the 5k-note perf smoke. Any other value skips it. |

## Running on 1.13.1 and the latest version

The harness starts each run with a fresh profile, so Obsidian runs the app version **bundled with the installer you launch**. Any newer version your everyday Obsidian has downloaded is not used. App updates are also switched off in the temporary profile. To test two versions, install two app bundles side by side:

1. Download the installers (`Obsidian-1.13.1.dmg` and the latest `Obsidian-<x.y.z>.dmg`) from <https://github.com/obsidianmd/obsidian-releases/releases>.
2. Drag the 1.13.1 app to `/Applications` and rename it `Obsidian-1.13.1.app`. If no installer exists for exactly 1.13.1, use the oldest public installer that is at least 1.13.1 and record the version you actually used.
3. On the first start of each bundle, macOS may ask you to confirm opening it. Open it once by hand and quit.
4. Run against each version:

```bash
npm run build

# minimum supported version (manifest minAppVersion)
OBSIDIAN_BIN=/Applications/Obsidian-1.13.1.app/Contents/MacOS/Obsidian \
OBSIDIAN_EXPECT_VERSION=1.13.1 npm run test:live

# latest
OBSIDIAN_BIN=/Applications/Obsidian.app/Contents/MacOS/Obsidian \
OBSIDIAN_VERSION_LABEL=latest npm run test:live
```

The version Obsidian reports is logged as `[live] Obsidian <version> (<label>) on <vault>` and is available as `session.appVersion`. Use `OBSIDIAN_EXPECT_VERSION` so a run cannot silently use the wrong bundle.

## How the harness isolates your Obsidian

Each launch works only on temporary files. Your real Obsidian profile and vaults are never touched:

- **Vault:** `buildVault(files)` writes the fixture files into a new folder under the OS temp dir (`manabi-live-vault-*`). It also writes `.obsidian/community-plugins.json` with `manabi` enabled, an empty `.obsidian/app.json`, and copies the plugin build to `.obsidian/plugins/manabi/`. Fixture files may override the generated config files.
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
- **"Expected Obsidian 1.13.1 … but … runs x.y.z":** `OBSIDIAN_BIN` points at a different bundle than you intended.
- **"Timed out … waiting for plugin "manabi" to load":** the plugin failed to load. Its `minAppVersion` may be above the app version, or `onload` may have thrown. Run with a longer pause, or reproduce by opening `test/Manabi` by hand and checking the developer console.
- **WebSocket connection refused with HTTP 403:** Chromium rejects DevTools connections that send an `Origin` header. Node's WebSocket sends none. If a Node version starts sending one, add `--remote-allow-origins=http://127.0.0.1` to the spawn arguments in `test/live/harness.ts`.
- **Obsidian or temp folders left behind after a crash:** quit any stray Obsidian started with `--user-data-dir=…manabi-live-profile-…`. Then delete `$TMPDIR/manabi-live-*`.
