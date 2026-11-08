# Domain Memory

## Note schema (2026-11-07, ADR-11)
- Source of truth: `docs/XDD/specs/001-manabi-core/solution.md` → "Data Storage Changes". Do not restate it here.
- Notes are identified by **kind tags under the configurable tag root** (default `manabi`), never by folder.
- The old vault schema (`nihongo/`, `gakushuu/`, `goishuu/`, `Nihongo*` properties) is **not** read by the plugin; the one-off migration script in manabi-privat maps it.

## Phase 2 domain decisions (2026-11-08)
- Details: spec README Decisions Log (2026-11-08 rows) and the SDD. Pointers only:
- Romaji: input NFKC-folded (matching keys stay NFC only); `{ok:false}` → romaji left empty, no error; kana assist = wanakana IME mode, ん before a vowel needs `nn`.
- 々/〻 are not kanji. Book-code family: Latin letters + digits only, fallback `Bk`; collection fallback `collection`.
- Last chapter = newest study note **with** a chapter tag (AC-14.1 refinement).
- Sentence reading line: fixed icon あ; `Settings.icons` has no reading entry.
- Template status: no manifest entry → modified, unless file hash = bundled hash (adopt as default).
- Keyboard: plain Enter → next field; only Cmd/Ctrl+Enter or the Create button submits.
