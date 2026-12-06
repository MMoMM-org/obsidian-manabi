# Specification: 005-linker-ambiguous-targets

## Status

| Field | Value |
|-------|-------|
| **Created** | 2026-12-03 |
| **Current Phase** | Implemented |
| **Decomposition tier** | Incremental |
| **Model tier** | hard |
| **Last Updated** | 2026-12-06 |

## Documents

| Document | Status | Notes |
|----------|--------|-------|
| requirements.md | completed | Approved v1.0, 30 ACs |
| solution.md | completed | Approved v1.0, ADR-1..6, 33 ACs |
| plan/ | completed | 5 phases, 19 tasks; Phase 1 (mockup approval) gates the UI phases |

**Status values**: `pending` | `in_progress` | `completed` | `skipped`

**Decomposition tier**: `Direct` (no plan) | `Incremental` (phase plan). Set by the classifier at the decomposition step and confirmed by the user; leave the placeholder until then. Read back by `spec.py --read`, which treats anything it does not recognise as absent.

**Model tier**: `routine` | `hard` | `frontier`. The classifier recommends it at the decomposition step and the user confirms it; leave the placeholder until then. `spec.py --read` treats anything it does not recognise as absent.

## Decisions Log

| Date | Decision | Rationale |
|------|----------|-----------|
| 2026-12-03 | Spec created for GitHub issue #46 | Ambiguous automatic links: show all targets, configurable kind priority, own-note fallback, linking settings sub-page |
| 2026-12-03 | Start with PRD; Standard research mode | User choice (recommended defaults) |
| 2026-12-03 | Primary UI: floating target strip on hover (long-press on mobile); each entry is a real link with its own page preview and click | User: readers must see that there is more than one target and must be able to preview every target; a right-click menu cannot offer previews. Strip floats, so the text does not reflow (VL's hover swap reflows) |
| 2026-12-03 | Ambiguity marker: double underline (regular auto links keep the dotted one) | User choice over the recommended zero-width dot |
| 2026-12-03 | Additionally: VL-style numbered targets as an opt-in setting (default off), right-click menu with all targets, keyboard command | User choice; menu and command cover accessibility and users without hover |
| 2026-12-03 | Default kind priority vocab > grammar > kanji, between "title before alias" and "path" | User choice (recommended): a kanji alias is usually a reading, rarely the intended word |
| 2026-12-03 | Own-note fallback to the next owner of the same term; no retry of shorter matches | Matches Virtual Linker's `excludeLinksToOwnNote`; in `食べ物.md` the term 食べ物 must not become 食べ |
| 2026-12-03 | Mockup: extend the 001 mockup (screens `linker` and `settings`) instead of a separate 005 mockup | User choice (recommended): the 001 mockup is the visual contract and the live screenshot test already covers it |
| 2026-12-03 | Hovering an ambiguous word shows only the strip, no preview of the word; entry 1 previews the primary target | User choice (recommended): avoids preview and strip covering each other; click on the word and single-target links stay native |
| 2026-12-03 | PRD approved (v1.0, 30 ACs) | User approval after review; next phase SDD |
| 2026-12-03 | ADR-1..6 confirmed: ranking in trie with sole-owner code; Manabi handles ambiguous words (no internal-link class); strip previews via hover source `manabi-targets` without Mod; one floating strip per window, long-press on touch; kindOrder + numberedTargets without schema bump; command via EditorView.findFromDOM | User confirmation; strip preview without Mod chosen (recommended) |
| 2026-12-03 | SDD approved (v1.0, 33 ACs) | User approval; next phase Decomposition |
| 2026-12-03 | Decomposition tier: Incremental | Classifier recommended Incremental (change_type=feature; 4 Must-Have features, 30 ACs; 1 new component linker-targets, others modified; no parallel markers). Accepted. |
| 2026-12-03 | Model tier: hard | Classifier recommended hard (adr_count=6; high_risks=1; no new patterns). Accepted. |
| 2026-12-03 | PLAN approved (5 phases, 19 tasks); spec Ready | User approval; commit only, no push/PR yet |
| 2026-12-03 | Mockup states approved (T1.2): linker ambiguous/strip/strip-preview/strip-below/menu/numbered/own-note, settings linking-page/-off/-vlinker, notice no-link-at-cursor | User approval; artifact https://claude.ai/artifact/1PR32eiQgekezQ15bdM7D2 (version 1796304256-3da7); contract for Phases 3 and 4 |
| 2026-12-04 | T5.2 device checks (iOS/Android) deferred to after the release | User: Manabi cannot be enabled on the iOS device at the moment; device tests run after release and findings become issues. Manual rows stay open; AC-2.7 unticked |
| 2026-12-04 | Perf miss (shared-keys trie heap 20.5 MB > 20 MB): optimise memory | User choice; d925b35 packs a shared key's owners into one flat `[path, code, …]` array; rerun 2026-12-06: 18.4 MB, 12/12 within budget. SDD ADR-1 and data model updated (7c27d85) |
| 2026-12-06 | Phase 5 complete (T5.1, T5.3, T5.4, T5.5; T5.2 deferred) | Host `test:live` 76/0; every SDD AC mapped to evidence; AC-2.9/AC-7.3 gaps closed (9ffc79c); spec-005 AC ids in test comments only |
| 2026-12-06 | Final drift check: Good; fix SDD text and add strip-show perf case | User choice; strip show 20 targets 1.125 ms of 16 ms (89b3ffc, run 2026-12-06) |
| 2026-12-06 | Implementation complete | Branch feat/linker-ambiguous-targets (#46): ranked targets with own-note fallback, target strip/menu/command, numbered targets, Linking settings page, packed shared owners; docs and screenshots updated; 4557 unit tests, live 76/0, perf 13/13 |

## Context

- Issue: https://github.com/MMoMM-org/obsidian-manabi/issues/46
- Extends 001-manabi-core Feature 10 (automatic links, ADR-4, longest-match trie).
- Current tie-break: exact title > alias > lexicographic path (`src/core/linker/trie.ts`, `outranks`); own-note matches are dropped without fallback (`src/core/linker/exclude.ts`, `linkMatches`).
- Agreed direction (2026-12-02): subtle marker + target menu as default; Virtual-Linker-style numbered targets `[1,2]` as an optional style; configurable kind priority; own-note fallback; linking settings move to their own sub-page. Clickable mockup to be approved before implementation.

---
*This file is managed by the xdd-meta skill.*
