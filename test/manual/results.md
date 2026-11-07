# Manual test results

Device-only acceptance criteria (SDD ADR-14). The traceability gate
(`test/traceability.test.ts`) counts a row as covered only when **Result**
starts with `pass` or `fail` and **Date** is an ISO date (`YYYY-MM-DD`).
A recorded `fail` counts as recorded for the gate but blocks the release
checklist until a later `pass` row supersedes it. Add one row per device and
release; keep earlier rows as history.

| AC | Procedure | Device | Obsidian | Result | Date |
|----|-----------|--------|----------|--------|------|
| AC-18.1 | In every form field, compose Japanese with the system IME and press Enter to confirm a candidate; the form must not submit | iOS (physical) | | | |
| AC-18.1 | Same as above | Android, Gboard (physical) | | | |
| AC-18.3 | Open each form with the on-screen keyboard up; Create and Cancel stay visible, optional fields are collapsed, touch targets are at least 44 px | iOS (physical) | | | |
| AC-18.3 | Same as above | Android (physical) | | | |
| AC-18.4 | Run every feature (create each note type, side panel, views, settings) on mobile | iOS and Android (physical) | | | |
