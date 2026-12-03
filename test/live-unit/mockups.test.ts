/**
 * Mockup registry and screenshot coverage (plan T7.3, ADR-15): the registry
 * parsed from the approved mockup HTML, the screenshot names, and that every
 * mockup state is either reached by a scenario or listed as unreachable with
 * a reason — never both, never neither.
 */

import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { classify } from "../../src/kinds/registry";
import { parseNote, tagsOf } from "../live/disk";
import { manabiData } from "../live/fixtures";
import { DEVICES, MOCKUP_HTML, THEMES, allStateKeys, parseMockupScreens, parseUnreachableKey, screenshotName, stateKey, tileName, unreachableReason } from "../live/mockups";
import { CAPTURE_FIT, SCENARIOS, TYPE_PICKER_PLACEHOLDER, UNREACHABLE, screenshotVaultFiles } from "../live/screenScenarios";

const screens = parseMockupScreens(readFileSync(MOCKUP_HTML, "utf8"));

describe("parseMockupScreens", () => {
	it("reads every screen of the approved mockup in registry order, with its states and covered criteria", () => {
		expect(screens.map((s) => s.id)).toEqual(["vocab", "edit", "kanji", "other", "book", "sentence", "vnote", "chapter", "bnote", "home", "linker", "panel", "settings", "modals", "notices"]);
		const vocab = screens[0];
		expect(vocab).toMatchObject({ group: "Forms (main-area tab)", name: "New vocab" });
		expect(vocab?.states[0]).toEqual({ id: "empty", label: "Empty", covers: ["AC-2.1", "AC-2.4", "AC-3.1"] });
		expect(vocab?.states.map((s) => s.id)).toEqual(["empty", "kana", "kanji", "ime", "pending", "unavailable", "edited", "duplicate", "invalid", "template", "failed", "index"]);
		expect(screens.find((s) => s.id === "notices")?.states.at(-1)).toEqual({ id: "no-link-at-cursor", label: "No link at cursor", covers: ["005:AC-5.2"] });
	});

	it("parses a minimal registry and rejects HTML without one", () => {
		const html = `<script>
  const SCREENS = [
    { g: "G", id: "a", name: "A", render: x,
      states: [["one", "One", ["AC-1.1"]], ["two-x", "Two", []]], notes: [] },
    { g: "G", id: "b", name: "B", render: y, states: [["s", "S", ["ADR-3"]]], notes: ["x"] },
  ];
</script>`;
		expect(parseMockupScreens(html)).toEqual([
			{ group: "G", id: "a", name: "A", states: [{ id: "one", label: "One", covers: ["AC-1.1"] }, { id: "two-x", label: "Two", covers: [] }] },
			{ group: "G", id: "b", name: "B", states: [{ id: "s", label: "S", covers: ["ADR-3"] }] },
		]);
		expect(() => parseMockupScreens("<html></html>")).toThrow(/No `const SCREENS/);
	});
});

describe("screenshotName", () => {
	it("is <screen>-<state>-<device>-<theme>.png", () => {
		expect(screenshotName("vocab", "kanji", "desktop", "light")).toBe("vocab-kanji-desktop-light.png");
		expect(screenshotName("edit", "rename-taken", "mobile", "dark")).toBe("edit-rename-taken-mobile-dark.png");
	});

	it("rejects ids that are not mockup ids", () => {
		expect(() => screenshotName("../x", "a", "desktop", "light")).toThrow(/Not a mockup id/);
		expect(() => screenshotName("vocab", "Kanji Word", "desktop", "light")).toThrow(/Not a mockup id/);
	});

	it("names tiles after the capture: part 1 keeps the name, then -p2, -p3", () => {
		expect(tileName("settings-general-desktop-dark.png", 1)).toBe("settings-general-desktop-dark.png");
		expect(tileName("settings-general-desktop-dark.png", 2)).toBe("settings-general-desktop-dark-p2.png");
		expect(tileName("x-mobile-light.png", 12)).toBe("x-mobile-light-p12.png");
	});

	it("rejects a tile number that is not a positive integer", () => {
		expect(() => tileName("a.png", 0)).toThrow(/Not a tile number/);
		expect(() => tileName("a.png", 1.5)).toThrow(/Not a tile number/);
	});

	it("gives every state, device and theme its own file", () => {
		const names = screens.flatMap((s) => s.states.flatMap((st) => DEVICES.flatMap((d) => THEMES.map((t) => screenshotName(s.id, st.id, d, t)))));
		expect(new Set(names).size).toBe(names.length);
		expect(names.length).toBe(allStateKeys(screens).length * 4);
	});
});

describe("unreachable keys", () => {
	it("reads screen:state and screen:state@device", () => {
		expect(parseUnreachableKey("linker:hover@mobile")).toEqual({ key: "linker:hover", device: "mobile" });
		expect(parseUnreachableKey("vocab:index")).toEqual({ key: "vocab:index", device: null });
	});

	it("rejects an unknown device", () => {
		expect(() => parseUnreachableKey("linker:hover@tablet")).toThrow(/Unknown device "tablet"/);
	});

	it("prefers the device-scoped reason over the plain one", () => {
		const table = { "a:b": "everywhere", "a:b@mobile": "phone only" };
		expect(unreachableReason(table, "a:b", "mobile")).toBe("phone only");
		expect(unreachableReason(table, "a:b", "desktop")).toBe("everywhere");
		expect(unreachableReason(table, "c:d", "desktop")).toBeUndefined();
	});
});

describe("screenshot coverage", () => {
	const keys = allStateKeys(screens);

	it("reaches or explains every mockup state, exactly once", () => {
		const scenario = Object.keys(SCENARIOS);
		const unreachable = Object.keys(UNREACHABLE).filter((k) => parseUnreachableKey(k).device === null);
		expect(scenario.filter((k) => unreachable.includes(k)), "both reached and unreachable").toEqual([]);
		expect([...scenario, ...unreachable].sort()).toEqual([...keys].sort());
	});

	it("scopes a device-only skip to a state that has a scenario for the other devices", () => {
		const scoped = Object.keys(UNREACHABLE).map(parseUnreachableKey).filter((k) => k.device !== null);
		expect(scoped.map((k) => `${k.key}@${k.device ?? ""}`)).toContain("linker:hover@mobile");
		for (const { key, device } of scoped) {
			expect(Object.keys(SCENARIOS), key).toContain(key);
			expect(DEVICES).toContain(device);
		}
	});

	it("opts out of fitting only states that have a scenario (the 500 KB note keeps the base viewport)", () => {
		expect(CAPTURE_FIT["notices:toolarge"]).toBe("none");
		for (const key of Object.keys(CAPTURE_FIT)) expect(Object.keys(SCENARIOS)).toContain(key);
	});

	it("gives every unreachable state a reason", () => {
		for (const [key, reason] of Object.entries(UNREACHABLE)) expect(reason.length, key).toBeGreaterThan(20);
	});

	it("skips linker:hover on the phone only (no hover there)", () => {
		expect(unreachableReason(UNREACHABLE, "linker:hover", "mobile")).toMatch(/^Phones have no hover/);
		expect(unreachableReason(UNREACHABLE, "linker:hover", "desktop")).toBeUndefined();
		expect(unreachableReason(UNREACHABLE, "vocab:index", "mobile")).toBe(UNREACHABLE["vocab:index"]);
	});

	it("waits for the type picker by the placeholder TypePicker really sets", () => {
		const source = readFileSync(new URL("../../src/ui/modals/TypePicker.ts", import.meta.url), "utf8");
		expect(source).toContain(`this.setPlaceholder(${JSON.stringify(TYPE_PICKER_PLACEHOLDER)})`);
	});

	it("keys states as screen:state", () => {
		expect(stateKey("vocab", "kanji")).toBe("vocab:kanji");
		expect(keys).toContain("modals:report");
	});

	it("builds a screenshot vault whose notes classify as Manabi notes, set up so no first-run dialog interferes", () => {
		const files = screenshotVaultFiles();
		const settings = manabiData().settings;
		const kinds = Object.entries(files)
			.filter(([p]) => p.endsWith(".md"))
			.map(([p, text]) => classify({ path: p, tags: tagsOf(parseNote(text)) }, settings));
		for (const kind of ["vocab", "kanji", "grammar", "book", "chapter", "collection"]) expect(kinds).toContain(kind);
		const data = JSON.parse(files[".obsidian/plugins/manabi/data.json"] ?? "{}") as { initState?: string };
		expect(data.initState).toBe("done");
	});
});
