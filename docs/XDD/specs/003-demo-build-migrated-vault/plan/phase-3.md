---
title: "Phase 3: Plugins, docs and the real rebuild"
status: completed
version: "1.0"
phase: 3
---

# Phase 3: Plugins, docs and the real rebuild

## Phase Context

**GATE**: Read all referenced files before starting this phase.

**Specification References**:
- `[ref: SDD/Architecture Decisions; lines: 424-487]` (ADR-6)
- `[ref: SDD/Acceptance Criteria; lines: 496-526]`
- `[ref: SDD/Quality Requirements; lines: 488-495]`
- `scripts/demo-vault/config.ts` (`PLUGINS`, `SNIPPETS`, `FORBIDDEN_ID` and `adaptIconic` (both removed by T3.1), `assertSafeIds`), `scripts/demo-vault/notices.ts`, `scripts/demo-vault/licenses/`, `scripts/demo-vault/vault.ts` (`SNIPPET_PURPOSE`, `readmeText`), `README.md` ("Demo vault"), `scripts/README.md`, `test/scripts/demo-vault/{config,notices,safefs}.test.ts`

**Key Decisions**:
- ADR-6 (plugins, `NEVER_SHIP`)

**Dependencies**:
- Phase 2. T3.1 and T3.2 run in parallel (different files: T3.1 code and generated texts, T3.2 hand-written docs); T3.3 needs both.

---

## Tasks

Removes the dropped plugins, documents the copy build, and rebuilds `manabi-demo/` from the study vault.

- [x] **T3.1 Iconic and Supercharged Links removed; `NEVER_SHIP`** `[activity: backend-service]` `[parallel: true]`

  1. Prime: every reference listed in the privacy research (config, notices, licences, vault.ts, tests) `[ref: SDD/Architecture Decisions; lines: 424-487]`
  2. Test: `config.test.ts` — DB-6.2 `PLUGINS` and `SNIPPETS` contain none of `iconic`, `supercharged-links-obsidian`, `supercharged-links-gen`; `assertSafeIds` throws for every `NEVER_SHIP` id (translate, iconic, supercharged-links-obsidian, folder-notes, custom-sort, virtual-linker); `allowlistedPaths()` has no path of them; `notices.test.ts` every allowlisted id has a licence and no licence entry is left for a removed one; DB-6.1 the golden build's `community-plugins.json` and notices have neither plugin; `safefs.test.ts` uses another symlink name
  3. Implement: remove the entries, `adaptIconic`, the licence entries and files, `SNIPPET_PURPOSE` of the snippet; `NEVER_SHIP` replaces `FORBIDDEN_ID`
  4. Validate: `npm test`, lint, typecheck; regenerate the golden fixture if its output changes
  5. Success: `[ref: PRD/DB-6.1, DB-6.2]`; `[ref: SDD/ADR-6]`

- [x] **T3.2 Docs describe the copy build and the shipped plugins** `[activity: documentation]` `[parallel: true]`

  1. Prime: `scripts/README.md` sections "The old format", "Mapping", "Decisions", "Reuse by the migration"; root `README.md` "Demo vault"; `docs/ai/memory/domain.md` and `tools.md` demo entries
  2. Test: doc tests pass (`test/docs/*`); a doc test asserts the root README's demo plugin list equals the shipped plugin names (DB-6.3)
  3. Implement: `scripts/README.md` describes selection by `manabi/demo`, the removals, the strict check, the content scan and the refusal output; old-format sections removed; root README demo section lists only shipped plugins; memory entries updated
  4. Validate: `npm test`
  5. Success: the maintainer can refresh the demo from `scripts/README.md` alone `[ref: PRD/DB-6.3, DB-7.1]`

- [x] **T3.3 Rebuild `manabi-demo/` from the study vault and final validation** `[activity: validate]`

  - `npm run vendor` (network) and `npm run demo:build` from the default source. DB-7.2: the build succeeds and writes the 136 selected notes plus the repo-provided notes; DB-5.2: zero content-scan findings on the real notes (any false positive is fixed in `scan.ts` with a test, not by an exception list). Review the `manabi-demo/` diff: notes now from the migrated vault (new format details, removals as specified), Iconic and Supercharged Links gone. Build twice: no diff (DB-8.1).
  - `npm run build && npm test && npm run lint && npm run typecheck`.
  - Every DB criterion has a passing test titled `DB-N.k` (grep), except DB-5.2 and DB-7.2, which are verified by the real rebuild above and recorded in the spec README; spec 001 traceability still strict and green.
  - Host (user's machine, optional): `npm run demo:open` and look at a vocab note, a chapter and Notebook Navigator.
