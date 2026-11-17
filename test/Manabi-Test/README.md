# Test Vault

Minimal Obsidian vault for developing `manabi` against a live Obsidian app.

## Setup

1. Open this directory as a vault in Obsidian (**Open folder as vault** → select `test/Manabi-Test`). The directory name becomes the vault name in Obsidian's sidebar.
2. Trust the author when prompted — this enables community plugins.
3. Run the build from the repo root:
   ```bash
   npm run dev      # watch mode — rebuilds and redeploys on every change
   # or: npm run build   # one-shot
   ```
   esbuild **copies** the build (`main.js`, `styles.css`, a dev-stamped
   `manifest.json`) into `.obsidian/plugins/manabi/` and drops a
   `.hotreload` marker there. There is no symlink step — Electron's plugin
   loader does not follow symlinked plugin files reliably, so real files are
   copied in.
4. Enable the plugin in **Settings → Community plugins** (first time only).
5. Leave `npm run dev` running. Each rebuild redeploys into the vault and Hot
   Reload reloads the plugin live — no manual disable/enable.

## Sample notes

```bash
npm run vault:seed              # the screenshot vault's sample notes into this vault
npm run vault:seed -- --dry-run # list what would be written
npm run vault:seed -- --force   # overwrite existing notes too
```

Writes the synthetic notes of the live screenshot run (vocab, kanji, grammar,
a book with chapters, a collection, the Manabi home note) into this vault.
Existing files are kept ("kept: <path>") unless `--force`; Manabi's
`data.json` is only written when it does not exist, so your plugin settings
win. The notes are fixtures and may be committed.

## Device tests with Obsidian Sync (iPhone / iPad)

This vault is also the device-test vault (test/manual/checklist.md). It is
never your study vault.

1. On the Mac, open `test/Manabi-Test` and set up Obsidian Sync for it as a new
   remote vault. Under Settings → Sync turn on:
   - "Installed community plugins" and "Active community plugin list" (carries
     Manabi's `main.js`, `manifest.json`, `styles.css`);
   - "Main settings" and "Appearance" (the same setup on the device).
2. `npm run build` (or `npm run dev`) deploys the plugin here; Sync carries
   it to the device. The deployed manifest keeps `isDesktopOnly: false` and
   the real `minAppVersion`; only its version gets a `-dev.<stamp>` suffix.
3. After a new build, reload the plugin on the device (turn Manabi off and on
   in Settings → Community plugins, or restart Obsidian).

Hot Reload is a desktop helper: on iOS it does nothing and is harmless.
Device-specific state (`workspace-mobile.json`, Sync's local state) is
gitignored.

## What's in here

- `.obsidian/plugins/hot-reload/` — [pjeby/hot-reload](https://github.com/pjeby/hot-reload) v0.3.0, committed so the vault is usable immediately.
- `.obsidian/plugins/manabi/` — created and populated by the build (gitignored). Hot Reload watches it via the `.hotreload` marker.
- `.obsidian/community-plugins.json` — enables Hot Reload on first open.
- `.gitignore` — keeps workspace state and the plugin's build output out of git.
