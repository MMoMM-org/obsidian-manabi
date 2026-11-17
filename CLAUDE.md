# Manabi (obsidian-manabi)

Structured Japanese study notes for vocabulary, kanji, grammar and textbook chapters, with romaji, translations and flashcards.

@~/Kouzou/standards/general.md

## Project Context
Standalone community plugin (not a MiYo repo — no handoff mesh).
Source vault mirror: ../manabi-privat (private; `vault/` + `sync.sh`).
Spec: docs/XDD/specs/001-manabi-core/ — read before implementing.

## Memory & Context
@docs/ai/memory/memory.md

## Routing Rules
- Repo conventions/style → docs/ai/memory/general.md
- Tool/CI/build knowledge → docs/ai/memory/tools.md
- Domain/business rules → docs/ai/memory/domain.md
- Architectural decisions → docs/ai/memory/decisions.md
- Current focus/blockers → docs/ai/memory/context.md
- Bugs/fixes → docs/ai/memory/troubleshooting.md

## Build Commands
```bash
npm run build        # TypeScript check + esbuild production build
npm test             # vitest unit tests
npm run lint         # eslint with obsidianmd rules
npm run dev          # esbuild watch mode (development)
npm run test:watch   # vitest watch mode
npm run test:coverage # vitest with v8 coverage
```

## Rules
- More than 2 files: short plan in chat; features via `/xdd`. No self-started Plan Mode (see `~/Kouzou/standards/general.md`)
- Commit after every completed task
- Notes from the private vault reach `manabi-demo/` only via `scripts/build-demo-vault` (`npm run demo:build`) — never copy by hand
