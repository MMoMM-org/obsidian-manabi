/**
 * SettingsTab: linking, flashcards and sentence order (SDD ADR-10, mockup v4.2 "Settings"),
 * rendered with the real plugin, services and fake community plugins.
 * One file per topic: vitest keeps every vi.fn of a file alive.
 */

import { describe, expect, it } from "vitest";
import { SR_PLUGIN_URL } from "../../../src/ui/settings/links";
import { openSettingPage, reorderSettingList } from "../../__mocks__/obsidian";
import { button, clickToggle, descOf, groupIn, isDisabled, openTab, savedCount, type Harness, type HarnessOptions } from "./harness";

/** The Linking page opened from the main page (spec 005 Phase 4, mockup states linking-page*). */
async function linkingPage(options: HarnessOptions = {}): Promise<Harness> {
	const h = await openTab(options);
	openSettingPage(h.tab as never, "Linking");
	await h.flush();
	return h;
}

const LINKING_ROWS = ["Automatic links", "Double linking", "Excluded folders help", "Target order help", "Numbered targets"];

function listRows(root: ParentNode, heading: string): string[] {
	return Array.from(groupIn(root, heading).querySelectorAll<HTMLElement>(".setting-item")).map((r) => r.dataset["settingName"] ?? "");
}

function dragHandles(root: ParentNode, heading: string): number {
	return groupIn(root, heading).querySelectorAll(".setting-list-drag").length;
}

describe("SettingsTab linking page entry", () => {
	// Spec 005 AC-4.1: one "Linking" page entry; none of the linking rows stay on the main page.
	it("shows one Linking page entry and none of the linking rows on the main page", async () => {
		const h = await openTab();
		const root = h.tab.containerEl;
		expect(root.querySelectorAll('[data-setting-name="Linking"]')).toHaveLength(1);
		const entry = h.row("Linking");
		expect(entry.dataset["page"]).toBe("true");
		expect(descOf(entry)).toBe("Automatic links, excluded folders, target order and numbered targets.");
		for (const name of LINKING_ROWS) expect(root.querySelector(`[data-setting-name="${name}"]`)).toBeNull();
		expect(() => groupIn(root, "Excluded folders")).toThrow();
		expect(() => groupIn(root, "Target order")).toThrow();
	});

	// Spec 005 AC-4.2: the entry's display value says whether links are on.
	it.each<[string, HarnessOptions, string]>([
		["links on", {}, "On"],
		["links turned off", { stored: { settings: { linker: { enabled: false } } } }, "Off"],
		["Virtual Linker enabled", { plugins: { virtualLinker: true } }, "Off — Virtual Linker"],
		["Virtual Linker enabled, links turned off", { plugins: { virtualLinker: true }, stored: { settings: { linker: { enabled: false } } } }, "Off"],
		["both linkers on", { plugins: { virtualLinker: true }, stored: { settings: { linker: { enabled: true } } } }, "On"],
	])("shows the linking state as the entry's value: %s", async (_case, options, value) => {
		const h = await openTab(options);
		expect(h.row("Linking").querySelector(".setting-page-value")?.textContent).toBe(value);
	});

	it("opens the page from the entry", async () => {
		const h = await openTab();
		h.row("Linking").click();
		await h.flush();
		expect(h.row("Automatic links")).toBeTruthy();
	});
});

describe("SettingsTab linking", () => {
	it("AC-10.6 explains that automatic links start off while Virtual Linker is enabled", async () => {
		const h = await linkingPage({ plugins: { virtualLinker: true } });
		const row = h.row("Automatic links");
		expect(descOf(row)).toContain("Off by default because Virtual Linker is enabled. You can turn it on.");
		expect(row.querySelector("[role=switch]")?.getAttribute("aria-checked")).toBe("false");
		expect(h.row("Double linking").hidden).toBe(true);
	});

	it("AC-10.6 lets the user turn links on despite Virtual Linker and then warns about double links", async () => {
		const h = await linkingPage({ plugins: { virtualLinker: true } });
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

	it("AC-10.6 hides the Virtual Linker settings button when the settings window cannot be opened", async () => {
		const h = await linkingPage({ plugins: { virtualLinker: true }, stored: { settings: { linker: { enabled: true } } } });
		delete (h.app as unknown as Record<string, unknown>)["setting"];
		h.tab.update();
		expect(h.row("Double linking").querySelector("button")).toBeNull();
	});

	it("AC-10.5 shows links on without Virtual Linker and lets the user turn them off", async () => {
		const h = await linkingPage();
		expect(h.row("Automatic links").querySelector("[role=switch]")?.getAttribute("aria-checked")).toBe("true");
		expect(descOf(h.row("Automatic links"))).toContain("Link words, forms and readings to their notes while reading.");
		expect(h.row("Double linking").hidden).toBe(true);

		clickToggle(h.row("Automatic links"));
		await h.flush();
		expect(h.plugin.settings.linker.enabled).toBe(false);
		expect(h.row("Automatic links").querySelector("[role=switch]")?.getAttribute("aria-checked")).toBe("false");
	});

	it("AC-10.5 adds an excluded folder through the folder picker, once, in NFC", async () => {
		const folder = "練習";
		const h = await linkingPage({ files: { [`${folder.normalize("NFD")}/a.md`]: "x" } });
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

	it("AC-10.5 removes an excluded folder and shows the empty state", async () => {
		const h = await linkingPage({ stored: { settings: { linker: { excludedFolders: ["Inbox"] } } } });
		groupIn(h.tab.containerEl, "Excluded folders").querySelector<HTMLElement>(".setting-list-delete")?.click();
		await h.flush();
		expect(h.plugin.settings.linker.excludedFolders).toEqual([]);
		expect(h.tab.containerEl.querySelector(".setting-list-empty")?.textContent).toBe("No excluded folders.");
	});

	it("AC-10.5 states above the list, empty or not, that excluded notes are neither linked nor link targets", async () => {
		const statement = "Notes in excluded folders get no automatic links and are not linked to from other notes.";
		for (const excludedFolders of [["Inbox"], []]) {
			const h = await linkingPage({ stored: { settings: { linker: { excludedFolders } } } });
			const help = h.row("Excluded folders help");
			expect(help.hidden).toBe(false);
			expect(help.textContent).toBe(statement);
			const list = groupIn(h.tab.containerEl, "Excluded folders");
			expect(help.compareDocumentPosition(list) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
		}
	});
});

describe("SettingsTab linking targets", () => {
	// Spec 005 PRD F1.4 / AC-4.1: the kind order is a reorderable list on the Linking page.
	it("lists the target order in the stored order with help above it", async () => {
		const h = await linkingPage({ stored: { settings: { linker: { kindOrder: ["grammar", "kanji", "vocab"] } } } });
		const root = h.tab.containerEl;
		expect(listRows(root, "Target order")).toEqual(["Grammar", "Kanji", "Vocab"]);
		const help = h.row("Target order help");
		expect(help.textContent).toBe(
			"Which note a word with several targets opens first. A note whose title is the word always comes first. Drag to reorder.",
		);
		expect(help.compareDocumentPosition(groupIn(root, "Target order")) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
		expect(dragHandles(root, "Target order")).toBe(3);
	});

	it("shows the default target order Vocab, Grammar, Kanji", async () => {
		const h = await linkingPage();
		expect(listRows(h.tab.containerEl, "Target order")).toEqual(["Vocab", "Grammar", "Kanji"]);
	});

	it("saves the new order when a kind is dragged, e.g. Kanji to the top", async () => {
		const h = await linkingPage();
		reorderSettingList(h.tab as never, "Target order", 2, 0);
		await h.flush();
		expect(h.plugin.settings.linker.kindOrder).toEqual(["kanji", "vocab", "grammar"]);
		expect(savedCount(h.plugin)).toBeGreaterThan(0);
		expect(listRows(h.tab.containerEl, "Target order")).toEqual(["Kanji", "Vocab", "Grammar"]);
	});

	it("binds the Numbered targets toggle to linker.numberedTargets", async () => {
		const h = await linkingPage();
		const row = h.row("Numbered targets");
		expect(descOf(row)).toBe("Show numbers after words with several targets, like さん[1|2], so every target is one click away.");
		expect(row.querySelector("[role=switch]")?.getAttribute("aria-checked")).toBe("false");
		expect(isDisabled(row)).toBe(false);

		clickToggle(row);
		await h.flush();
		expect(h.plugin.settings.linker.numberedTargets).toBe(true);
		expect(h.row("Numbered targets").querySelector("[role=switch]")?.getAttribute("aria-checked")).toBe("true");
	});

	// Spec 005 AC-4.2: with automatic links off, target order and numbered targets are disabled.
	it.each<[string, HarnessOptions]>([
		["links turned off", { stored: { settings: { linker: { enabled: false } } } }],
		["Virtual Linker enabled", { plugins: { virtualLinker: true } }],
	])("disables target order and numbered targets while links are off: %s", async (_case, options) => {
		const h = await linkingPage(options);
		const root = h.tab.containerEl;
		expect(isDisabled(h.row("Numbered targets"))).toBe(true);
		expect(groupIn(root, "Target order").classList.contains("mnb-settings-disabled")).toBe(true);
		expect(dragHandles(root, "Target order")).toBe(0);
		expect(isDisabled(h.row("Automatic links"))).toBe(false);
	});

	it("enables target order and numbered targets again when links are turned on", async () => {
		const h = await linkingPage({ stored: { settings: { linker: { enabled: false } } } });
		clickToggle(h.row("Automatic links"));
		await h.flush();
		expect(isDisabled(h.row("Numbered targets"))).toBe(false);
		expect(groupIn(h.tab.containerEl, "Target order").classList.contains("mnb-settings-disabled")).toBe(false);
		expect(dragHandles(h.tab.containerEl, "Target order")).toBe(3);
	});

	// Spec 005 AC-4.4: settings from a newer schema render the Linking page read-only.
	it("renders the page read-only for data from a newer schema", async () => {
		const h = await linkingPage({ stored: { schemaVersion: 99, settings: { linker: { excludedFolders: ["Inbox"] } } } });
		const root = h.tab.containerEl;
		expect(isDisabled(h.row("Automatic links"))).toBe(true);
		expect(isDisabled(h.row("Numbered targets"))).toBe(true);
		expect(dragHandles(root, "Target order")).toBe(0);
		expect(groupIn(root, "Excluded folders").querySelector(".setting-list-delete")).toBeNull();
		expect(groupIn(root, "Excluded folders").querySelector(".setting-list-add")).toBeNull();
		expect(listRows(root, "Excluded folders")).toEqual(["Inbox"]);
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
