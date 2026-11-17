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

## Timing (indicators, not gates)

| Measurement | Procedure | Device | Obsidian | Value | Date |
|-------------|-----------|--------|----------|-------|------|
| KPI vocab with kanji | checklist.md E: 10 notes incl. review, target ≤ 30 s each (average / slowest) | macOS | | | |
| Phone feel | checklist.md E: index after start, scrolling a long linked note | iOS | | | |
