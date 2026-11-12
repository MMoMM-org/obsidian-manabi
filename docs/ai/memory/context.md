# Context Memory

## Current focus (2026-11-12)
- T7.3 live tests complete (host run 12: 178 passed; screenshots + syntax-node dump verified). Phase 7 open: T7.4 perf run (only on the user's go), T7.5 manual device checklist (AC-18.1/18.3/18.4), T7.7 phase validation (flip `STRICT_BY_DEFAULT` once 113/113).
- Phase 5 (UI) and Phase 6 (linker) complete on `feat/001-manabi-core`; Phase 7: T7.1 wiring done (`src/composition.ts` builds the service graph, `src/main.ts` is lifecycle glue); next T7.2 live harness.
- T7.6 (2026-11-12, branch `task/T7.6`): strict traceability checks, CI coverage/guard/traceability steps, README, `docs/configuration.md`. Traceability 109/113 in report mode (open: AC-17.5 live, AC-18.1/18.3/18.4 manual rows). T7.7 flips `STRICT_BY_DEFAULT` and the CI env once 113/113.
- Spec `docs/XDD/specs/001-manabi-core/`: research.md complete, requirements.md (PRD) approved; solution.md (SDD) complete, 15 ADRs confirmed.
  Implementation on branch `feat/001-manabi-core` (pushed, no PR yet): **Phase 1 complete** (2026-11-07), **Phase 2 (Pure core) complete** (2026-11-08). **Phase 3 (Note kinds) complete** (2026-11-08; T3.2–T3.5 recovered after a session crash). Follow-ups done: AC-8.1 translation suggestions wired in vocab/kanji/sentence, `kun_readings` plain hiragana, kinds helpers deduplicated (`textValue`, `nameKey`, `Values`, `PREVIEW_FIELD`, core `tagKey`). **Phase 4 (services/adapters) complete** (2026-11-11). Next: Phases 5/6 via `/implement 001`. Mode used: Agent Team, model tier hard (Opus implementers). UI mockups v3 approved (ADR-15).
- Decisions so far: README.md Decisions Log in the spec directory. Read it before proposing anything that might contradict it.

## Roadmap (approved plan, phases)
1. manabi-privat mirror — done (separate repo `../manabi-privat`, `sync.sh pull|push`).
2. This repo scaffolded from the Kouzou obsidian-plugin blueprint — done; spec in progress.
3. Plugin implementation (this spec).
4. One-off migration of the author's vault — a script in manabi-privat, **not** part of the plugin.
5. `demo-vault/` built by `scripts/build-demo-vault` from notes tagged `kinko/demo` in the mirror (no PDFs, no book covers).
6. Publish — ask the user before each outward step (making the repo public, the release, the obsidian-releases PR). Re-check that plugin id `manabi` is still free.

## Open items
- Before submission (docs/submission-checklist.md): user confirms `fundingUrl` accepts donations; read `process.versions.chrome` on Obsidian 1.15.0 in the next live run and align `browserslist` (now `chrome 114`); delete `scripts/api-inspect.template.mjs`; the community developer scorecard (≥ 90, no failures) is only measurable at submission (T7.7 / user).
- T7.1 wiring done. Settings changes: `saveSettings()` → `ribbon.sync()` + `services.settingsChanged(false)` (home `onInitStateChange` when `initState` changed; `linker.reconfigure()` only when `linker`/`folders` changed); `onExternalSettingsChange` re-migrates and always reconfigures. A runtime Virtual Linker toggle is still only seen on the next linker/folders save, external change or reload. First run is skipped while data is read-only (newer schema).
- Guide link (home welcome) = bare repo URL `https://github.com/MMoMM-org/obsidian-manabi` (already allowlisted); unverifiable while the repo is private — check at publish.
- tcs-git-helpers hooks are not active (`core.hooksPath` unset; vendored bundle v2.2.12 is outdated) → run `/tcs-git-helpers:git-setup`.
- GitHub repo `MMoMM-org/obsidian-manabi` is **private** until phase 6.
- Branches: `chore/scaffold-from-blueprint` → PR to main first; `docs/spec-001-manabi-core` is stacked on it.
- Lint warning `prefer-setting-definitions`: resolved by the SDD decision (minAppVersion 1.13, declarative settings only).

## Source vault access
- `../manabi-privat` is mounted **read-only** into this repo's Docker container (same path,
  via `extraVolumes` in `claude-docker/claude-docker-obsidian-manabi.json`). Use `vault/` there for fixtures and the demo-vault build.
- The Translate plugin folder in that mirror is masked by an empty volume in the container (it holds a DeepL key).
  On the host it is not masked — never read or copy it.
- Changes to the mirror happen only in the manabi-privat session; sync with the live vault is a manual host step.

## Never
- Copy `manabi-privat/vault/.obsidian/plugins/translate/data.json` anywhere: it holds a live DeepL key.
- Ship book cover banners or the textbook PDFs from the mirror.
