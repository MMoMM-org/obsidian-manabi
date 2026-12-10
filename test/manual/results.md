# Manual test results

Device-only acceptance criteria (SDD ADR-14): AC-18.1, AC-18.3 and AC-18.4
(procedures: [checklist.md](checklist.md); devices this release: macOS and iOS)
count only through this table, never through automated test titles. The
traceability gate (`test/traceability.test.ts`, `MANUAL_ACS` in
`test/traceability/lib.ts`) treats a row as recorded when **Result** starts
with `pass` or `fail` and **Date** is an ISO date (`YYYY-MM-DD`). An AC is
covered only when every one of its rows is recorded and each device's latest
dated row is a `pass`; a blank (unrecorded) device row or a latest `fail`
keeps it open and fails strict mode. Two rows for one device on the same date:
the later row in the table wins. Devices are matched by their exact label, so a
row under a renamed device does not supersede an earlier `fail`. Fill in the skeleton rows, then add one
row per device and release; keep earlier rows as history.

| AC | Procedure | Device | Obsidian | Result | Date |
|----|-----------|--------|----------|--------|------|
| AC-18.1 | checklist.md A: compose Japanese in every form field, Enter on a candidate and Cmd+Enter during composition never submit; Cmd+Enter after the commit submits | macOS, Japanese IME | 1.15.0 | pass: no form submits on a candidate Enter in any field; Cmd+Enter during composition opens the macOS IME dictionary panel and does not submit; Cmd+Enter after the commit submits | 2026-11-13 |
| AC-18.1 | checklist.md B: Kana keyboard, confirm candidates in the form fields; the form must not submit | iOS, Japanese Kana keyboard | 1.15.0 | pass: candidates confirmed in the form fields, no submit | 2026-11-13 |
| AC-18.1 | checklist.md B: Romaji keyboard, confirm candidates in the form fields; the form must not submit | iOS, Japanese Romaji keyboard | 1.15.0 | pass: candidates confirmed with Return, no submit | 2026-11-13 |
| AC-18.3 | checklist.md C: every form with the on-screen keyboard up; Create and Cancel visible, optional fields collapsed, targets at least 44 px | iOS (physical) | 1.15.0 | fail: the form footer (Save, Cancel) is hidden behind Obsidian's mobile navbar | 2026-11-13 |
| AC-18.4 | checklist.md D: every feature (each note type, edit, sentence, views, side panel, links, settings, templates) on mobile | iOS (physical) | 1.15.0 | fail: New exercise for book Genki fails with "The template would produce invalid properties", also with "Use default once"; Edit vocab does not update the flashcard line (decision 2026-11-13); both also on macOS, so not mobile-specific | 2026-11-13 |
| AC-18.3 | checklist.md C: re-check after the navbar fix (forms with the on-screen keyboard up) | iOS (physical) | 1.15.0 | pass: Create, Save and Cancel stay visible above the mobile navbar and the keyboard | 2026-11-17 |
| AC-18.4 | checklist.md D: re-check after the fixes (New exercise for Genki, edit vocab meaning with card line, vocab without meaning) | iOS (physical) | 1.15.0 | pass: exercise created, description and card line follow the edited meaning, no card line without a meaning; also checked on macOS | 2026-11-17 |

## Ambiguous links (spec 005, #46)

Checks the live tests cannot drive or judge ([docs/live-testing.md](../../docs/live-testing.md#manual-checks-for-ambiguous-links)).
Not part of the traceability gate (no `AC` column); fill in Result (`pass: …` / `fail: …`) and Date as for the rows above.

| Check | Procedure | Device | Obsidian | Result | Date |
|-------|-----------|--------|----------|--------|------|
| IME composition | Compose Japanese with the system IME on a line, hover a word with several targets: no strip while composing, the strip after the commit | macOS, Japanese IME | | open | |
| Popout window | Move the diary note to a popout: hover shows the strip, entry hover previews, entry and word clicks open, right-click shows the menu | macOS | | open | |
| Strip placement in a popout | In the popout: strip above the word, below it when the word is at the top of the view, inside the popout's edges | macOS | | open | |
| Shift+F10 / Menu key | Reading view, Tab to the word, Shift+F10 and the Menu key: the target menu opens at the word. Chromium never opens a keyboard context menu for Shift+F10 on macOS, so test this on Windows or Linux | Windows or Linux | | open | |
| Focus after a menu item | Right-click the word, choose entry 2: the note opens and typing goes to it, not to the old editor | macOS | | open | |
| Hover colour | Hover the double-underlined word in the default theme, light and dark: the hover colour matches Obsidian's links | macOS | | open | |
| Long-press (T5.2) | Long-press shows the strip and opens neither the link nor Obsidian's menu; tap opens the primary; tap on an entry opens it; tap outside or scroll closes the strip; target order reorders by touch | iOS (physical) | | open | |
| Long-press (T5.2) | Same as above | Android (physical) | | open | |

## Timing (indicators, not gates)

| Measurement | Procedure | Device | Obsidian | Value | Date |
|-------------|-----------|--------|----------|-------|------|
| KPI vocab with kanji | checklist.md E: 10 notes incl. review, target ≤ 30 s each (average / slowest) | macOS | | | |
| Phone feel | checklist.md E: index after start, scrolling a long linked note | iOS | | | |
