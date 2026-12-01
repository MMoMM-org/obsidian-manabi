/**
 * SettingsTab: structure and dotted-key values (SDD ADR-10, mockup v4.2 "Settings"),
 * rendered with the real plugin, services and fake community plugins.
 * One file per topic: vitest keeps every vi.fn of a file alive.
 */

import type { SettingGroup } from "obsidian";
import { describe, expect, it } from "vitest";
import { PLUGIN_ICON } from "../../../src/ui/pluginIcon";
import { SettingsTab } from "../../../src/ui/settings/SettingsTab";
import { validateIcon } from "../../../src/ui/settings/definitions/display";
import { Setting, augmentEl } from "../../__mocks__/obsidian";
import { choose, clickToggle, controlKeys, itemNames, openTab, savedCount, typeInto } from "./harness";

describe("SettingsTab structure", () => {
	it("renders the header first as a render item, replacing stale content", async () => {
		const { tab } = await openTab({ render: false });
		const [first] = tab.getSettingDefinitions();
		expect(first).toMatchObject({ name: "Manabi", searchable: false });
		if (!first || !("render" in first) || !first.render) throw new Error("expected a render item");
		const setting = new Setting(augmentEl(document.createElement("div")));
		setting.settingEl.appendChild(document.createElement("span")).dataset["stale"] = "true";

		first.render(setting as never, {} as SettingGroup);

		expect(setting.settingEl.classList.contains("mnb-settings-header")).toBe(true);
		expect(setting.settingEl.querySelector("[data-stale]")).toBeNull();
		expect(setting.settingEl.textContent).toContain("Japanese study notes");
	});

	it("#25 shows the plugin icon in the settings sidebar", async () => {
		const { tab } = await openTab({ render: false });
		expect(tab.icon).toBe(PLUGIN_ICON);
		expect(PLUGIN_ICON).toBe("languages");
	});

	it("is fully declarative: no display() override", () => {
		expect(Object.prototype.hasOwnProperty.call(SettingsTab.prototype, "display")).toBe(false);
	});

	it.each<[string]>([
		["tagRoot"],
		["languages.english"],
		["languages.native"],
		["languages.preferNativeDescription"],
		["romaji.enabled"],
		["romaji.style"],
		["romaji.kanaAssist"],
		["translate.english"],
		["translate.native"],
		["flashcards.enabled"],
		["flashcards.direction"],
		["flashcards.tag"],
		["flashcards.followSr"],
		["reviews.enabled"],
		["reviews.kinds.vocab"],
		["reviews.kinds.kanji"],
		["reviews.kinds.grammar"],
		["reviews.kinds.note"],
		["reviews.tag"],
		["linker.enabled"],
		["bookFolderPattern"],
		["openAfterCreate"],
		["icons.enabled"],
		["icons.ja"],
		["icons.romaji"],
		["icons.english"],
		["icons.native"],
		["templateNotices"],
		["ribbon"],
		["copyBookProperties"],
	])("AC-17.1 declares a control for %s", async (key) => {
		const { tab } = await openTab({ render: false });
		expect(controlKeys(tab.getSettingDefinitions())).toContain(key);
	});

	it("AC-17.1 offers every folder role, the excluded folders, the sentence order and the templates", async () => {
		const { tab } = await openTab({ render: false });
		expect(itemNames(tab.getSettingDefinitions())).toEqual(
			expect.arrayContaining([
				"Vocab",
				"Kanji",
				"Grammar",
				"Collections",
				"Notes",
				"Books",
				"Exercises",
				"Template folder",
				"Home note",
				"Excluded folders",
				"Sentence line order",
				"Templates",
			]),
		);
	});
});

describe("SettingsTab values", () => {
	it("persists dotted keys through setControlValue and reads them back", async () => {
		const { tab, plugin } = await openTab();

		await tab.setControlValue("romaji.style", "macron");

		expect(plugin.settings.romaji).toEqual({ enabled: true, style: "macron", kanaAssist: false });
		expect(tab.getControlValue("romaji.style")).toBe("macron");
		expect(plugin.saveData).toHaveBeenCalledWith(expect.objectContaining({ settings: expect.objectContaining({ romaji: plugin.settings.romaji }) }));
	});

	it.each<[string, unknown]>([
		["notASetting", "x"],
		["romaji.nope", true],
		["romaji", { style: "macron" }],
		["romaji.style", "kunrei"],
		["tagRoot", 5],
		["__proto__.polluted", true],
	])("ignores %s = %j without saving", async (key, value) => {
		const { tab, plugin } = await openTab();
		const before = structuredClone(plugin.settings);

		await tab.setControlValue(key, value);

		expect(savedCount(plugin)).toBe(0);
		expect(plugin.settings).toEqual(before);
	});

	it("reads no value for unknown keys", async () => {
		const { tab } = await openTab({ render: false });
		expect(tab.getControlValue("notASetting")).toBeUndefined();
	});

	it("changes a toggle from the rendered control", async () => {
		const h = await openTab();
		clickToggle(h.row("Generate romaji"));
		await h.flush();
		expect(h.plugin.settings.romaji.enabled).toBe(false);
	});

	it("keeps icons as typed text or emoji", async () => {
		const h = await openTab();
		typeInto(h.row("Japanese icon"), "JP");
		typeInto(h.row("Native-language icon"), "🇩🇪");
		await h.flush();
		expect(h.plugin.settings.icons).toMatchObject({ ja: "JP", native: "🇩🇪" });
	});

	it.each(["![[jp.svg|16]]", "![](https://example.org/jp.png)"])("saves the image icon %s", async (icon) => {
		const h = await openTab({ files: { "jp.svg": "<svg/>" } });
		typeInto(h.row("Japanese icon"), icon);
		await h.flush();
		expect(h.plugin.settings.icons.ja).toBe(icon);
		expect(h.row("Japanese icon").querySelector<HTMLElement>(".mnb-settings-warning")?.hidden).toBe(true);
	});

	it("trims an icon and rejects one with a line break", async () => {
		const h = await openTab();
		typeInto(h.row("Romaji icon"), "  R  ");
		await h.flush();
		expect(h.plugin.settings.icons.romaji).toBe("R");

		await h.tab.setControlValue("icons.romaji", "a\nb");
		expect(h.plugin.settings.icons.romaji).toBe("R");
		expect(validateIcon("a\nb")).toBe("Use one line only.");
		expect(validateIcon("![[jp.svg|16]]")).toBeUndefined();
	});

	it("warns about an embed whose file is missing, saves it anyway, and clears the warning when fixed", async () => {
		const h = await openTab({ files: { "flags/jp.svg": "<svg/>" } });
		const row = h.row("English icon");
		typeInto(row, "![[gb.svg|16]]");
		await h.flush();
		const warning = row.querySelector<HTMLElement>(".mnb-settings-warning");
		expect(h.plugin.settings.icons.english).toBe("![[gb.svg|16]]");
		expect(warning?.hidden).toBe(false);
		expect(warning?.textContent).toContain("gb.svg");

		typeInto(row, "![[jp.svg]]");
		await h.flush();
		expect(warning?.hidden).toBe(true);
	});

	it("shows the missing-embed warning for a stored icon when the settings open", async () => {
		const h = await openTab({ stored: { settings: { icons: { native: "![[de.png|16]]" } } } });
		expect(h.row("Native-language icon").querySelector<HTMLElement>(".mnb-settings-warning")?.hidden).toBe(false);
	});

	it("edits the copied book property prefixes as a comma-separated list", async () => {
		const h = await openTab();
		expect(h.row("Copy book properties").querySelector("input")?.value).toBe("banner, icon");

		typeInto(h.row("Copy book properties"), " banner ,cover,, ");
		await h.flush();

		expect(h.plugin.settings.copyBookProperties).toEqual(["banner", "cover"]);
	});

	it("offers the native language as a dropdown with none, common languages and a custom stored value", async () => {
		const h = await openTab({ stored: { settings: { languages: { native: "tlh" } } } });
		const options = Array.from(h.row("Native language").querySelectorAll("option"), (o) => o.value);
		expect(options).toEqual(expect.arrayContaining(["", "de", "fr", "tlh"]));

		choose(h.row("Native language"), "de");
		await h.flush();

		expect(h.plugin.settings.languages.native).toBe("de");
	});
});
