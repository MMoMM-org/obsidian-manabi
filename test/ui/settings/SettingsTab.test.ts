/**
 * SettingsTab: declarative settings (SDD ADR-10, mockup "Settings" incl. the
 * notranslate, vlinker, vlinker-on, nosr and templates states) rendered with
 * the real plugin, services and fake community plugins.
 */

import type { SettingDefinitionItem, SettingGroup } from "obsidian";
import { describe, expect, it, vi } from "vitest";
import { DEFAULT_FOLDERS, type Settings } from "../../../src/core/settings";
import { SettingsTab } from "../../../src/ui/settings/SettingsTab";
import { validateIcon } from "../../../src/ui/settings/definitions/display";
import { SR_PLUGIN_URL, TRANSLATE_PLUGIN_URL } from "../../../src/ui/settings/links";
import { Notice, Setting, TFile, augmentEl, openSettingPage } from "../../__mocks__/obsidian";
import { BUNDLE_URL_ALLOWLIST } from "../../helpers/staticGuards";
import { choose, clickToggle, descOf, isDisabled, openTab, rowIn, savedCount, typeInto } from "./harness";

const LANGUAGE_HINT = "Applies to new notes; existing notes are not changed.";
const RELOAD_HINT = "Takes effect after you reload Manabi or restart Obsidian.";
const TEMPLATES = DEFAULT_FOLDERS.templates;

function controlKeys(items: readonly SettingDefinitionItem[]): string[] {
	return items.flatMap((item) => {
		const nested = "items" in item && item.items ? controlKeys(item.items) : [];
		const own = "control" in item && item.control ? [item.control.key] : [];
		return [...own, ...nested];
	});
}

function itemNames(items: readonly SettingDefinitionItem[]): string[] {
	return items.flatMap((item) => [
		...("name" in item && typeof item.name === "string" ? [item.name] : []),
		...("heading" in item && item.heading ? [item.heading] : []),
		...("items" in item && item.items ? itemNames(item.items) : []),
	]);
}

function modal(): HTMLElement {
	const el = document.querySelector<HTMLElement>(".modal-container .modal");
	if (!el) throw new Error("no modal open");
	return el;
}

function button(root: ParentNode, text: string): HTMLButtonElement {
	const found = Array.from(root.querySelectorAll("button")).find((b) => b.textContent === text);
	if (!found) throw new Error(`no button ${text}`);
	return found;
}

describe("SettingsTab structure", () => {
	it("renders the header first as a render item, replacing stale content", async () => {
		const { tab } = await openTab();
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
		const { tab } = await openTab();
		expect(controlKeys(tab.getSettingDefinitions())).toContain(key);
	});

	it("AC-17.1 offers every folder role, the excluded folders, the sentence order and the templates", async () => {
		const { tab } = await openTab();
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
		const { tab } = await openTab();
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

describe("SettingsTab languages and translation", () => {
	it.each(["Native language", "Native description first"])("AC-17.2 %s states that it applies to new notes only", async (name) => {
		const h = await openTab({ plugins: { translate: true } });
		expect(descOf(h.row(name))).toContain(LANGUAGE_HINT);
	});

	it.each(["English suggestions", "Native-language suggestions"])("AC-17.2 %s states that it applies to new notes", async (name) => {
		const h = await openTab({ plugins: { translate: true } });
		expect(descOf(h.row(name))).toContain("Applies to new notes.");
	});

	it("AC-17.3 disables translation suggestions without Translate and links to its plugin page", async () => {
		const h = await openTab();
		for (const name of ["English suggestions", "Native-language suggestions"]) {
			const row = h.row(name);
			expect(isDisabled(row)).toBe(true);
			expect(descOf(row)).toBe("Available when Translate is installed and configured.");
		}
		const help = h.row("Translate plugin missing");
		expect(help.hidden).toBe(false);
		expect(help.textContent).toContain("Install and configure the Translate plugin ↗ (opens its community plugin page) to get suggestions.");
		expect(help.querySelector<HTMLAnchorElement>("a")?.href).toBe(TRANSLATE_PLUGIN_URL);
	});

	it("shows the translation toggles off while Translate is missing and keeps the stored choice", async () => {
		const h = await openTab();
		for (const name of ["English suggestions", "Native-language suggestions"]) {
			expect(h.row(name).querySelector("[role=switch]")?.getAttribute("aria-checked")).toBe("false");
		}
		expect(h.tab.getControlValue("translate.english")).toBe(false);
		expect(h.plugin.settings.translate).toEqual({ english: true, native: true });
	});

	it("shows the stored translation choice while Translate is available", async () => {
		const h = await openTab({ plugins: { translate: true }, stored: { settings: { translate: { native: false } } } });
		expect(h.row("English suggestions").querySelector("[role=switch]")?.getAttribute("aria-checked")).toBe("true");
		expect(h.row("Native-language suggestions").querySelector("[role=switch]")?.getAttribute("aria-checked")).toBe("false");
	});

	it("AC-17.3 also disables translation suggestions while Translate is installed but not configured", async () => {
		const h = await openTab({ plugins: { translate: { canTranslate: false } } });
		expect(isDisabled(h.row("English suggestions"))).toBe(true);
	});

	it("enables translation suggestions with a configured Translate plugin and shows no link", async () => {
		const h = await openTab({ plugins: { translate: true } });
		expect(isDisabled(h.row("English suggestions"))).toBe(false);
		expect(h.row("Translate plugin missing").hidden).toBe(true);
	});

	it("uses verified community plugin page URLs that the bundle allowlist knows", () => {
		expect(TRANSLATE_PLUGIN_URL).toBe("https://community.obsidian.md/plugins/translate");
		expect(SR_PLUGIN_URL).toBe("https://community.obsidian.md/plugins/obsidian-spaced-repetition");
		expect(BUNDLE_URL_ALLOWLIST).toEqual(expect.arrayContaining([TRANSLATE_PLUGIN_URL, SR_PLUGIN_URL]));
	});
});

describe("SettingsTab romaji and notes", () => {
	it("explains in the kana-assist description that ん before a vowel is typed nn", async () => {
		const h = await openTab();
		expect(descOf(h.row("Romaji-to-kana typing help"))).toMatch(/ん.*\bnn\b/);
	});

	it("warns that existing notes keep the old tag root and that a reload is needed", async () => {
		const h = await openTab();
		const desc = descOf(h.row("Tag root"));
		expect(desc).toContain("Existing notes keep their old root if you change it.");
		expect(desc).toContain(RELOAD_HINT);
	});

	it.each(["", "a b", "#jp", "jp/x"])("rejects the tag root %j and saves nothing", async (value) => {
		const h = await openTab();
		typeInto(h.row("Tag root"), value);
		await h.flush();
		expect(h.plugin.settings.tagRoot).toBe("manabi");
		expect(h.row("Tag root").dataset["error"]).toBeTruthy();
	});

	it("saves a valid tag root", async () => {
		const h = await openTab();
		typeInto(h.row("Tag root"), "nihongo");
		await h.flush();
		expect(h.plugin.settings.tagRoot).toBe("nihongo");
	});

	it.each(["", "{family}/../x", "/abs"])("rejects the book folder pattern %j", async (value) => {
		const h = await openTab();
		typeInto(h.row("Book folder pattern"), value);
		await h.flush();
		expect(h.plugin.settings.bookFolderPattern).toBe("{family}/{level}");
		expect(h.row("Book folder pattern").dataset["error"]).toBeTruthy();
	});
});

describe("SettingsTab folders", () => {
	it("AC-17.4 shows each folder role with its Japanese default", async () => {
		const h = await openTab();
		expect(descOf(h.row("Vocab"))).toContain(DEFAULT_FOLDERS.vocab);
		expect(descOf(h.row("Template folder"))).toContain(TEMPLATES);
		expect(descOf(h.row("Template folder"))).toContain(RELOAD_HINT);
		expect(descOf(h.row("Home note"))).toContain("(vault root)");
	});

	it("AC-17.4 renames a folder role through the change dialog with a folder suggester", async () => {
		const h = await openTab({ files: { "Words/a.md": "x", "Other/b.md": "y" } });
		h.row("Vocab").click();
		const input = modal().querySelector<HTMLInputElement>("input");
		if (!input) throw new Error("no input");
		expect(input.value).toBe(DEFAULT_FOLDERS.vocab);

		input.value = "Wor";
		input.dispatchEvent(new Event("input"));
		await h.flush();
		const suggestion = document.querySelector<HTMLElement>(".suggestion-container .suggestion-item");
		expect(suggestion?.textContent).toBe("Words");
		suggestion?.click();
		button(modal(), "Save").click();
		await h.flush();

		expect(h.plugin.settings.folders.vocab).toBe("Words");
		expect(document.querySelector(".modal-container")).toBeNull();
		expect(descOf(h.row("Vocab"))).toContain("Words");
	});

	it("rejects an invalid folder in the dialog with an inline error and saves nothing", async () => {
		const h = await openTab();
		h.row("Kanji").click();
		const input = modal().querySelector<HTMLInputElement>("input");
		if (!input) throw new Error("no input");
		input.value = "a/../b";
		input.dispatchEvent(new Event("input"));
		button(modal(), "Save").click();
		await h.flush();

		expect(modal().querySelector("[role=alert]")?.textContent).toBeTruthy();
		expect(input.getAttribute("aria-invalid")).toBe("true");
		expect(h.plugin.settings.folders.kanji).toBe(DEFAULT_FOLDERS.kanji);
		button(modal(), "Cancel").click();
	});

	it("AC-20.1 offers to rename the existing folder too and moves it with fileManager.renameFile", async () => {
		const h = await openTab({ files: { "Old/vocab/a.md": "x" }, stored: { settings: { folders: { vocab: "Old/vocab" } } } });
		const rename = vi.spyOn(h.app.fileManager, "renameFile");
		h.row("Vocab").click();
		const input = modal().querySelector<HTMLInputElement>("input");
		if (!input) throw new Error("no input");
		input.value = "New/vocab";
		input.dispatchEvent(new Event("input"));

		const offer = rowIn(modal(), "Rename existing folder too");
		expect(offer.hidden).toBe(false);
		expect(offer.querySelector("[role=switch]")?.getAttribute("aria-checked")).toBe("true");
		button(modal(), "Save").click();
		await h.flush();

		expect(rename).toHaveBeenCalledTimes(1);
		expect(h.app.vault.getAbstractFileByPath("New/vocab/a.md")).not.toBeNull();
		expect(h.plugin.settings.folders.vocab).toBe("New/vocab");
	});

	it("changes only the setting when the rename offer is turned off", async () => {
		const h = await openTab({ files: { "Old/a.md": "x" }, stored: { settings: { folders: { vocab: "Old" } } } });
		h.row("Vocab").click();
		const input = modal().querySelector<HTMLInputElement>("input");
		if (!input) throw new Error("no input");
		input.value = "New";
		input.dispatchEvent(new Event("input"));
		clickToggle(rowIn(modal(), "Rename existing folder too"));
		button(modal(), "Save").click();
		await h.flush();

		expect(h.app.vault.getAbstractFileByPath("Old/a.md")).not.toBeNull();
		expect(h.plugin.settings.folders.vocab).toBe("New");
	});

	it.each([
		["the old folder does not exist", {}, "New"],
		["the new path is taken", { "Old/a.md": "x", "New/b.md": "y" }, "New"],
		["the new path is inside the old folder", { "Old/a.md": "x" }, "Old/sub"],
	])("offers no rename when %s", async (_label, files, target) => {
		const h = await openTab({ files, stored: { settings: { folders: { vocab: "Old" } } } });
		h.row("Vocab").click();
		const input = modal().querySelector<HTMLInputElement>("input");
		if (!input) throw new Error("no input");
		input.value = target;
		input.dispatchEvent(new Event("input"));
		expect(rowIn(modal(), "Rename existing folder too").hidden).toBe(true);
		button(modal(), "Cancel").click();
	});

	it("keeps the setting and reports the error when the rename fails", async () => {
		const h = await openTab({ files: { "Old/a.md": "x" }, stored: { settings: { folders: { vocab: "Old" } } } });
		vi.spyOn(h.app.fileManager, "renameFile").mockRejectedValueOnce(new Error("disk full"));
		h.row("Vocab").click();
		const input = modal().querySelector<HTMLInputElement>("input");
		if (!input) throw new Error("no input");
		input.value = "New";
		input.dispatchEvent(new Event("input"));
		button(modal(), "Save").click();
		await h.flush();

		expect(h.plugin.settings.folders.vocab).toBe("Old");
		expect(Notice._instances.map((n) => n.message).join(" ")).toContain("could not be renamed");
	});
});

describe("SettingsTab linking", () => {
	it("explains that automatic links start off while Virtual Linker is enabled", async () => {
		const h = await openTab({ plugins: { virtualLinker: true } });
		const row = h.row("Automatic links");
		expect(descOf(row)).toContain("Off by default because Virtual Linker is enabled. You can turn it on.");
		expect(row.querySelector("[role=switch]")?.getAttribute("aria-checked")).toBe("false");
		expect(h.row("Double linking").hidden).toBe(true);
	});

	it("lets the user turn links on despite Virtual Linker and then warns about double links", async () => {
		const h = await openTab({ plugins: { virtualLinker: true } });
		clickToggle(h.row("Automatic links"));
		await h.flush();

		expect(h.plugin.settings.linker.enabled).toBe(true);
		expect(descOf(h.row("Automatic links"))).toContain("words may be linked twice");
		const warning = h.row("Double linking");
		expect(warning.hidden).toBe(false);
		expect(warning.textContent).toContain("Both this plugin and the virtual linker plugin add links.");

		button(warning, "Open virtual linker settings").click();
		expect(h.app.setting._opened).toEqual({ open: true, tabId: "virtual-linker" });
	});

	it("hides the Virtual Linker settings button when the settings window cannot be opened", async () => {
		const h = await openTab({ plugins: { virtualLinker: true }, stored: { settings: { linker: { enabled: true } } } });
		delete (h.app as unknown as Record<string, unknown>)["setting"];
		h.tab.update();
		expect(h.row("Double linking").querySelector("button")).toBeNull();
	});

	it("shows links on and no warning without Virtual Linker", async () => {
		const h = await openTab();
		expect(h.row("Automatic links").querySelector("[role=switch]")?.getAttribute("aria-checked")).toBe("true");
		expect(descOf(h.row("Automatic links"))).toContain("Link words, forms and readings to their notes while reading.");
		expect(h.row("Double linking").hidden).toBe(true);
	});

	it("adds an excluded folder through the folder picker, once, in NFC", async () => {
		const folder = "練習";
		const h = await openTab({ files: { [`${folder.normalize("NFD")}/a.md`]: "x" } });
		const add = h.tab.containerEl.querySelector<HTMLElement>(".setting-list-add");
		expect(add?.getAttribute("aria-label")).toBe("Add folder");

		add?.click();
		await h.flush();
		document.querySelector<HTMLElement>(".modal-container .suggestion-item")?.click();
		await h.flush();
		h.tab.containerEl.querySelector<HTMLElement>(".setting-list-add")?.click();
		await h.flush();
		document.querySelector<HTMLElement>(".modal-container .suggestion-item")?.click();
		await h.flush();

		expect(h.plugin.settings.linker.excludedFolders).toEqual([folder]);
		expect(h.row(folder)).toBeTruthy();
	});

	it("removes an excluded folder and shows the empty state", async () => {
		const h = await openTab({ stored: { settings: { linker: { excludedFolders: ["Inbox"] } } } });
		h.tab.containerEl.querySelector<HTMLElement>(".setting-list-delete")?.click();
		await h.flush();
		expect(h.plugin.settings.linker.excludedFolders).toEqual([]);
		expect(h.tab.containerEl.querySelector(".setting-list-empty")?.textContent).toBe("No excluded folders. No automatic links in these folders once you add them.");
	});
});

describe("SettingsTab flashcards", () => {
	it("follows Spaced Repetition: shows its format and disables the own tag", async () => {
		const h = await openTab({ plugins: { spacedRepetition: true } });
		const format = h.row("Flashcard format").textContent ?? "";
		expect(format).toContain("Format in use:");
		expect(format).toContain("::");
		expect(format).toContain("#flashcards");
		expect(format).toContain("(from Spaced Repetition)");
		expect(isDisabled(h.row("Flashcard tag"))).toBe(true);
		expect(isDisabled(h.row("Follow Spaced Repetition"))).toBe(false);
		expect(h.row("Spaced Repetition missing").hidden).toBe(true);
	});

	it("without Spaced Repetition: follow toggle disabled, info banner with link, default separators and tag", async () => {
		const h = await openTab();
		const follow = h.row("Follow Spaced Repetition");
		expect(isDisabled(follow)).toBe(true);
		expect(descOf(follow)).toBe("Available when Spaced Repetition is enabled.");
		expect(follow.querySelector("[role=switch]")?.getAttribute("aria-checked")).toBe("false");
		expect(descOf(h.row("Flashcard line"))).toContain("Manabi only writes the line; reviewing is done by the Spaced Repetition plugin.");

		const banner = h.row("Spaced Repetition missing");
		expect(banner.hidden).toBe(false);
		expect(banner.textContent).toContain("there is no flashcard review yet");
		expect(banner.querySelector<HTMLAnchorElement>("a")?.href).toBe(SR_PLUGIN_URL);

		const format = h.row("Flashcard format").textContent ?? "";
		expect(format).toContain("Lines are written as:");
		expect(format).toContain(":::");
		expect(format).toContain(":=:");
		expect(format).toContain("#ankikaado");
		expect(isDisabled(h.row("Flashcard tag"))).toBe(false);
		expect(h.plugin.settings.flashcards.followSr).toBe(true);
	});

	it("treats a disabled Spaced Repetition plugin as missing", async () => {
		const h = await openTab({ plugins: { spacedRepetition: { enabled: false } } });
		expect(isDisabled(h.row("Follow Spaced Repetition"))).toBe(true);
	});

	it("shows Manabi's own format after following is turned off", async () => {
		const h = await openTab({ plugins: { spacedRepetition: true } });
		clickToggle(h.row("Follow Spaced Repetition"));
		await h.flush();

		expect(h.plugin.settings.flashcards.followSr).toBe(false);
		expect(h.row("Flashcard format").textContent).toContain(":=:");
		expect(isDisabled(h.row("Flashcard tag"))).toBe(false);
	});
});

describe("SettingsTab sentence order", () => {
	it("reorders the sentence lines", async () => {
		const { reorderSettingList } = await import("../../__mocks__/obsidian");
		const h = await openTab();
		reorderSettingList(h.tab as never, "Sentence line order", 0, 4);
		await h.flush();
		expect(h.plugin.settings.sentenceOrder).toEqual(["reading", "native", "en", "romaji", "ja"]);
	});
});

describe("SettingsTab templates", () => {
	const vocabPath = `${TEMPLATES}/vocab.md`;

	async function templatesPage(files: Record<string, string> = {}, deps = {}) {
		const h = await openTab({ files, deps });
		await h.flush();
		openSettingPage(h.tab as never, "Templates");
		await h.flush();
		return h;
	}

	it("AC-15.7 lists every template with its status and an Open action", async () => {
		const h = await templatesPage({ [vocabPath]: "mine" });
		const vocab = h.row("Vocab");
		expect(vocab.querySelector(".mnb-template-status")?.textContent).toBe("modified");
		expect(descOf(vocab)).toBe(vocabPath);
		const kanji = h.row("Kanji");
		expect(kanji.querySelector(".mnb-template-status")?.textContent).toBe("missing");
		expect(kanji.querySelector("button")?.textContent).toBe("Restore");
		expect(h.tab.containerEl.querySelectorAll(".mnb-template-status")).toHaveLength(9);

		button(vocab, "Open").click();
		await h.flush();
		expect(h.app.workspace.getActiveFile()?.path).toBe(vocabPath);
	});

	it("restores a missing template without overwriting and refreshes its status", async () => {
		const h = await templatesPage();
		button(h.row("Kanji"), "Restore").click();
		await h.flush();

		expect(h.app.vault.getAbstractFileByPath(`${TEMPLATES}/kanji.md`)).toBeInstanceOf(TFile);
		expect(h.row("Kanji").querySelector(".mnb-template-status")?.textContent).toBe("default");
	});

	it("marks the templates page with a warning while templates are missing", async () => {
		const h = await openTab();
		await h.flush();
		expect(h.row("Templates").dataset["status"]).toBe("warning");
		expect(h.row("Templates").querySelector(".setting-page-value")?.textContent).toContain("9 missing");
	});

	it("validates templates and summarises the result in a notice", async () => {
		const h = await templatesPage();
		button(h.tab.containerEl, "Validate templates").click();
		await h.flush();
		expect(Notice._instances.map((n) => n.message).join(" ")).toContain("All 9 templates are valid.");
	});

	it("checks for updates through the injected callback, hidden without it", async () => {
		const onCheckUpdates = vi.fn();
		const h = await templatesPage({}, { onCheckUpdates });
		button(h.tab.containerEl, "Check for updates").click();
		expect(onCheckUpdates).toHaveBeenCalledTimes(1);

		const plain = await templatesPage();
		expect(() => button(plain.tab.containerEl, "Check for updates")).toThrow();
	});
});

describe("SettingsTab with data from a newer schema", () => {
	it("shows the stored known values read-only with a banner and never saves", async () => {
		const h = await openTab({ stored: { schemaVersion: 2, settings: { tagRoot: "future", romaji: { enabled: false } }, extra: {} } });

		expect(h.row("Read-only settings").textContent).toContain("newer version");
		expect(h.row("Tag root").querySelector("input")?.value).toBe("future");
		expect(isDisabled(h.row("Tag root"))).toBe(true);
		expect(isDisabled(h.row("Generate romaji"))).toBe(true);
		h.row("Vocab").click();
		expect(document.querySelector(".modal-container")).toBeNull();

		await h.tab.setControlValue("tagRoot", "x");
		expect(h.plugin.settings.tagRoot).toBe("future");
		expect(savedCount(h.plugin)).toBe(0);
	});

	it("hides the read-only banner for current data", async () => {
		const h = await openTab();
		expect(h.row("Read-only settings").hidden).toBe(true);
	});
});

describe("SettingsTab live plugin state", () => {
	it("re-evaluates Translate availability on update", async () => {
		const h = await openTab();
		const { fakeTranslatePlugin } = await import("../../helpers/makeApp");
		h.app.plugins._install(fakeTranslatePlugin());
		h.tab.update();
		expect(isDisabled(h.row("English suggestions"))).toBe(false);
	});

	it("keeps the settings object identity (plugin.settings is data.settings)", async () => {
		const h = await openTab();
		const settings: Settings = h.plugin.settings;
		await h.tab.setControlValue("ribbon", false);
		expect(h.plugin.settings).toBe(settings);
		expect(h.plugin.data.settings).toBe(settings);
	});
});
