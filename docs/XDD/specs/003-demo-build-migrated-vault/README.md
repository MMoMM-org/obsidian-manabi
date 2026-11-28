# Specification: 003-demo-build-migrated-vault

## Status

| Field | Value |
|-------|-------|
| **Created** | 2026-11-27 |
| **Current Phase** | Implemented |
| **Decomposition tier** | Incremental |
| **Model tier** | hard |
| **Last Updated** | 2026-11-27 |

## Documents

| Document | Status | Notes |
|----------|--------|-------|
| requirements.md | completed | v1.0, 26 ACs (DB-1.1…DB-8.1), approved 2026-11-27 |
| solution.md | completed | v1.0, ADR-1…7 confirmed 2026-11-27 |
| plan/ | completed | 3 phases, 10 tasks (4 parallel); README AC map |

**Status values**: `pending` | `in_progress` | `completed` | `skipped`

**Decomposition tier**: `Direct` (no plan) | `Incremental` (phase plan). Set by the classifier at the decomposition step and confirmed by the user; leave the placeholder until then. Read back by `spec.py --read`, which treats anything it does not recognise as absent.

**Model tier**: `routine` | `hard` | `frontier`. The classifier recommends it at the decomposition step and the user confirms it; leave the placeholder until then. `spec.py --read` treats anything it does not recognise as absent.

## Decisions Log

| Date | Decision | Rationale |
|------|----------|-----------|
| 2026-11-27 | Spec created from the manabi-privat handoff `obsidian-manabi/2026-11-26-migration-done.md`: after the migration no note carries `kinko/demo`, so `npm run demo:build` has nothing to convert | Roadmap 4 done (manabi-privat PR #2, `472ad13`) |
| 2026-11-27 | Demo notes are selected by the tag `manabi/demo` in the migrated vault (136 notes, set by manabi-privat `b865043`); the build reads the migrated vault, not an old snapshot, and `manabi-demo/` is still only written by the build | User decision ("manabi/demo ist der neue tag"); keeps new notes reaching the demo and the CLAUDE.md rule |
| 2026-11-27 | The demo vault follows the author's vault in plugins: Iconic, Supercharged Links, Folder Notes and Custom File Explorer Sorting are dropped (README too) | User choice "Follow the vault" |
| 2026-11-27 | Start with PRD, Standard research mode | User choice |
| 2026-11-27 | Research (3 agents): the 136 demo notes are clean Manabi format (no old leftovers, no review state); still to filter: `banner*` (cover scans), PDF links, 2 links to non-demo notes, ~9 dangling links, `#manabi/collection/particles` without its collection note. Only Iconic and Supercharged Links are in the demo today (Folder Notes and Custom File Explorer Sorting never were). Today's privacy rests on the conversion's frontmatter whitelist; no guard checks the selection or scans note content | Research reports in the session |
| 2026-11-27 | Frontmatter strict: only Manabi schema keys and tags from Manabi namespaces; an unknown key or tag fails the build | User choice (recommended) |
| 2026-11-27 | Book, chapter and collection tags without a note in the demo are removed from the copy (as the old build did with `#goishuu/particles`) | User choice (recommended) |
| 2026-11-27 | The old conversion (`legacy.ts`, the conversion part of `convert.ts`, the migration-only options) and `migration.test.ts` are removed | User choice (recommended); the migration is done |
| 2026-11-27 | Every demo note is scanned for e-mail addresses, token shapes and absolute paths outside code; a hit fails the build | User choice (recommended) |
| 2026-11-27 | PRD approved: 8 features, 26 ACs numbered `DB-N.k`; `file:` links in notes stop the build (content scan) instead of becoming text | User approval |
| 2026-11-27 | SDD approved: ADR-1 copy step replaces the conversion; ADR-2 frontmatter re-serialised via yamlPort; ADR-3 strict check from the plugin's definitions against the demo settings; ADR-4 removals first, all findings at once; ADR-5 selection guard and note content scan (scan.ts); ADR-6 Iconic/Supercharged Links removed plus a NEVER_SHIP list (PRD Could Have taken in); ADR-7 Manabi-format fixture, refusals as unit tests | User confirmation of every ADR |
| 2026-11-27 | Decomposition tier: Incremental | Classifier recommended Incremental (change_type=feature; 7 Must features, 26 ACs; 2 new components copy.ts, scan.ts). Accepted. |
| 2026-11-27 | Model tier: hard | Classifier recommended hard (adr_count=7 >= 3; high_risks=1; novel_pattern=false). Accepted. |
| 2026-11-27 | Plan: 3 phases (copy step and scan; build switch, old code removed, guards; plugins, docs, real rebuild). DB-5.2 and DB-7.2 are verified by the real rebuild (T3.3), not by unit tests | Plan written; references checked against the code |
| 2026-11-27 | Phase 1 drift: spec updated | Check runs after cleanBody (inline tags checked); body leading blank lines kept; textFindings semantics (unanchored paths, URL-skipping long-run, linear-time anchors) shared with settings scan; inline stale tag counted once (stale-tag-removed) |
| 2026-11-27 | T2.3: long-run rule skips link text that repeats its link's path | `owner/repo` link text (e.g. in THIRD-PARTY-NOTICES.md) is not a secret; repo files stay scanned since ADR-5 scans every note; splitting runs at `/` would miss short base64 secrets |
| 2026-11-27 | Phase 2 drift: spec updated, three fixes | mapTag "keep"/null/TagRemoval; buildVaultTo; strictFenceMask for the note scan (quoted fence ends at first unquoted line); isRepoNote; tag normalisation in selection. Fixed in code: file: links refuse the build instead of becoming text; unparsable YAML is skipped, not a crash |
| 2026-11-27 | T3.3: the Notebook Navigator banner is taken from the source vault's Notebook Navigator settings (`vaultProfiles[].navigationBanner`, image must exist), not decoded from the `Vault_Japanese_Logo` snippet; the snippet is no longer read | User choice: the migrated vault sets the logo through Notebook Navigator and has no logo snippet any more; the first rebuild had dropped the banner |
| 2026-11-27 | T3.3 real rebuild (`npm run demo:build`, default source, b863e12 / 404a9cc): DB-7.2 exit 0, 136 selected notes (vocab 110, grammar 8, collection 5, note 5, book 3, chapter 5) + 15 repo-provided; DB-5.2 zero content-scan findings, no scan change needed; DB-8.1 second build no diff; full suite 4160 green, lint/typecheck/build clean | Verified by the real rebuild as the plan requires; the demo logo banner is byte-identical to the pre-migration demo |
| 2026-11-27 | Phase 3 drift: spec updated | SDD notes `FORBIDDEN_ID`/`adaptIconic` as removed and names `navigator.ts` `sourceBanner`; banner unit tests no longer carry `DB-7.2` (that id is the real rebuild) |
| 2026-11-27 | T3.3: DB-7.3 traced by test titles (fixture decoy table in build.test.ts; refusal unit tests carry `DB-7.3`) | CON-5 every DB id has a titled test; the rebuild check found DB-7.3 untitled |
| 2026-11-27 | After implementation: DB-4.3 amended, a plain note (no kind, no property but `tags`, no tag besides `manabi/demo`) is copied as kind `plain`; the demo's `app.json` (properties hidden, new notes in the inbox), `core-plugins.json`, `page-preview.json` and Notebook Navigator `showReleaseNotes: false` are written by the build | User choices: the study vault put `About the Inbox` into the demo (manabi-privat `b5df847`); settings taken from the author's edits in a `demo:open` copy |
| 2026-11-27 | After implementation (manabi-privat handoff `2026-11-27-demo-documentation-notes.md`, `b4c5239`): DB-1.3 amended, tagged notes in the documentation folder are copied (repo-authored notes win on a name clash, `repo-note-kept`); the old-tag residue check skips web addresses; DB-5.2 amended, a long hex string in a web link's path is no finding (query, fragment, other token shapes still checked) | User choices; the vault stays the single source; citation URLs in `Manabi vs Gakushuu` (`…-gakushuu/`, a wordhippo hash) are no tags or secrets |
| 2026-11-27 | Implementation complete | Implemented on feat/003-demo-build-migrated-vault (not merged): copy build from manabi/demo, strict check, content scan, NEVER_SHIP, Iconic/Supercharged Links dropped, NN banner from source settings, manabi-demo rebuilt (136 notes, zero findings, deterministic); 4160 tests green |

## Context

- Handoff: `../manabi-privat/obsidian-manabi/2026-11-26-migration-done.md` (§1 build source, §3 dropped plugins).
- Current build: `scripts/build-demo-vault.ts`, `scripts/demo-vault/` (`legacy.ts` `DEMO_TAG`/`mapNote`, `convert.ts`, `guards.ts`, `config.ts`, `vault.ts`), `scripts/README.md`, golden test `test/scripts/demo-vault/build.test.ts` with `test/fixtures/demo/`.
- The one-off migration is done; its imports (`test/scripts/demo-vault/migration.test.ts`) no longer constrain `scripts/demo-vault/`.
- Pre-migration demo selection is in manabi-privat history (`dbb6db0`, 137 notes with `kinko/demo`).

---
*This file is managed by the xdd-meta skill.*
