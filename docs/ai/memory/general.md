# General Memory

- Result shape in core: `{ ok: true; value } | { ok: false; reason }` for expected failures; throw only for caller bugs (e.g. multi-line card line).
- Side effects and policies are injected ports, never imported: `schedule` (form-store timers; view passes window-bound timers, tests a fake), `classify` (index store), property `rules` (template engine), `yaml`.
- `src/core` imports neither `obsidian` nor `kinds/`, `services/`, `ui/`, `adapters/` (lint-enforced).
- In-note views (`src/ui/views/`): one `BlockDef { language, render, affects?, watch? }` per `manabi-*` block in `CODE_BLOCKS`; `ManabiBlockChild` owns the index subscription, a per-render `scope` Component (listeners, rendered markdown) and the error boundary. Invalid note data throws `ViewDataError` (message = reason shown in the block). Buttons call the injected `ViewActions` (`createFormActions`).
- Home and side panel (T5.5): `manabi-home` is a `BlockDef` (re-renders via `HomeServices.onInitStateChange`); `SidePanelView` is an ItemView with its own render scope and a delegated `a.internal-link` click handler (links outside rendered markdown are not handled by Obsidian). Place, neighbours and related notes are pure in `core/place.ts`.
- Direct index subscribers pass an `IndexFilter`, not `{}`: `{ kinds: [...KIND_IDS] }` is "any Manabi note" (the store matches the old or new summary; mtime alone is never published).
- Tag codes: read `<root>/<segment>/<code>` with `schema.tagCode` (tag-key normalised, a bare prefix has no code); never re-match tag prefixes by hand (a raw copy in the overview disagreed with the panel's place).
- Replies to the manabi-privat session go as dated files into the gitignored `manabi-privat/` folder of this repo (user, 2026-11-20); its own handoffs to us are in `../manabi-privat/obsidian-manabi/` (read-only mount).
