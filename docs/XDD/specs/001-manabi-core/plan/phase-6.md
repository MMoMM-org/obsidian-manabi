---
title: "Phase 6: Automatic linker"
status: completed
version: "1.0"
phase: 6
---

# Phase 6: Automatic linker

## Phase Context

**GATE**: Read all referenced files before starting this phase.

**Specification References**:
- `[ref: SDD/ADR-4]` rendering, reconfiguration, Virtual Linker auto-off
- `[ref: SDD/Implementation Examples/Longest-match linking]`
- `[ref: SDD/Quality Requirements/Performance]` (≤ 4 ms / 8 ms per viewport, 500 KB cap)
- `[ref: SDD/Implementation Gotchas]`; research.md §3 (Virtual Linker)

**Key Decisions**:
- ADR-4: `Decoration.replace` widgets rendering `a.internal-link`; facet + `workspace.updateOptions()`; never on cursor lines; visible ranges only.
- ADR-3: NFC + Latin lowercase per character, offsets exact.

**Dependencies**:
- Phase 4 (VaultIndexService, PluginShim). Uses `core/linker/*` from T2.9. Phases 5 and 6 run sequentially (5, then 6) by decision 2026-11-11.

---

## Tasks

Delivers render-only automatic links in Live Preview and Reading view that replace Virtual Linker, with hover preview and click-through.

- [x] **T6.1 Linker service and trie maintenance** `[activity: integration]`

  1. Prime: `[ref: SDD/ADR-4]`; `[ref: SDD/Integration Points]` (linker ↔ index)
  2. Test: subscribes to vocab/kanji/grammar title/alias changes and patches the trie (no rebuild); full time-sliced rebuild only on settings change with atomic swap; `enabled = null` → off while Virtual Linker is enabled; excluded folders and template folder skipped; note size cap 500 KB
  3. Implement: `src/services/Linker.ts` (state, config facet value, registration helpers)
  4. Validate: mock integration tests
  5. Success: linking off / excluded folders `[ref: PRD/AC-10.5]`; Virtual Linker coexistence `[ref: PRD/AC-10.6]`

- [x] **T6.2 Live Preview extension** `[activity: frontend-ui]`

  1. Prime: `[ref: mockups/index.html: Automatic links]`; `[ref: SDD/ADR-4]`; obsidian.d.ts `editorLivePreviewField` (3943), `editorInfoField` (3937), `registerEditorExtension` (7299), `updateOptions` (11006), `registerHoverLinkSource` (7234)
  2. Test: decoration builder wraps the existing pure helpers from `core/linker/exclude.ts` (`linkMatches`, `includedRanges`, `cursorLineRanges`, `frontmatterRange`, `syntaxNodeRanges`) into widgets — no re-implementation — and produces widget ranges for `(text, visibleRanges, selections, syntax nodes, ownPath)`; no decorations while composing or in source mode; widget `eq()`; hover source registered; fallback event handlers trigger `hover-link` and `openLinkText` when enabled
  3. Implement: CM6 `ViewPlugin` + facet in `src/services/Linker.ts` (or `src/services/linker-cm6.ts` if it exceeds one responsibility)
  4. Validate: unit tests of the builder; manual smoke in `test/Manabi-Test`
  5. Success: links in Live Preview without file changes `[ref: PRD/AC-10.1]`; excluded contexts `[ref: PRD/AC-10.3]`; hover and click `[ref: PRD/AC-10.4]` (verified live in T7.3)

- [x] **T6.3 Reading-view post-processor** `[activity: frontend-ui]` `[parallel: true]`

  1. Prime: `[ref: SDD/ADR-4]`; obsidian.d.ts `registerMarkdownPostProcessor` (7257), `MarkdownView.previewMode` (6153), `rerender` (5999)
  2. Test: text nodes split into `a.internal-link` via `createEl`; ancestors `a, code, pre, .internal-link, .external-link, .math, .tag, .frontmatter`, `manabi-*` blocks skipped; own note and excluded folders skipped; hostile titles stay text; open reading views re-render after trie changes
  3. Implement: post-processor in `src/services/linker-reading.ts` (sibling module, allowance as in T6.2) with the shared anchor builder `src/services/autoLink.ts`
  4. Validate: jsdom tests
  5. Success: links in Reading view `[ref: PRD/AC-10.1]`; no links in code/links/own note `[ref: PRD/AC-10.3]`

- [x] **T6.4 Syntax-node discovery command (dev only)** `[activity: integration]`

  1. Prime: `[ref: SDD/ADR-4]` trade-offs (unverified node names)
  2. Test: command registered only in dev builds; dumps node names of the active editor via `console.debug`
  3. Implement: dev-only command; record verified node names in `docs/ai/memory/tools.md` and add them to `EXCLUDED_NODE_PATTERNS` in `core/linker/exclude.ts`
  4. Validate: run in `test/Manabi-Test` on a note with frontmatter, code, links, math, comments, tags, embeds
  5. Success: exclusion list verified against Obsidian 1.15.0 and latest `[ref: PRD/AC-10.3]`
  - Deferred (decision 2026-11-11): the live run (steps 4–5) and recording verified names move to T7.3 via the T7.2 harness; this task delivered the command and its tests.

- [x] **T6.5 Phase Validation** `[activity: validate]`

  - Run all Phase 6 tests; viewport benchmark within budget; manual smoke of hover/click in `test/Manabi-Test`. Commit.
  - Deferred (decision 2026-11-11): the viewport benchmark is written (`test/perf/linker.test.ts`) and run only on the user's go; the hover/click smoke moves to T7.3.

- [x] **T6.6 Drift fixes (Phase 6 drift check)** `[activity: frontend-ui]`

  1. Prime: Decisions Log 2026-11-11 (Phase 6 drift check D1–D3); `[ref: PRD/AC-10.5]`; `[ref: PRD/AC-10.6]`
  2. Test: a note larger than 500 KB shows one Notice "Automatic links are off for this note because it is larger than 500 KB." once per note and session (Live Preview and Reading view share the once-set; no Notice for disabled or excluded notes); the excluded-folders setting states that notes in these folders are neither linked nor link targets; AC ids on the settings linking tests (AC-10.6) and the retagged linker tests (`linker-cm6.test.ts` longest match → AC-10.2, refused documents → AC-10.5)
  3. Implement: `src/services/Linker.ts` (or the T6.2/T6.3 consumers) and `src/ui/settings/definitions/linking.ts`
  4. Validate: unit tests; gates green
  5. Success: 500 KB hint `[ref: SDD/Quality Requirements]`; excluded folders documented `[ref: PRD/AC-10.5]`
