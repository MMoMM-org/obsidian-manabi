# Specification: 001-manabi-core

## Status

| Field | Value |
|-------|-------|
| **Created** | 2026-11-06 |
| **Current Phase** | SDD |
| **Decomposition tier** | {{DECOMPOSITION_TIER}} |
| **Model tier** | {{MODEL_TIER}} |
| **Last Updated** | 2026-11-06 |

## Documents

| Document | Status | Notes |
|----------|--------|-------|
| requirements.md | completed | 22 features (18 Must, 4 Should), 103 acceptance criteria; approved 2026-11-06 |
| solution.md | in_progress | |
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
| 2026-11-06 | Research mode: Agent Team (inventory, platform, integrations, ux) | User choice; findings in research.md |
| 2026-11-06 | Keep the existing tag/property schema (nihongo/, gakushuu/, goishuu/, manabi/; Nihongo*/Translation*/Book*), fix typos only (`manabi/excercise`, `NihongoVol`→`NihongoVolitional`) | Familiar to the author; keeps the one-off vault migration small |
| 2026-11-06 | Romaji: doubled vowels by default (toukyou, koohii), Hepburn macrons as a setting; particles は/へ/を → wa/e/o | Matches existing data; wanakana does not handle particles |
| 2026-11-06 | v1 also includes: edit vocab incl. 6 verb + 9 adjective forms, add example sentence, home dashboard, in-note views | All exist (partly broken) in the source vault |
| 2026-11-06 | Unmodified templates (content hash) may be updated in place; modified ones never overwritten (`.new.md` / diff / skip) | User choice; refines "never overwrite" |
| 2026-11-06 | Translation: v1 optional Translate adapter + manual entry (zero network calls); v1.x optional user-imported JMdict offline lookup; direct DeepL only later with an ADR | No other plugin exposes a translation API; Translate unmaintained since 2024-07 |
| 2026-11-06 | Defaults accepted without objection: minAppVersion 1.13 (declarative settings only); verb type optional ("Unknown"); duplicate check type-wide incl. aliases; drop VaultVersion, obsidianUIMode and per-note config copies; ship callout CSS; SR separators read from SR settings; never rewrite notes tagged `handsoff`; write `linker-include` and conjugations into aliases | Research recommendations (research.md §2–§4) |
| 2026-11-06 | UI follows the Story Forge pattern: overview in a side panel, creation/edit forms in a main-area tab | Large forms must not block the vault; details in the SDD |
| 2026-11-06 | Own automatic linking (titles + aliases, longest match, render-only) in v1, replacing Virtual Linker; keep writing `linker-include` | Virtual Linker is not in the community list; linking conjugated forms is core UX |
| 2026-11-06 | Disabling romaji stops new generation only; existing romaji is kept and shown; re-enabling does not backfill | User choice; matches current vault behaviour |
| 2026-11-06 | No romaji backfill command for now | User choice; not needed yet |
| 2026-11-06 | PRD written in one pass instead of per-section review cycles | Research and user decisions already covered every section; user reviews the full draft |
| 2026-11-06 | PRD approved; transition to SDD | User review complete |
| 2026-11-06 | SDD research mode: Agent Team | User choice; complex Obsidian API surface (views, linker, templates, romaji) |

## Context

Turns the Templater/Dataview/Meta Bind-scripted Manabi vault (mirror: `../manabi-privat/vault/`) into a self-contained plugin.
Approved plan: `../MiYo/Kouzou/.claude/plans/sequential-stirring-dahl.md`.

---
*This file is managed by the xdd-meta skill.*
