# Specification: 002-sr-note-review

## Status

| Field | Value |
|-------|-------|
| **Created** | 2026-11-20 |
| **Current Phase** | Implemented |
| **Decomposition tier** | Incremental |
| **Model tier** | hard |
| **Last Updated** | 2026-11-21 |

## Documents

| Document | Status | Notes |
|----------|--------|-------|
| requirements.md | completed | v1.0, 21 ACs (RV-1.1…RV-5.2), approved 2026-11-20 |
| solution.md | completed | v1.0, ADR-1…5 confirmed 2026-11-20 |
| plan/ | completed | 4 phases, 14 tasks (5 parallel); README AC map |

**Status values**: `pending` | `in_progress` | `completed` | `skipped`

**Decomposition tier**: `Direct` (no plan) | `Incremental` (phase plan). Set by the classifier at the decomposition step and confirmed by the user; leave the placeholder until then. Read back by `spec.py --read`, which treats anything it does not recognise as absent.

**Model tier**: `routine` | `hard` | `frontier`. The classifier recommends it at the decomposition step and the user confirms it; leave the placeholder until then. `spec.py --read` treats anything it does not recognise as absent.

## Decisions Log

| Date | Decision | Rationale |
|------|----------|-----------|
| 2026-11-20 | Spec created for GitHub issue #16 (Spaced Repetition note review); start with PRD, Standard research mode | User choice |
| 2026-11-20 | The review tag is added automatically when a note is created, if reviews are enabled in Manabi (per kind, as proposed in #16); adding or removing it on an existing note is left to Spaced Repetition's own command | User decision; the command part is superseded below (SR has no such command) |
| 2026-11-20 | Same pattern as the flashcard tag (`ankikaado`): Manabi has its own review-tag setting, default `fukushuu`; with `flashcards.followSr` it follows Spaced Repetition's `tagsToReview` (first tag) | User decision ("so wie Anki … und nehmen fukushuu") |
| 2026-11-20 | Demo vault / `adaptPluginData` keep `tagsToReview` consistent with what the notes carry | From #16 |
| 2026-11-20 | Research: Spaced Repetition 1.15.4 has **no** command that adds the review tag (it only removes it via "Delete note scheduling data"); reviewing an untagged note shows "Please tag the note appropriately…" | Source at tag 1.15.4 (`data-manager.ts` `saveNoteReviewResponse`, `command-manager.ts`) contradicts the earlier assumption |
| 2026-11-20 | Manabi gets its own command that toggles the review tag on the active Manabi note | User choice after the research finding |
| 2026-11-20 | Kinds with the review tag on create: vocab, kanji, grammar and own notes, each switchable; the review tag is derived from the note's kind tag under the review root (`fukushuu/…`, e.g. `manabi/vocab/noun` → `fukushuu/vocab/noun`) | User: "die tags leiten wir automatisch ab und packen die dann unter #fukushuu/"; the exact mapping (mirroring the kind tag path) is an interpretation, to confirm in the PRD. SR matches subtags into the `#fukushuu` deck |
| 2026-11-20 | Reviews on by default | User choice (like flashcards) |
| 2026-11-20 | Acceptance criteria numbered `RV-N.k` | The traceability gate counts `AC-N.k` in test titles against spec 001; colliding ids would fake its coverage |
| 2026-11-20 | Derivation confirmed: full kind tag path (`fukushuu/vocab/noun`); plus one chapter review tag per chapter (`fukushuu/chapter/<code>`) so a single chapter can be reviewed as its own SR deck | User: "1 aber können wir auch die kapitel als tag mitnehmen? so kann man dann direkt nur das kapitel x machen" |
| 2026-11-20 | PRD approved; continue to SDD | User |
| 2026-11-20 | SDD ADR-1…5 confirmed as proposed (one rule over the final tag list; `reviews` section; one Follow Spaced Repetition switch; root = tag root refused; toggle removes all under the root, edit re-aligns only existing review tags) | User |
| 2026-11-20 | Decomposition tier: Incremental | Classifier recommended Incremental (4 Must-Have features, 21 ACs, 3 new components: core/review, ReviewTagToggle, settings definitions reviews). Accepted. |
| 2026-11-20 | Model tier: hard | Classifier recommended hard (novel_pattern=true: nested per-kind settings record; high_risks=1; adr_count=5). Accepted. |
| 2026-11-20 | Plan: 4 phases (core + mockup, services + command, settings UI, demo + docs + host check); mockup approval gates Phase 3 | xdd-plan; plan-discovery agents skipped, sequencing follows directly from the SDD |
| 2026-11-20 | Phase 1 drift check: 0 FAIL, 5 WARN; fixed in e17df2b (Manabi's stored review tag validated with fallback to the default; mockup state "Reviews, tag clash"; configuration.md wording); SDD reviewRoot pseudocode updated (at or under the tag root; other invalid SR entries fall back silently) | Drift report |
| 2026-11-20 | The "## Reviews" table in docs/configuration.md landed in T1.2 (not T3.2) | Forced by test/docs/configuration.test.ts (every stored leaf documented); T3.2 only updates it and the Follow Spaced Repetition row |
| 2026-11-20 | Settings mockup (states General, Spaced Repetition missing, Reviews, Reviews tag clash) approved | User; unblocks Phase 3 (CON-6) |
| 2026-11-20 | Edge case: when no valid review root exists (Manabi's tag root is itself the default `fukushuu`), Manabi writes no review tags and the settings say why; `ReviewRoot` gets a "no root" case | User choice |
| 2026-11-20 | Phase 1 completed (T1.1–T1.5); suite 3982 passed, 0 failing (baseline 0) | Phase checkpoint |
| 2026-11-20 | Phase 2 completed (T2.1–T2.4); suite 4036 passed, 0 failing; drift: 0 FAIL, SDD updated (ReviewRoot union, edit keeps matching review tags in place for AC-11.4, book/chapter untouched, re-align while disabled, toggle data sources and no-root notice) | Phase checkpoint |
| 2026-11-20 | Found outside scope: editing a chapter note fails with path-invalid (chapter_no is create-only and not read back on open) | Filed as #18 |
| 2026-11-21 | Phase 3 completed (T3.1–T3.3, 737457b, 03a5c54, 21ff1eb); suite 4063 passed, 0 failing; wording not covered by the mockup approved by the user (no-root help line, "under Manabi's tag root" collision, five RV-2.4 messages); an SR entry invalid for other reasons falls back without an extra reason (accepted, no new wording) | Phase checkpoint, user approval |
| 2026-11-21 | PR #17 merged before Phase 4; feat/002 rebased on main | User choice (Phase 4 and PR #17 both change scripts/demo-vault/config.ts) |
| 2026-11-21 | Phase 4 completed (T4.1 13d84b4, T4.2 6b723c5 + 8bcc9f5, T4.3 d89e385 + ef55611); suite 4099 passed, 0 failing; demo build deterministic (review-tagged: vocab 110, grammar 8, note 5; tagsToReview #fukushuu); final validation: all 21 RV ids implemented and tested, CON-1/5/7 and Won't Have hold | Phase checkpoint, final validation |
| 2026-11-21 | Open host checks (macOS, real Obsidian + Spaced Repetition 1.15.4): demo:open, note appears as New after a sync, chapter deck, Toggle review tag keeps sr-*; npm run test:live for the settings search | Cannot run in the container |
| 2026-11-21 | Design consequence made explicit in the README: with Follow Spaced Repetition on (default) and a fresh SR (`#review`), the review root is `review`, not `fukushuu` | Spec review of T4.2 |
| 2026-11-21 | Implementation complete | PR #19 (feat/002-sr-note-review, not merged; closes #16); 4 phases, 4099 tests; host checks listed in the PR before merge |
| 2026-11-20 | Research: standard mode, three perspectives (technical, integration with Spaced Repetition, UX/settings) | Security and performance not material: a tag on create, no I/O beyond the existing create path |

## Context

GitHub issue #16: Manabi integrates only Spaced Repetition's flashcards (`flashcardTags`, separators via
`src/adapters/SrSettings.ts`). SR's note review selects notes by `settings.tagsToReview` (default `#review`);
Manabi never writes that tag, so SR's review queue stays empty in a Manabi vault (seen in the migrated author
vault: `tagsToReview` was `#fukushuu`, no note had it; the demo adapter reset it to `#review`).

Branch: `feat/002-sr-note-review` (from `main` `b4c4cd7`). Related: PR #17 (demo vault, Notebook Navigator).

---
*This file is managed by the xdd-meta skill.*
