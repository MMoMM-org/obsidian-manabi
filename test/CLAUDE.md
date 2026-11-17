# test/ — Test Area Rules

## Naming
- File: `<module>.test.ts` — mirror `src/` structure.
- Function/describe: `describe('<unit>', () => { it('<behaviour>', ...) })`.

## Coverage expectations
- All public interfaces must have tests.
- Happy path + at least one error path per function.

## Test data
- Use fixtures/factories, not hardcoded production-like data.
- Isolate: each test creates its own data; don't share mutable state.
- `__mocks__/obsidian.ts` ships factories (`createMockTFile`,
  `createMockCachedMetadata`); add more there rather than inline.

## Perf budgets
- `test/perf/budget.ts` `expectBudget(label, value, limit, unit)`: logs OK/MISS, warns on a miss, fails only with `PERF_STRICT=1`. Keep correctness checks as hard `expect`s.

## Obsidian mock (behavioural fake, SDD ADR-14)
- `__mocks__/obsidian.ts` re-exports `__mocks__/obsidian/*.ts`; test against real
  semantics, never `vi.fn` stubs of Obsidian or of core/kinds/index.
- `helpers/makeApp.ts` — `makeApp({ files, layoutReady, plugins })`: one App whose
  FakeVault, MetadataCache, FileManager and Workspace share state; fake translate /
  Spaced Repetition / Virtual Linker. `app._simulateStartup()` replays startup.
- `metadataCache._withhold(path)` / `_release(path)` — a not-yet-indexed note:
  `getFileCache` returns null until release, which fires `changed`.
- `helpers/fakeVault.ts` — create/createFolder throw on existing paths, atomic
  `process`, `failNext(op, err?, { skip })` (fails the call after `skip` successful ones), `writeLog`, `seed()` (silent), exact path lookup.
- `setNormalizePathNfc(false)` emulates the NFD regression; `helpers/makeVault.ts`
  generates (NFD) vaults — never commit NFD names.
- `helpers/ime.ts` / `helpers/formHarness.ts` — IME sequences (chromium, safari,
  ios, android) and a mounted form container with `typeIme`.
- Setting + UI primitives fire real DOM events (`inputEl`, `toggleEl`,
  `buttonEl`, `selectEl`); `openSettingTab(tab)` renders declarative definitions.
- Guards (`helpers/guards.ts`, `setup/guards.ts`): `requestUrl`/`fetch` calls and
  throwing event listeners fail the test even if swallowed; consume intended ones
  with `takeGuardViolations()`.
- Static guards (`helpers/staticGuards.ts`, `guards.test.ts`): text scan of `src/`
  and of a fresh production bundle (built from `pluginBuildOptions` in
  `esbuild.shared.mjs`) plus the matching ESLint rules. A new doc URL in the
  bundle must be added to `BUNDLE_URL_ALLOWLIST` explicitly.
- Reset is automatic after each jsdom test (Platform, NFC switch, Notice log).
- Lifecycle cleanup: `_runCleanup()` on any Component/Plugin runs the unload path.
- Whole plugin: `helpers/pluginEnv.ts` `loadPlugin({ stored, files, layoutReady })` calls `load()` (not `onload()`: children added after onload's first `await` only load when the plugin is loaded), `footprint(app)` counts registrations/listeners, `trackTimers()` counts live timeouts and intervals.

## Test vault (`test/Manabi-Test/`)
- Open this folder as a vault in Obsidian for live manual testing.
- Hot-reload (pjeby/hot-reload v0.3.0) is preinstalled — `npm run dev` keeps
  the plugin live-reloading on rebuild.
- The plugin folder under `.obsidian/plugins/manabi/` is **deployed by
  esbuild** on every build (copied, not symlinked) with a dev-stamped manifest
  and a `.hotreload` marker. Do NOT edit those files or symlink them by hand —
  the build owns them and they are gitignored.

## Live tests
- See `docs/live-testing.md` (when present) for vault-backed test setup.
- Live tests live under `test/live/` and run via `npm run test:live`.

## Traceability gate
- `traceability.test.ts` maps every PRD AC (`AC-N.k`) to an `it`/`test`/`describe`
  title naming the id; the manual ACs (`MANUAL_ACS`: 18.1, 18.3, 18.4) count only
  through `manual/results.md` (every device row recorded, latest per device `pass`).
  Strict by default since T7.7 (`STRICT_BY_DEFAULT` in `traceability/lib.ts`): `npm test`
  fails on uncovered ACs, ids in titles the PRD does not define, and unrecorded or
  failing manual device rows; `TRACEABILITY_STRICT=0` prints the report only.
- The title must be a string literal passed directly to the call (modifiers,
  `.each(...)` and tagged-template tables are fine); titles from variables,
  comments and strings inside test bodies are not counted.
