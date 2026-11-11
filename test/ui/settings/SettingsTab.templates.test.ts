/**
 * SettingsTab: templates page, read-only data and live plugin state (SDD ADR-10, mockup v4.2 "Settings"),
 * rendered with the real plugin, services and fake community plugins.
 * One file per topic: vitest keeps every vi.fn of a file alive.
 */

import { describe, expect, it, onTestFinished, vi } from "vitest";
import { type Settings } from "../../../src/core/settings";
import type { TemplateStatus } from "../../../src/core/types";
import { TemplateStore } from "../../../src/services/TemplateStore";
import { Notice, TFile, openSettingPage, openSettingTab } from "../../__mocks__/obsidian";
import { button, descOf, isDisabled, openTab, savedCount, TEMPLATES } from "./harness";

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

	it("reads the template status when the Templates page opens, not when the definitions are built", async () => {
		const h = await openTab({ files: { [vocabPath]: "mine" }, render: false });
		const status = vi.spyOn(TemplateStore.prototype, "status");
		onTestFinished(() => status.mockRestore());

		h.tab.update();
		expect(status).not.toHaveBeenCalled();

		openSettingPage(h.tab as never, "Templates");
		await vi.waitFor(() => expect(h.row("Vocab").querySelector(".mnb-template-status")?.textContent).toBe("modified"), { timeout: 5000 });

		expect(status).toHaveBeenCalledTimes(1);
		expect(h.row("Kanji").querySelector(".mnb-template-status")?.textContent).toBe("missing");
	});

	it("drops a template status load that finishes after the tab is closed", async () => {
		const finish: Array<(rows: TemplateStatus[]) => void> = [];
		const templates = { status: () => new Promise<TemplateStatus[]>((resolve) => finish.push(resolve)), restore: vi.fn(), validateAll: vi.fn() };
		const h = await openTab({ deps: { templates: templates as never }, render: false });
		openSettingTab(h.tab as never);
		expect(finish).toHaveLength(1);
		const rebuild = vi.spyOn(h.tab, "getSettingDefinitions");

		h.tab.hide();
		finish[0]?.([]);
		await h.flush();

		expect(rebuild).not.toHaveBeenCalled();
		expect(h.tab.containerEl.childElementCount).toBe(0);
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

		const plain = await templatesPage({}, { onCheckUpdates: undefined });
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
