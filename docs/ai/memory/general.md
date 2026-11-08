# General Memory

- Result shape in core: `{ ok: true; value } | { ok: false; reason }` for expected failures; throw only for caller bugs (e.g. multi-line card line).
- Side effects and policies are injected ports, never imported: `schedule` (form-store timers; view passes window-bound timers, tests a fake), `classify` (index store), property `rules` (template engine), `yaml`.
- `src/core` imports neither `obsidian` nor `kinds/`, `services/`, `ui/`, `adapters/` (lint-enforced).
