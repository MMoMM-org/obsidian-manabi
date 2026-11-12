# Manual test results

Device-only acceptance criteria (SDD ADR-14): AC-18.1, AC-18.3 and AC-18.4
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
| AC-18.1 | In every form field, compose Japanese with the system IME and press Enter to confirm a candidate; the form must not submit | iOS (physical) | | | |
| AC-18.1 | Same as above | Android, Gboard (physical) | | | |
| AC-18.3 | Open each form with the on-screen keyboard up; Create and Cancel stay visible, optional fields are collapsed, touch targets are at least 44 px | iOS (physical) | | | |
| AC-18.3 | Same as above | Android (physical) | | | |
| AC-18.4 | Run every feature (create each note type, side panel, views, settings) on mobile | iOS and Android (physical) | | | |
