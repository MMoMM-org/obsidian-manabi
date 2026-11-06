# Specification: 001-manabi-core

## Status

| Field | Value |
|-------|-------|
| **Created** | 2026-11-06 |
| **Current Phase** | Initialization |
| **Decomposition tier** | {{DECOMPOSITION_TIER}} |
| **Model tier** | {{MODEL_TIER}} |
| **Last Updated** | 2026-11-06 |

## Documents

| Document | Status | Notes |
|----------|--------|-------|
| requirements.md | pending | |
| solution.md | pending | |
| plan/ | pending | |

**Status values**: `pending` | `in_progress` | `completed` | `skipped`

**Decomposition tier**: `Direct` (no plan) | `Incremental` (phase plan). Set by the classifier at the decomposition step and confirmed by the user; leave the placeholder until then. Read back by `spec.py --read`, which treats anything it does not recognise as absent.

**Model tier**: `routine` | `hard` | `frontier`. The classifier recommends it at the decomposition step and the user confirms it; leave the placeholder until then. `spec.py --read` treats anything it does not recognise as absent.

## Decisions Log

| Date | Decision | Rationale |
|------|----------|-----------|
| 2026-11-06 | Plugin owns the core: no Templater, Dataview, Meta Bind, CustomJS or QuickAdd | Source vault breaks on Templater internals and install order; one plugin is easier to use |
| 2026-11-06 | No migration of old vaults inside the plugin | New users start fresh; the author's vault gets a one-off script in manabi-privat |
| 2026-11-06 | Bundled default templates, initialised into the vault, user-editable, never overwritten; version check offers updates | Users who install only the plugin still get a working setup and keep their customisations |
| 2026-11-06 | v1 covers all existing note types plus kanji | Kanji creation was referenced (`t_kanji`) but never implemented in the source vault |
| 2026-11-06 | Romaji via wanakana (MIT) | Handles っ, long vowels, ん+vowel and katakana correctly; the custom converter has known bugs |
| 2026-11-06 | Translation via the optional `translate` plugin API, prompt otherwise | Manabi makes no network calls of its own |
| 2026-11-06 | Default folder names Japanese as in the source vault, renamable per role | Immersion is part of the vault's concept |
| 2026-11-06 | Dev vault `test/Manabi` stays empty; demo vault is separate (`demo-vault/`) | The empty vault exercises the plugin-only install path |

## Context

Turns the Templater/Dataview/Meta Bind-scripted Manabi vault (mirror: `../manabi-privat/vault/`) into a self-contained plugin.
Approved plan: `../MiYo/Kouzou/.claude/plans/sequential-stirring-dahl.md`.

---
*This file is managed by the xdd-meta skill.*
