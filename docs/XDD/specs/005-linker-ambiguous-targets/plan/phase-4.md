---
title: "Phase 4: Linking settings page"
status: completed
version: "1.0"
phase: 4
---

# Phase 4: Linking settings page

## Phase Context

**GATE**: Read all referenced files before starting this phase.

**Specification References**:
- `[ref: SDD/User Interface & UX, Information Architecture; lines: 598-610]`
- `[ref: SDD/ADR-5; lines: 644-675]`
- `[ref: SDD/Error Handling; lines: 553-561]` (read-only, invalid kindOrder)
- Code: `src/ui/settings/definitions/{linking,templates}.ts`, `src/ui/settings/{SettingsTab,context}.ts`, `node_modules/obsidian/obsidian.d.ts` (`SettingDefinitionPage` :8847, `SettingDefinitionList.onReorder` :8802-8819), `test/ui/settings/SettingsTab.linking.test.ts`, `test/ui/settings/harness.ts`, `test/__mocks__/obsidian/settings.ts` (`openSettingPage` :275)
- Approved mockup states `linking-page`, `linking-page-off`

**Key Decisions**:
- ADR-5: Linking becomes a `type: "page"`; target order is a `list` with `onReorder` (move buttons if drag is not usable on mobile).

**Dependencies**:
- T2.3 (settings model) and Phase 1 approval. Can run in parallel with Phase 3.

---

## Tasks

Delivers the "Linking" settings page holding every linking option, including target order and numbered targets.

- [x] **T4.1 Linking settings page** `[activity: frontend-ui]`

  1. Prime: current `linkingItems`, `excludedFolders`, `doubleLinkingWarning`, `effectiveLinking`; Templates page precedent; `asReadOnly`, `RESTRUCTURING_KEYS`
  2. Test (`SettingsTab.linking.test.ts`): main page shows one "Linking" page entry and none of the linking rows; display value "On" / "Off" / "Off — Virtual Linker"; inside the page (`openSettingPage`): automatic-links toggle, Virtual Linker warning with button (existing tests moved), excluded folders help and list (add/delete as before), "Target order" list with Vocab, Grammar, Kanji in the stored order and `onReorder` saving the new order (e.g. move Kanji to the top → `["kanji","vocab","grammar"]`), "Numbered targets" toggle bound to `linker.numberedTargets`; with automatic links off, target order and numbered targets are disabled; newer-schema data renders the page read-only
  3. Implement: `linkingItems` → one `page` with `displayValue`, items as listed; kind-order list with labels and `onReorder`; disabled predicates; move buttons only if the drag handle is not usable on mobile (decide in T5.2, record as deviation if added)
  4. Validate: `npm test`, lint, build; compare with mockup `linking-page`
  5. Success: `[ref: SDD/AC-4.1, AC-4.2, AC-4.4]` `[ref: PRD/F4]`; kind order configurable `[ref: PRD/F1.4]`

---

## Deviations (accepted 2026-12-03)

Reviewed by spec-compliance and code-quality (e871748).

- `asReadOnly` strips `onReorder`, `onDelete` and `addItem` from every list (also Excluded folders and Sentence line order), not only the Linking page lists — one shared place for AC-4.4.
- Target order has no native disabled state: while links are off it loses `onReorder` (no drag handles) and gets `mnb-settings-disabled` (opacity 0.55); `moveKind` also refuses changes. Only the list is dimmed, not its help row.
- No headed "Linking" group inside the page (the page title says it); Excluded folders keeps its help line above the list (existing decision D3) instead of the mockup's inline-button row.
- The Virtual Linker warning keeps its existing lint-compliant wording ("Both this plugin and the virtual linker plugin add links…") instead of the mockup's "Both Manabi and Virtual Linker…".
- No move buttons; decided in T5.2.
