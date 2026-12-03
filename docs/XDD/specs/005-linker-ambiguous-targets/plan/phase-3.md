---
title: "Phase 3: Ambiguous link rendering and interaction"
status: completed
version: "1.0"
phase: 3
---

# Phase 3: Ambiguous link rendering and interaction

## Phase Context

**GATE**: Read all referenced files before starting this phase.

**Specification References**:
- `[ref: SDD/Components + Directory Map; lines: 231-309]`
- `[ref: SDD/Internal API Changes; lines: 333-384]` (`createAutoLink`, `targetsOf`, `TargetController`, `registerTargetCommand`)
- `[ref: SDD/Example: Strip lifecycle and preview; lines: 478-498]`
- `[ref: SDD/Runtime View; lines: 515-561]` (primary + secondary flows, error handling)
- `[ref: SDD/User Interface & UX; lines: 598-635]`
- `[ref: SDD/ADR-2, ADR-3, ADR-4, ADR-6; lines: 644-675]`
- `[ref: SDD/Implementation Gotchas; lines: 746-757]`
- Code: `src/services/{autoLink,linker-cm6,linker-reading}.ts`, `src/main.ts`, `src/ui/commands.ts`, `styles.css` (:1000-1013), `test/services/linker-cm6*.test.ts`, `test/services/linker-cm6.harness.ts`, `test/services/linker-reading.test.ts`, `test/__mocks__/obsidian/ui.ts` (`Menu`)
- Approved mockup states from Phase 1

**Key Decisions**:
- ADR-2 ambiguous words are not `internal-link`; ADR-3 hover source `manabi-targets` without Mod; ADR-4 one strip per window, 300 ms grace incl. popover, long-press 500 ms / 10 px; ADR-6 command via `EditorView.findFromDOM`.

**Dependencies**:
- Phase 2 (T2.1, T2.2, T2.4) and Phase 1 approval. T3.1 first; T3.2 and T3.3 after T3.1 (T3.3 needs the controller from T3.2); T3.4 and T3.5 in parallel after T3.2/T3.3.

---

## Tasks

Delivers the visible feature: double-underlined ambiguous links, the floating target strip with previews, the right-click menu, the keyboard command and numbered targets, identically in Live Preview and Reading view.

- [x] **T3.1 Auto-link DOM: ambiguous anchor, numbers, styles** `[activity: frontend-ui]`

  1. Prime: `createAutoLink`, `AUTO_LINK_CLASS`; `[ref: SDD/Internal API Changes; lines: 333-384]`; mockup states `ambiguous`, `numbered`
  2. Test: one target → exactly today's anchor (`a.internal-link.mnb-auto-link`, href, data-href); ≥ 2 targets → `a.mnb-auto-link.mnb-ambiguous` without `internal-link`, `role=link`, `tabindex=0`, `aria-label="さん, 2 targets"`, `data-href` = primary, `targetsOf(el)` returns the ranked targets; `numberedTargets` on → wrapper with `span.mnb-target-numbers` holding `[1|2]`, each number `a.internal-link` with its target's `data-href` and `aria-hidden`; text-only DOM
  3. Implement: `createAutoLink(text, targets, display)`, `AMBIGUOUS_CLASS`, `targetsOf` (WeakMap); CSS: `.mnb-ambiguous` double underline (`border-bottom: 3px double currentcolor`), `.mnb-target-numbers`, `.mnb-target-strip` and entries per mockup
  4. Validate: `npm test`, `npm run lint` (stylelint), build
  5. Success: marker and accessible name `[ref: SDD/AC-2.1, AC-2.8]`; numbered targets `[ref: SDD/AC-6.1, AC-6.2]` `[ref: PRD/F2, F6]`

- [x] **T3.2 TargetController and TargetStrip** `[activity: frontend-ui]`

  1. Prime: `[ref: SDD/Example: Strip lifecycle and preview; lines: 478-498]`; `[ref: SDD/Runtime View; lines: 515-561]`; state diagram `[ref: SDD/User Interface & UX; lines: 598-635]`; `registerHoverLinkSource`, `Keymap.isModEvent`, `HoverParent`
  2. Test (`test/services/linker-targets.test.ts`, fake timers, mock workspace): `pointerEnter` shows one strip in the link's document listing "n title · kind" in ranking order, positioned above, below when no room; entry mouseover triggers `hover-link` with source `manabi-targets`, `hoverParent` = strip, `targetEl` = entry, linktext, sourcePath; entry click opens via `openLinkText` (Mod/middle → new leaf) and hides; `open` on the word opens the primary (Mod/middle → new leaf); leaving word, strip and popover hides after 300 ms, re-entry cancels; scroll, Escape, outside pointerdown, `hideStrip()` hide immediately; a second `pointerEnter` replaces the first strip; touch/pen pointerdown held 500 ms within 10 px shows the strip and swallows the next click, moving > 10 px or releasing earlier cancels; a touch `contextmenu` shows the strip; long titles get an ellipsis class and the strip wraps; no strip while composing; unload removes element, listeners and timers
  3. Implement: `src/services/linker-targets.ts` (`TargetController extends Component`, `TargetStrip implements HoverParent`, `TARGETS_HOVER_SOURCE`); register the hover source ("Manabi link targets", `defaultMod: false`) in `main.ts`; controller added as plugin child; hide on `linker.onChange`
  4. Validate: `npm test`, lint, build
  5. Success: `[ref: SDD/AC-2.2, AC-2.3, AC-2.4, AC-2.5, AC-2.6, AC-2.7, AC-2.9, AC-7.1, AC-7.2, AC-7.3]` `[ref: PRD/F2]`

- [x] **T3.3 Target menu and command** `[activity: frontend-ui]`

  1. Prime: `[ref: SDD/Runtime View, Secondary flows; lines: 544-552]`; `[ref: SDD/ADR-6]`; `Menu` mock; `src/ui/commands.ts` conventions
  2. Test: desktop `contextMenu` on an ambiguous link prevents default, stops propagation and shows a `Menu` with "n title · kind" items in ranking order; choosing an item opens it (Mod → new leaf); `onHide` returns focus (editor or link); mobile `contextMenu` shows the strip instead; single-target links get no Manabi menu; command: cursor inside/adjacent to a linked term on the cursor line shows the menu at `coordsAtPos`, no term → notice "No automatic link at the cursor.", hidden when no `EditorView` or `shouldLink` refuses
  3. Implement: `TargetController.contextMenu`, `showMenuAt`, `registerTargetCommand` (`editorCheckCallback`, id `show-link-targets`, name "Show all targets of the link at the cursor")
  4. Validate: `npm test`, lint, build
  5. Success: `[ref: SDD/AC-5.1, AC-5.2, AC-5.3, AC-5.4]` `[ref: PRD/F5]`

- [x] **T3.4 Live Preview wiring** `[activity: frontend-ui]` `[parallel: true]`

  1. Prime: `AutoLinkWidget`, `buildDecorations`, `eventHandlers`, `registerLivePreviewLinker` in `src/services/linker-cm6.ts`; `[ref: SDD/Implementation Gotchas; lines: 746-757]`
  2. Test (`linker-cm6*.test.ts` with `mountEditor`): widgets for ambiguous matches render the ambiguous DOM; `AutoLinkWidget.eq` compares text, all target paths and `numbered`; display change (numberedTargets) redraws via facet; `mousedown` still keeps the cursor off the line for ambiguous words; `click` on an ambiguous word calls controller `open` and stops Obsidian's delegation; `mouseover`/`mouseout` route to `pointerEnter`/`pointerLeave`; `contextmenu` and `pointerdown` route to the controller; doc change and viewport change call `hideStrip`; `fallbackEvents` ignores ambiguous anchors; single-target behaviour unchanged
  3. Implement: pass `targets` and `display` into widgets; controller in `LivePreviewLinkerSource`; new `eventHandlers`; `TargetHost` from `editorInfoField` (workspace, file path, hoverParent)
  4. Validate: `npm test`, lint, build
  5. Success: Live Preview parity `[ref: SDD/AC-2.10]`

- [x] **T3.5 Reading view wiring** `[activity: frontend-ui]` `[parallel: true]`

  1. Prime: `linkTextNode`, `linkReadingSection`, `registerReadingLinker` in `src/services/linker-reading.ts`
  2. Test (`linker-reading.test.ts`): ambiguous matches render the ambiguous DOM with numbers when on; listeners on the anchor route click, Enter keydown, mouseover/mouseout, contextmenu, pointerdown to the controller with a `TargetHost` for the section's source path; display change re-renders (coalesced 400 ms); single-target output unchanged
  3. Implement: pass `linker.config.display` and the controller through `registerReadingLinker`; bind listeners on created ambiguous anchors
  4. Validate: `npm test`, lint, build
  5. Success: Reading view parity `[ref: SDD/AC-2.10]`

- [x] **T3.6 Phase Validation** `[activity: validate]`

  - Run `npm test`, `npm run lint`, `npm run build`. Compare rendered DOM/classes against the approved mockup states. Verify SDD/AC-2.x, AC-5.x, AC-6.1–6.2, AC-7.x. Single-target links unchanged.

---

## Deviations (accepted 2026-12-03)

Recorded per the plan's deviation protocol; reviewed by spec-compliance, code-quality and the phase drift check.

- `TargetHost` gained optional `isComposing` (no global IME detection in the repo) and `restoreFocus` (AC-5.3 focus return to the editor in Live Preview).
- The show-targets command uses the renderer's own exclusions on the cursor line (`autoLinksOnLine` in `linker-cm6.ts`) instead of `linkMatches(..., { excluded: [] })`, so it never offers a term the linker does not draw (e.g. inside inline code). Improves on SDD ADR-6 / Runtime View.
- Live Preview has no Enter handler on ambiguous words; the command is the keyboard route there (SDD UI & UX). Reading view handles Enter and Shift+F10 / Menu key (keyboard contextmenu detected at clientX/Y 0,0 → menu at the anchor rect).
- Live Preview `mousedown` preventDefault also covers the `[1|2]` numbers, so a number click does not move the cursor onto the line and remove the widget (AC-6.2).
- DOM details: ambiguous anchor without `href`; numbers `tabindex=-1` inside the `aria-hidden` group; wrapper class `mnb-ambiguous-group`; strip entry part classes `mnb-target-entry-number` / `mnb-target-entry-kind`; `TARGET_NUMBERS_CLASS` exported; strip position set inline (`position: fixed`, top/left).
- Reading view binds listeners through one `MarkdownRenderChild` per section (`registerDomEvent`); rendered sections keep their listeners after plugin unload until they re-render (accepted, no spec requirement).
- Touch guard (drift fix, f726ceb): after a touch/pen pointerdown, compatibility hover events are ignored until a real mouse is used again (AC-2.7).
- Spec-005 AC ids are cited in test comments, not test titles, because `test/traceability` maps `AC-N.k` in titles to spec 001's PRD. A convention for spec-005 ids is open for T5.5.
