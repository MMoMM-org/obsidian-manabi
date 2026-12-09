---
title: "Phase 4: Settings section, command and redraw wiring"
status: in_progress
version: "1.0"
phase: 4
---

# Phase 4: Settings section, command and redraw wiring

## Phase Context

**GATE**: Read all referenced files before starting this phase.

**Specification References**:
- `[ref: SDD/User Interface & UX; lines: 612-642]` (section layout, disabled states, legend)
- `[ref: SDD/Runtime View; lines: 529-591]` (settings change / command flow; colour control with null)
- `[ref: SDD/Internal API Changes; lines: 353-406]` (command)
- Code: `src/ui/settings/definitions/linking.ts`, `src/ui/settings/SettingsTab.ts` (`getControlValue` / `setControlValue`), `src/composition.ts` (`displayKey`, `settingsChanged`), `src/ui/commands.ts`, `node_modules/obsidian/obsidian.d.ts` (`SettingColorControl`, `extraButtons`)

**Key Decisions**:
- ADR-2: word type settings are display options → `displayKey` → `refreshDisplay`, no rebuild.
- Section on the Linking page, disabled while linking is off; per-type rows disabled while the main toggle is off.

**Dependencies**:
- T2.2 (settings model) and T1.2 (approved mockup). T4.1 also needs T3.1 (`refreshDisplay` compares word types).

---

## Tasks

Gives users control over word type colours and makes every change redraw open notes.

- [ ] **T4.1 Redraw wiring and toggle command** `[activity: backend-api]`

  1. Prime: `settingsChanged`, `displayKey`, command registration and how commands save settings
  2. Test: `test/composition.linker.test.ts` — changing `linker.wordTypes` (main, type, colour) calls `refreshDisplay` and not `reconfigure`; `test/ui/commands.test.ts` — command `toggle-word-type-colours` named "Toggle word type colours" flips `linker.wordTypes.enabled`, saves, calls `settingsChanged`; running it twice restores the state
  3. Implement: `displayKey` includes `wordTypes`; register the command
  4. Validate: unit tests pass; lint; build
  5. Success: command toggles and persists; settings changes redraw without rebuild `[ref: PRD/AC-3.4, 3.6, 3.7, 6.1]` `[ref: SDD/SDD-11, SDD-16]`

- [ ] **T4.2 "Word type colours" settings section** `[activity: frontend-ui]`

  1. Prime: Linking page items, disabled pattern of "Numbered targets", `SettingColorControl`, extra buttons; approved mockup states `linking-page-word-types*`
  2. Test: `test/ui/settings/SettingsTab.linking.test.ts` — section present below "Numbered targets" with main toggle (`linker.wordTypes.enabled`), legend, and per type toggle (`linker.wordTypes.<type>.enabled`) and colour control (`linker.wordTypes.<type>.color`) with reset; whole section disabled while linking is off; per-type rows disabled while main is off and their values kept; colour control shows the computed theme colour while the stored value is null and does not write it on render; reset writes null; picking a colour writes the hex value; labels in sentence case
  3. Implement: section items in `linking.ts`; null-colour display and reset in the control value path (`getControlValue` / `setControlValue` or the item's own handlers); legend spans with `data-mnb-word-type` inside a container with class `mnb-word-type-legend`; narrow the legend selectors in `styles.css` (and `test/styles/wordTypeStyles.test.ts`) from `span[data-mnb-word-type…]` to `.mnb-word-type-legend span[data-mnb-word-type…]` (Phase 3 drift check, user decision)
  4. Validate: unit tests pass; lint; build; matches the approved mockup
  5. Success: users can switch and recolour word types `[ref: PRD/AC-3.3, 3.5, 3.6, 3.7, 3.8]` `[ref: SDD/SDD-10, SDD-11, SDD-12]`

- [ ] **T4.3 Phase Validation** `[activity: validate]`

  - Run all Phase 4 tests, `npm run lint`, `npm run build`. Verify against SDD User Interface & UX and the approved mockup.
