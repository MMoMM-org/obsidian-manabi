# Domain Memory

## Note schema (2026-11-07, ADR-11)
- Source of truth: `docs/XDD/specs/001-manabi-core/solution.md` → "Data Storage Changes". Do not restate it here.
- Notes are identified by **kind tags under the configurable tag root** (default `manabi`), never by folder.
- The old vault schema (`nihongo/`, `gakushuu/`, `goishuu/`, `Nihongo*` properties) is **not** read by the plugin; the one-off migration script in manabi-privat maps it.
