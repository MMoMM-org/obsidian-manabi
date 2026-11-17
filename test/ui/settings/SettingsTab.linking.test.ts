/**
 * SettingsTab: linking, flashcards and sentence order (SDD ADR-10, mockup v4.2 "Settings"),
 * rendered with the real plugin, services and fake community plugins.
 * One file per topic: vitest keeps every vi.fn of a file alive.
 */

import { describe, expect, it } from "vitest";
import { SR_PLUGIN_URL } from "../../../src/ui/settings/links";
import { button, clickToggle, descOf, isDisabled, openTab } from "./harness";

describe("SettingsTab linking", () => {
	it("AC-10.6 explains that automatic links start off while Virtual Linker is enabled", async () => {
		const h = await openTab({ plugins: { virtualLinker: true } });
		const row = h.row("Automatic links");
		expect(descOf(row)).toContain("Off by default because Virtual Linker is enabled. You can turn it on.");
		expect(row.querySelector("[role=switch]")?.getAttribute("aria-checked")).toBe("false");
		expect(h.row("Double linking").hidden).toBe(true);
	});

	it("AC-10.6 lets the user turn links on despite Virtual Linker and then warns about double links", async () => {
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

	it("AC-10.6 hides the Virtual Linker settings button when the settings window cannot be opened", async () => {
		const h = await openTab({ plugins: { virtualLinker: true }, stored: { settings: { linker: { enabled: true } } } });
		delete (h.app as unknown as Record<string, unknown>)["setting"];
		h.tab.update();
		expect(h.row("Double linking").querySelector("button")).toBeNull();
	});

	it("AC-10.5 shows links on without Virtual Linker and lets the user turn them off", async () => {
		const h = await openTab();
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

	it("AC-10.5 removes an excluded folder and shows the empty state", async () => {
		const h = await openTab({ stored: { settings: { linker: { excludedFolders: ["Inbox"] } } } });
		h.tab.containerEl.querySelector<HTMLElement>(".setting-list-delete")?.click();
		await h.flush();
		expect(h.plugin.settings.linker.excludedFolders).toEqual([]);
		expect(h.tab.containerEl.querySelector(".setting-list-empty")?.textContent).toBe("No excluded folders.");
	});

	it("AC-10.5 states above the list, empty or not, that excluded notes are neither linked nor link targets", async () => {
		const statement = "Notes in excluded folders get no automatic links and are not linked to from other notes.";
		for (const excludedFolders of [["Inbox"], []]) {
			const h = await openTab({ stored: { settings: { linker: { excludedFolders } } } });
			const help = h.row("Excluded folders help");
			expect(help.hidden).toBe(false);
			expect(help.textContent).toBe(statement);
			const list = h.tab.containerEl.querySelector(".setting-list-add")?.closest(".setting-group");
			expect(help.compareDocumentPosition(list!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
		}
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
