---
title: "Phase 1: Foundation and tooling"
status: in_progress
version: "1.0"
phase: 1
---

# Phase 1: Foundation and tooling

## Phase Context

**GATE**: Read all referenced files before starting this phase.

**Specification References**:
- `[ref: SDD/Deployment View]` dependencies, versions, manifest
- `[ref: SDD/Directory Map]` test layout, config files to modify
- `[ref: SDD/ADR-13]` zero-network enforcement; `[ref: SDD/ADR-14]` test strategy
- `[ref: SDD/Risks and Technical Debt/Known Technical Issues]`
- `[ref: SDD/Cross-Cutting Concepts/System-Wide Patterns]` security rules

**Key Decisions**:
- ADR-10: minAppVersion 1.13.1, declarative settings only.
- ADR-13: only `src/adapters/PluginShim.ts` may reference `app.plugins`; Manabi makes no network calls.
- ADR-14: services/UI are tested against a behavioural fake, not `vi.fn` stubs.

**Dependencies**:
- None (first phase). Branch from `main` after the spec PR.

---

## Tasks

Establishes a build, test and lint foundation on which every later task can run TDD, including `.md` template imports, a behavioural Obsidian fake and static guards for privacy, security and mobile.

- [x] **T1.1 Dependencies, build and manifest** `[activity: build-platform]`

  1. Prime: `[ref: SDD/Deployment View]`; `[ref: SDD/Implementation Gotchas]` (charset utf8); current `esbuild.config.mjs`, `manifest.json`, `package.json`, `versions.json`
  2. Test: a build smoke test asserts `build/main.js` contains a literal Japanese string from a bundled `.md` fixture (not `\u` escapes); `manifest.json` minAppVersion is `1.13.1`; `version-bump.mjs` writes `manifest.minAppVersion` into `versions.json` (no hand-edited entry)
  3. Implement: add `wanakana@5.3.1` (exact, dependency), devDeps `obsidian@1.14.4` (exact), `@codemirror/language`, `@lezer/common`, `yaml`, `fast-check`, `@vitest/coverage-v8` (3.2.x), `@stryker-mutator/core`, `@stryker-mutator/vitest-runner`; scripts `test:mutation`, `test:perf`; `typecheck` also runs `tsc -p tsconfig.test.json --noEmit`; `lint` with `--max-warnings 0`; peer `obsidian >=1.13.1`; esbuild `loader[".md"] = "text"`, `charset: "utf8"`; `declare module "*.md"` in `src/types/assets.d.ts`; local `declare module "wanakana"` only if the package ships no types
  4. Validate: `npm run build`, `npm run typecheck`, `npm run lint` green
  - Deviation (2026-11-07): `lint --max-warnings 0` failed on the scaffold `display()` settings tab and obsidianmd rules may not be suppressed (inline disable forbidden by the plugin config, config override blocked by the repo hook), so the scaffold tab moves to a minimal `getSettingDefinitions()` here; T5.6 extends it.
  5. Success: bundled templates keep Japanese text unescaped `[ref: SDD/Implementation Gotchas]`; manifest targets 1.13.1 `[ref: SDD/ADR-10]`

- [x] **T1.2 Test runner configuration** `[activity: test-strategy]`

  1. Prime: `[ref: SDD/ADR-14]`; `[ref: SDD/Quality Requirements/Test gates]`; `vitest.config.ts`, `vitest.live.config.ts`
  2. Test: a test importing `src/assets/templates/*.md` receives the file text; a `test/core/**` test runs in the node environment, a `test/ui/**` test in jsdom
  3. Implement: `md-as-text` transform plugin in `vitest.config.ts`; vitest `projects` split with `extends: true` so every project keeps the `obsidian` alias and the `test/live/**` exclude (pure = node: `test/core`, `test/kinds`; rest = jsdom; `test/perf` only via `test:perf`); per-glob coverage thresholds from the SDD; `stryker.config.mjs` for `src/core` and `src/kinds`; convert `src/main.ts` imports to relative paths (vitest does not resolve `baseUrl`)
  4. Validate: `npm test`, `npm run test:coverage` and `npm run test:mutation` (on an empty core) run; existing tests still pass
  5. Success: `.md` imports work in tests `[ref: SDD/Known Technical Issues]`; coverage thresholds configured per glob `[ref: SDD/Quality Requirements]`

- [x] **T1.3 Behavioural Obsidian fake** `[activity: test-strategy]`

  1. Prime: `[ref: SDD/ADR-14]`; `test/__mocks__/obsidian.ts`; `test/CLAUDE.md`; `[ref: research.md/§6.1 Mock additions]`
  2. Test: `Events` dispatch/offref; `Component` load/unload/addChild/register* cleanup; FakeVault `create`/`createFolder` throw on existing paths, `process` atomic, `failNext()` injection, events on create/modify/delete/rename; MetadataCache `getFileCache` parses frontmatter, fires `changed`/`deleted`/`resolved`; `fileManager.processFrontMatter`/`trashFile`/`renameFile`/`generateMarkdownLink`; workspace `onLayoutReady`, `getLeaf`, `ensureSideLeaf`, `getActiveFile`, `requestSaveLayout`, `updateOptions`; `ItemView`, `WorkspaceLeaf` view state; `MarkdownRenderChild`, `registerMarkdownCodeBlockProcessor` recording; `PluginSettingTab.getSettingDefinitions/update/refreshDomState/get/setControlValue`; `Scope`, `Keymap.isModEvent`, writable `Platform`; `requestUrl` spy that fails the test when called; `app.plugins` registry with fake translate / SR / virtual-linker
  3. Implement: extend `test/__mocks__/obsidian.ts`; add `test/helpers/fakeVault.ts`, `makeApp.ts`, `formHarness.ts`, `ime.ts` (composition event sequences for Chromium, Safari/iOS, Android), `makeVault.ts` (seeded generator, NFD option)
  4. Validate: helper self-tests pass; `test/settings/HeaderSection.test.ts` still passes
  5. Success: services can be tested against real event and write semantics `[ref: SDD/ADR-14]`; NFD fixtures are generated, never committed `[ref: SDD/Implementation Gotchas]`

- [x] **T1.4 Static guards and privacy statement** `[activity: security-assessment]`

  1. Prime: `[ref: SDD/ADR-13]`; `[ref: SDD/System-Wide Patterns]` (security, unicode); `eslint.config.mts`; `PRIVACY.md`
  2. Test: `test/guards.test.ts` fails when `src/` contains `innerHTML`, `outerHTML`, `insertAdjacentHTML`, `fetch(`, `XMLHttpRequest`, `WebSocket`, `requestUrl`, a regex lookbehind, a Node built-in import, an `obsidian` import under `src/core/`, or `app.plugins` outside `src/adapters/PluginShim.ts`; bundle scan of `build/main.js` finds no network API identifiers (allowlist: licence/doc URLs)
  3. Implement: eslint `no-restricted-globals`, `no-restricted-properties`, `no-restricted-imports` (per-folder override for `src/core`), `no-restricted-syntax` for `app.plugins`; `test/guards.test.ts`; PRIVACY.md: no hosts contacted, Translate delegation, statement that any future network feature requires an ADR
  4. Validate: lint and guard test green on the scaffold
  5. Success: zero network APIs in source and bundle `[ref: PRD/AC-8.4]`; no Node APIs or lookbehind `[ref: PRD/AC-18.4]`

- [x] **T1.5 Traceability gate** `[activity: test-strategy]`

  1. Prime: `[ref: SDD/ADR-14]`; `[ref: SDD/Acceptance Criteria]`
  2. Test: parser extracts 113 ids `AC-N.k` from `requirements.md`; collector finds ids in `it(...)`/`describe(...)` titles under `test/` and in `test/manual/results.md`; report lists uncovered ids
  3. Implement: `test/traceability.test.ts` (report mode by default; strict when `TRACEABILITY_STRICT=1`, made default in T7.6); `test/manual/results.md` skeleton with the manual ACs (18.1, 18.3, 18.4)
  4. Validate: test runs and prints the uncovered ACs (at the end of Phase 1: 2/113 covered, AC-8.4 and AC-18.4 via T1.4 titles)
  5. Success: every AC will be traceable to a test or manual record `[ref: SDD/Quality Requirements/Test gates]`

- [ ] **T1.6 Phase Validation** `[activity: validate]`

  - Run `npm test`, `npm run lint`, `npm run typecheck`, `npm run build`. Verify deps and versions match SDD Deployment View. Commit.
