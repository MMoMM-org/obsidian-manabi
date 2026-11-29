# Specification: 004-user-documentation

## Status

| Field | Value |
|-------|-------|
| **Created** | 2026-11-28 |
| **Current Phase** | Implemented |
| **Decomposition tier** | Incremental |
| **Model tier** | hard |
| **Last Updated** | 2026-11-29 |

## Documents

| Document | Status | Notes |
|----------|--------|-------|
| requirements.md | completed | 33 criteria UD-1.1–UD-8.1 |
| solution.md | completed | ADR-1 … ADR-9 confirmed |
| plan/ | completed | 3 phases, 14 tasks |

**Status values**: `pending` | `in_progress` | `completed` | `skipped`

**Decomposition tier**: `Direct` (no plan) | `Incremental` (phase plan). Set by the classifier at the decomposition step and confirmed by the user; leave the placeholder until then. Read back by `spec.py --read`, which treats anything it does not recognise as absent.

**Model tier**: `routine` | `hard` | `frontier`. The classifier recommends it at the decomposition step and the user confirms it; leave the placeholder until then. `spec.py --read` treats anything it does not recognise as absent.

## Decisions Log

| Date | Decision | Rationale |
|------|----------|-----------|
| 2026-11-28 | Scope: README overview with 2–3 images plus guide pages under `docs/` (getting started, note kinds, flashcards and review, settings with images) | User choice over "README only" and "complete user docs" |
| 2026-11-28 | Screenshots: desktop, light theme only | User choice; half the files of light + dark, no mobile |
| 2026-11-28 | Via XDD spec 004, on branch `feat/004-user-documentation` (stacked on `feat/003-demo-build-migrated-vault`, PR #24) | User choice; the screenshots use the demo vault of spec 003 |
| 2026-11-28 | Start with the PRD, research in Standard mode | User choice |
| 2026-11-28 | Gaps in the demo (kanji, exercise, adjective, vocab with kanji, grammar pattern/jlpt, chapter-tagged vocab) are filled with real notes in the vault | User choice over "filled forms only" and "no picture"; handoff `_outbox/manabi-privat/2026-11-28-demo-showcase-notes.md`, also fixes the romaji of `いらっしゃる` |
| 2026-11-28 | The "New chapter" command bug is issue #26, fixed separately; the docs describe the working path (book note, side panel) | User choice over fixing it in spec 004 |
| 2026-11-28 | Developer sections of the README move to `docs/development.md` | User choice over CONTRIBUTING.md and keeping them |
| 2026-11-28 | The docs call the kind "personal note", as the plugin does | User choice; the README's "own note" goes |
| 2026-11-28 | PRD approved | User approval; next: SDD |
| 2026-11-28 | UD-4.4 amended: relative time labels may differ between runs | User: strict time determinism not needed ("ist doch eigentlich egal"); the copy keeps the demo's file times (ADR-3) |
| 2026-11-28 | SDD approved: ADR-1 script, ADR-2 1200 × 800 @1x, ADR-3 kept file times, ADR-4 docs checks in npm test, ADR-5 CDP clip, ADR-6 vault "Manabi demo", ADR-7 clean state per shot, ADR-8 absolute README addresses, ADR-9 failed shot keeps the old image | User confirmation |
| 2026-11-28 | Decomposition tier: Incremental | Classifier recommended Incremental (change_type=feature, 6 Must features, 33 criteria, 9 components). Accepted. |
| 2026-11-28 | Model tier: hard | Classifier recommended hard (novel_pattern=true: Diátaxis-lite page set; high_risks=1; adr_count=9). Accepted. |
| 2026-11-28 | Plan: 3 phases (screenshot command; docs pages and check; demo examples, second run, final validation) | Every PRD criterion mapped to a task (plan/README.md, PRD coverage) |
| 2026-11-28 | UD-3.6 added: the docs state the limits of automatic links (best effort, longest match without word boundaries) and what to do | User: e.g. 食堂 (しょくどう) shows a link for どう; readers must know to set their own links where it must be right |
| 2026-11-28 | UD-7.3 added (Should): a guide page for Another Quick Switcher with a Romaji search shot; the demo vault ships the plugin with the author's search commands, the prefix snippet and its hotkeys (5ab59d2) | User: the plugin is really helpful; handoff manabi-privat `2026-11-28-quick-switcher-guide.md` (romaji search broke with the old property names) |
| 2026-11-28 | Phase 1 drift: spec updated to the implementation | Start layout instead of an empty tab, editorLines/through regions, per-shot height for clipped settings shots, status bar hidden in clipped shots, ShotStage/ShotFrame runner; found by the phase 1 drift check, user chose "update the spec" |
| 2026-11-28 | Phase 2 drift: spec updated to the docs as built | Settings = configuration.md, captions as italic paragraphs, one home per topic (SR behaviour, install, privacy), developer pages without Next, docs check resolves absolute repo links and uses a word-boundary "own note" check; README shots as proposed (readme-vocab-form, readme-chapter, readme-home) |
| 2026-11-29 | T3.2: second full run reproduces every shot | 27 of 30 byte-identical; readme-home differs only in time labels and the order of notes changed in the same minute, readme-chapter only in encoding noise (both kept as committed); settings-folders showed a hover from the real pointer, fixed by moving the mouse away before each attempt (0ad14a7) |
| 2026-11-29 | Open after the merge to main: check the README images in Obsidian's plugin browser (UD-1.2, CON-4) | The browser shows the README from main via raw.githubusercontent.com; the branch cannot show it |
| 2026-11-29 | Implementation complete | Implemented on feat/004-user-documentation (not merged): docs:screenshots runner (30 shots from a copy of manabi-demo), README with 3 shots, 9 user and developer pages under docs/, PRIVACY.md, docs checks in the suite (links, images, shots, commands); two full Mac runs reproduce every shot; 4283 tests green |

## Context

Screenshots come from a copy of `manabi-demo/` in real Obsidian, through the live harness (`test/live/`). Obsidian
does not run in the container: Claude writes the capture script and the docs, the user runs the script on the Mac
host in another shell, Claude reads the PNGs and iterates.

---
*This file is managed by the xdd-meta skill.*
