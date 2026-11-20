/**
 * SettingsTab: folder roles, change dialog and rename offer (SDD ADR-10, mockup v4.2 "Settings"),
 * rendered with the real plugin, services and fake community plugins.
 * One file per topic: vitest keeps every vi.fn of a file alive.
 */

import { describe, expect, it, onTestFinished, vi } from "vitest";
import { DEFAULT_FOLDERS } from "../../../src/core/settings";
import { FolderRoles } from "../../../src/services/FolderRoles";
import { FolderSuggest } from "../../../src/ui/suggest/FolderSuggest";
import { Notice, openSettingPage, openSettingTab } from "../../__mocks__/obsidian";
import { button, clickToggle, descOf, groupRow, modal, openTab, RELOAD_HINT, rowIn, TEMPLATES, type Harness } from "./harness";

/** Folder role rows share their names with the Reviews kind toggles. */
function folderRow(h: Harness, name: string): HTMLElement {
	return groupRow(h.tab.containerEl, "Folders", name);
}

describe("SettingsTab folders", () => {
	it("AC-17.4 shows each folder role with its Japanese default", async () => {
		const h = await openTab();
		expect(descOf(folderRow(h, "Vocab"))).toContain(DEFAULT_FOLDERS.vocab);
		expect(descOf(h.row("Template folder"))).toContain(TEMPLATES);
		expect(descOf(h.row("Template folder"))).toContain(RELOAD_HINT);
		expect(descOf(h.row("Home note"))).toContain("(vault root)");
	});

	it("AC-17.4 renames a folder role through the change dialog with a folder suggester", async () => {
		const h = await openTab({ files: { "Words/a.md": "x", "Other/b.md": "y" } });
		folderRow(h, "Vocab").click();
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
		expect(descOf(folderRow(h, "Vocab"))).toContain("Words");
	});

	it("rejects an invalid folder in the dialog with an inline error and saves nothing", async () => {
		const h = await openTab();
		folderRow(h, "Kanji").click();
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

	it("closes the open folder suggestions when the dialog is cancelled", async () => {
		const h = await openTab({ files: { "Words/a.md": "x" } });
		const close = vi.spyOn(FolderSuggest.prototype, "close");
		onTestFinished(() => close.mockRestore());
		folderRow(h, "Vocab").click();
		const input = modal().querySelector<HTMLInputElement>("input");
		if (!input) throw new Error("no input");
		input.value = "Wor";
		input.dispatchEvent(new Event("input"));
		await h.flush();
		expect(document.querySelector(".suggestion-container .suggestion-item")?.textContent).toBe("Words");
		expect(close).not.toHaveBeenCalled();

		button(modal(), "Cancel").click();

		expect(close).toHaveBeenCalledTimes(1);
		expect(document.querySelector(".suggestion-container")).toBeNull();
		expect(document.querySelector(".modal-container")).toBeNull();
		expect(h.plugin.settings.folders.vocab).toBe(DEFAULT_FOLDERS.vocab);
	});

	it("AC-20.1 offers to rename the existing folder too and moves it with fileManager.renameFile", async () => {
		const h = await openTab({ files: { "Old/vocab/a.md": "x" }, stored: { settings: { folders: { vocab: "Old/vocab" } } } });
		const rename = vi.spyOn(h.app.fileManager, "renameFile");
		folderRow(h, "Vocab").click();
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
		folderRow(h, "Vocab").click();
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
		folderRow(h, "Vocab").click();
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
		folderRow(h, "Vocab").click();
		const input = modal().querySelector<HTMLInputElement>("input");
		if (!input) throw new Error("no input");
		input.value = "New";
		input.dispatchEvent(new Event("input"));
		button(modal(), "Save").click();
		await h.flush();

		expect(h.plugin.settings.folders.vocab).toBe("Old");
		expect(Notice._instances.map((n) => n.message).join(" ")).toContain("could not be renamed");
	});

	it("reports a change that throws in a notice and keeps the setting", async () => {
		const h = await openTab({ files: { "Old/a.md": "x" }, stored: { settings: { folders: { vocab: "Old" } } } });
		const spy = vi.spyOn(FolderRoles.prototype, "renameFolder").mockRejectedValueOnce(new Error("vault gone"));
		onTestFinished(() => spy.mockRestore());
		folderRow(h, "Vocab").click();
		const input = modal().querySelector<HTMLInputElement>("input");
		if (!input) throw new Error("no input");
		input.value = "New";
		input.dispatchEvent(new Event("input"));
		button(modal(), "Save").click();
		await h.flush();

		expect(h.plugin.settings.folders.vocab).toBe("Old");
		expect(Notice._instances.map((n) => n.message).join(" ")).toContain("vault gone");
		expect(document.querySelector(".modal-container")).toBeNull();
	});

	it("re-reads the template status with the new paths after the template folder moved", async () => {
		const h = await openTab({ files: { "Tpl/vocab.md": "mine" }, stored: { settings: { folders: { templates: "Tpl" } } } });
		openSettingPage(h.tab as never, "Templates");
		await h.flush();
		expect(descOf(h.row("Vocab"))).toBe("Tpl/vocab.md");
		h.tab.hide();
		openSettingTab(h.tab as never);
		await h.flush();

		h.row("Template folder").click();
		const input = modal().querySelector<HTMLInputElement>("input");
		if (!input) throw new Error("no input");
		input.value = "Support/Tpl";
		input.dispatchEvent(new Event("input"));
		button(modal(), "Save").click();
		await h.flush();
		openSettingPage(h.tab as never, "Templates");
		await h.flush();

		expect(h.plugin.settings.folders.templates).toBe("Support/Tpl");
		expect(descOf(h.row("Vocab"))).toBe("Support/Tpl/vocab.md");
		expect(h.row("Vocab").querySelector(".mnb-template-status")?.textContent).toBe("modified");
	});
});
