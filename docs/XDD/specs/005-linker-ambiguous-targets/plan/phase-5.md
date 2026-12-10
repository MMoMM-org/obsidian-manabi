---
title: "Phase 5: Live integration, devices and docs"
status: completed
version: "1.0"
phase: 5
---

# Phase 5: Live integration, devices and docs

## Phase Context

**GATE**: Read all referenced files before starting this phase.

**Specification References**:
- `[ref: SDD/Risks and Technical Debt; lines: 733-757]` (long-press, popover anchor, memory headroom)
- `[ref: SDD/Quality Requirements; lines: 676-683]`
- `[ref: PRD/Success Metrics]`, `[ref: PRD/Constraints and Assumptions]`
- Code: `test/live/{linker.test.ts,fixtures.ts,screenScenarios.ts,screenshots.test.ts}`, `docs/live-testing.md`, `README.md`, user docs from spec 004 (linking pages), `docs/ai/memory/tools.md`

**Key Decisions**:
- Perf runs only on the user's go and never gate; device checks are manual on the user's phone/tablet.

**Dependencies**:
- Phases 3 and 4.

---

## Tasks

Delivers proof in real Obsidian (desktop live tests, mockup screenshots, mobile devices), performance numbers and updated documentation.

- [x] **T5.1 Live tests and mockup screenshot scenarios** `[activity: testing]`

  1. Prime: `test/live/linker.test.ts` (native hover/click on `a.mnb-auto-link`), `linkerSampleNote`/`LINKED_LINES`, `screenScenarios.ts`
  2. Test: fixtures with a shared term (vocab title + kanji alias + grammar alias); in Live Preview and Reading view: double underline present; hover on the word shows the strip and no page preview; hover on entry 2 opens the preview of that note (no Mod) and the preview stays while the pointer moves into it; click on entry opens it; click on the word opens the primary; right-click shows the menu; command shows the menu; own-note fallback link in the vocab note; numbered targets on → `[1|2]` with native preview; changing the target order re-ranks without restart; scenarios for every reachable new mockup state
  3. Implement: fixtures, live tests, screenshot scenarios (remove `UNREACHABLE` entries that became reachable)
  4. Validate: `npm run build && npm run test:live`; screenshots match the approved mockup states
  Live-only checks from the Phase 3 drift check (cannot be verified in unit tests):
     - Page preview settings list "Manabi link targets"; strip entries preview without Mod; the popover is not moved to the top-left when the pointer goes word → strip → popover; strip hides 300 ms after leaving; strip z-index relative to the popover
     - Strip placement above/below with wrapped words, in a scrolled note and in a popout window
     - Obsidian's default anchor styling does not override the double underline or colour (no `href`, no `internal-link`); hover colour; no native preview on ambiguous words, single-target links still preview
     - Live Preview: cursor stays off the line on click; left/middle click open the primary (Mod → new tab); right-click shows the target menu, not the editor menu (Obsidian's own contextmenu listener order is unverified)
     - Menu focus return, including the race after choosing an item (focus may jump back to the old editor while the new tab opens — fix only if it reproduces: skip `restoreFocus` after an item click)
     - Reading view: Tab focuses the anchor; Enter opens the primary; Shift+F10 / Menu key shows the menu at the anchor (verify what Electron reports for clientX/Y)
     - IME composition shows no strip; command in Live Preview and Source mode (inside/adjacent, notice, hidden in Reading view and where linking is off, menu at the term)
     - Numbered targets visible and native in both views; toggling redraws without a rebuild; strip hides on linker change, edit, scroll, Escape
  Follow-ups from Phase 4: live scenarios `settings:vlinker` / `settings:vlinker-on` still scroll to "Automatic links" on the main page — open the Linking page first (like `settings:templates`); make `linking-page*` states reachable.
  5. Success: `[ref: SDD/AC-2.10]` and end-to-end flows of `[ref: PRD/Primary User Journey]`, `[ref: PRD/Secondary User Journeys]`

- [ ] **T5.2 Device check: iOS and Android** `[activity: validate]`

  1. Prime: `[ref: SDD/Known Technical Issues; lines: 735-740]`
  2. Test: manual checklist with the user on a phone/tablet: long-press shows the strip and does not open the link or Obsidian's menu; short tap opens the primary; tapping an entry opens it; strip closes on tap outside/scroll; settings page target order can be reordered by touch
  3. Implement: fixes found; if drag reorder is not usable on touch, add move buttons (record as deviation in this file)
  4. Validate: user confirms the checklist
  5. Success: `[ref: SDD/AC-2.7]` `[ref: PRD/F2.6]` on real devices
  Deferred (decided 2026-12-04): device checks run after the release, as for earlier specs; findings become GitHub issues. Manabi currently cannot be enabled on the user's iOS device. Before release, touch behaviour is covered by unit tests (long-press, touch guard) and the emulated-mobile live/screenshot runs; the device rows stay open in `test/manual/results.md`. Move buttons for Target order are decided then.

- [x] **T5.3 Performance measurement** `[activity: performance]`

  1. Prime: T2.5 scenario; `docs/ai/memory/tools.md` rules
  2. Test: ask the user for a go; run `npm run test:perf` once on a quiet machine
  3. Implement: optimise only if a budget is missed (e.g. avoid per-match allocation for sole owners)
  4. Validate: record numbers (heap, viewport, patch, share of shared keys) in `docs/ai/memory/tools.md`
  5. Success: spec 001 budgets hold with shared keys `[ref: SDD/Quality Requirements]`
  Result: 2026-12-04 run missed the shared-keys heap (20.5 MB > 20 MB); owners of a shared key now packed into one flat array (d925b35); 2026-12-06 rerun 12/12 within budget, shared-keys heap 18.4 MB. Numbers in `docs/ai/memory/tools.md`.

- [x] **T5.4 Documentation and release notes** `[activity: documentation]`

  1. Prime: README linking section, user docs for linking (spec 004), settings docs
  2. Test: docs describe marker, strip, menu, command, numbered targets, target order, own-note behaviour and the moved settings page; screenshots regenerated if the docs pipeline covers linking (`npm run docs:screenshots --only …`)
  Follow-up from Phase 4: `docs/images/settings-linking.png` and its caption show the old main-page group — recapture.
  3. Implement: README and user docs update; reference issue #46
  4. Validate: links and screenshots render; lint for docs if configured
  5. Success: users find the new behaviour and the moved settings `[ref: PRD/Risks: users miss the moved settings]`

- [x] **T5.5 Final validation** `[activity: validate]`

  - Run `npm test`, `npm run lint`, `npm run build`, `npm run test:live`; optional `npm run test:mutation:core`. Check every SDD acceptance criterion (AC-1.1 … AC-7.3) against a test or the device checklist; update spec README (Finalize via implement).
  Result (2026-12-06): `npm test` 4557, lint, build green; host `test:live` 76 passed / 0 failed. AC audit: all 33 SDD ACs map to unit, live or manual evidence; gaps closed in 9ffc79c (AC-2.9 live wrap/ellipsis, AC-7.3 excluded shared owner). Device rows (AC-2.7 long-press) stay open per the T5.2 deferral. Reviewer advisories tidied in 49fc07c. Spec-005 AC ids live in test comments only (`// SDD AC-x.y (spec 005).`). `test:mutation:core` not run (optional).
