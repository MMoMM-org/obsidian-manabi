# Context Memory

## Current focus (2026-12-01)
- Spec 001 implemented: all 7 phases complete, `feat/001-manabi-core` merged to `main` (PR #6, merge 7cbf25c). Traceability strict, 115/115 ACs (manual rows: macOS IME + iOS, 2026-11-13/17). T7.4 perf 9/9 budgets met.
- Repo is **public** since 2026-12-01 (user). Not submitted yet: the release line stays 0.x until the author has worked with the plugin and the small problems are fixed (user, 2026-12-01); 1.0.0 and the community submission come after that. (Was private until then, user 2026-11-17.) Version line 0.x: pre-release GitHub releases are cut automatically on merges to `main` (user accepts this); 1.0.0 is set by hand for the real release (see tools.md, Release).
- Demo vault done and on `main` (PR #9): `npm run demo:build` → committed `manabi-demo/`; how the copy build works in `scripts/README.md`; ships Catppuccin/Minimal + 5 third-party plugins (spec 003) from an allowlist of source `.obsidian/` paths — never touch `plugins/translate/` (API key); `npm run demo:check-links` reports web links (Manabi repo URL 404s while the repo is private). Manabi's own `main.js`/`manifest.json`/`styles.css` are copied into it by hand until the plugin is registered.
- Demo vault: Notebook Navigator 3.5.1 (pinned release, `npm run vendor`) shows the vault logo `…/画像 - がぞう (Images)/Vault Logo.jpg` as its banner, taken from the source vault's NN settings (spec 003; the logo snippet is gone); `npm run demo:open` opens a copy in a throw-away Obsidian (PR #17, merged, 0.3.0); host check passed 2026-11-22.
- Spec 002 (#16 SR note review) shipped in 0.4.0 (PR #19, host checks passed 2026-11-22): `docs/XDD/specs/002-sr-note-review/`; review tags `<root>/<kind path>` + `<root>/chapter/<code>`, root `fukushuu` or SR's first `tagsToReview`; ACs are `RV-N.k` (never `AC-`: traceability reads spec 001). #18 (chapter/exercise edit, `NoteKind.fromFile`) fixed in 0.4.1 (PR #21).
- Release pushes run as the `mmomm-release-bot` GitHub App (PR #22), ready for the #20 ruleset once the repo is public (bypass actor 5875904).
- Roadmap 4 done: the author's vault is migrated (manabi-privat PR #2, `472ad13`, Manabi 0.4.1; live vault pushed 2026-11-26). Demo notes there are tagged `manabi/demo` (136 notes, user decision 2026-11-27); no note carries `kinko/demo` any more, so `npm run demo:build` from the default source has nothing to convert (committed `manabi-demo/` unaffected).
- Next: spec 003, the demo build reads the migrated vault (`manabi/demo`, mostly a copy) and the demo vault follows the author's plugins (Iconic, Supercharged Links, Folder Notes, Custom File Explorer Sorting dropped; user 2026-11-27). Handoff: `../manabi-privat/obsidian-manabi/2026-11-26-migration-done.md`. Then publishing (roadmap 6): plugin id `manabi` free (checked 2026-11-17, re-check at submission); community scorecard at submission.
- Spec 003 implemented on `feat/003-demo-build-migrated-vault` (2026-11-27): all 3 phases done; `manabi-demo/` rebuilt from the migrated vault (136 notes, zero findings, deterministic); Iconic + Supercharged Links gone, `NEVER_SHIP` ids; NN banner from the source NN settings. Not merged yet; optional host check `npm run demo:open`. `npm run lint` covers only `src/` — `scripts/` is typecheck-only. Shipped in 0.5.0 (PR #24 merged 2026-11-28); #27 (kun'yomi `た.べる` links) in 0.5.1 (PR #30).
- Spec 004 (user docs with screenshots) shipped in 0.6.0 (PR #32, 2026-11-29); the README images use raw.githubusercontent URLs and show only once the repo is public (then check them in the plugin browser, UD-1.2); releases attach `manabi-demo.zip` (`npm run demo:package`) from the next release on, branched from spec 003 (merged in 0.5.0): `npm run docs:screenshots [-- --only a,b]` takes `docs/images/*.png` from a copy of `manabi-demo/` named "Manabi demo"; the maintainer runs it on the Mac, Claude reviews the PNGs. The showcase notes (kanji, exercise, adjectives, …) are in `manabi-demo/` since 7461e7b (143 notes); #26 ("New chapter" only with an active book or chapter, takes its book) fixed in 0.7.1 (PR #34, 2026-11-30). #29 (adjective form labels follow `adjective_class`; `FieldBase.labelOf` for state-dependent labels) fixed in 0.7.2 (PR #35). #28 (one blank line around an inserted example sentence; `sentenceSeparators` in `core/sentence.ts`) fixed in 0.7.3 (PR #36). #31 (Follow SR description names “Tags to review”) fixed in 0.7.4 (PR #37); Flashcards settings screenshot retaken 2026-12-01. #25 (settings sidebar icon, `PLUGIN_ICON` in `src/ui/pluginIcon.ts`) shipped in 0.8.0 (PR #39); submission checklist re-run for 0.7.4 (PR #40), steps after going public are its review item 4. Since PR #24, `manabi-demo/` ships `workspace.json` (start layout) and `demo:open` copies it. Since 5ab59d2 the demo also ships Another Quick Switcher with the author's search commands and `hotkeys.json` (core and shipped plugins only); its guide page is UD-7.3.
- Dev vault `test/Manabi-Test` is Obsidian-Sync-connected (Mac + iPhone); `npm run vault:seed` fills it; Hot Reload is committed.
- Decisions: spec README Decisions Log — read it before proposing anything that might contradict it.

## Roadmap (approved plan, phases)
1. manabi-privat mirror — done (separate repo `../manabi-privat`, `sync.sh pull|push`).
2. This repo scaffolded from the Kouzou obsidian-plugin blueprint — done; spec in progress.
3. Plugin implementation (this spec).
4. One-off migration of the author's vault — a script in manabi-privat, **not** part of the plugin — done 2026-11-26.
5. `manabi-demo/` built by `scripts/build-demo-vault` from notes tagged `kinko/demo` in the mirror (no PDFs, no book covers).
6. Publish — ask the user before each outward step (making the repo public, the release). There is no obsidian-releases PR any more (user, 2026-11-17): submission goes through community.obsidian.md. Re-check that plugin id `manabi` is still free.

## Open items
- Before submission (docs/submission-checklist.md): the community developer scorecard (≥ 90, no failures) is only measurable at submission (T7.7 / user).
- T7.1 wiring done. Settings changes: `saveSettings()` → `ribbon.sync()` + `services.settingsChanged(false)` (home `onInitStateChange` when `initState` changed; `linker.reconfigure()` only when `linker`/`folders` changed); `onExternalSettingsChange` re-migrates and always reconfigures. A runtime Virtual Linker toggle is still only seen on the next linker/folders save, external change or reload. First run is skipped while data is read-only (newer schema).
- Guide link (home welcome) = bare repo URL `https://github.com/MMoMM-org/obsidian-manabi` (already allowlisted); unverifiable while the repo is private — check at publish.
- Lint warning `prefer-setting-definitions`: resolved by the SDD decision (minAppVersion 1.13, declarative settings only).

## Source vault access
- `../manabi-privat` is mounted **read-only** into this repo's Docker container (same path,
  via `extraVolumes` in `claude-docker/claude-docker-obsidian-manabi.json`). Use `vault/` there for fixtures and the demo vault build.
- The Translate plugin folder in that mirror is masked by an empty volume in the container (it holds a DeepL key).
  On the host it is not masked — never read or copy it.
- Changes to the mirror happen only in the manabi-privat session; sync with the live vault is a manual host step.

## Never
- Copy `manabi-privat/vault/.obsidian/plugins/translate/data.json` anywhere: it holds a live DeepL key.
- Ship book cover banners or the textbook PDFs from the mirror. Exception (user, 2026-12-01): README/community screenshots taken by hand in the author's vault may show a cover as banner (`docs/images/showcase-*.png`, listed in `MANUAL_SHOTS` in `test/docs/user-docs.test.ts`); the demo vault itself still ships no covers.
