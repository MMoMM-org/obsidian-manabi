# Specification: 004-user-documentation

## Status

| Field | Value |
|-------|-------|
| **Created** | 2026-11-28 |
| **Current Phase** | SDD |
| **Decomposition tier** | {{DECOMPOSITION_TIER}} |
| **Model tier** | {{MODEL_TIER}} |
| **Last Updated** | 2026-11-28 |

## Documents

| Document | Status | Notes |
|----------|--------|-------|
| requirements.md | completed | 33 criteria UD-1.1–UD-8.1 |
| solution.md | pending | |
| plan/ | pending | |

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

## Context

Screenshots come from a copy of `manabi-demo/` in real Obsidian, through the live harness (`test/live/`). Obsidian
does not run in the container: Claude writes the capture script and the docs, the user runs the script on the Mac
host in another shell, Claude reads the PNGs and iterates.

---
*This file is managed by the xdd-meta skill.*
