/**
 * SettingsTab: languages, translation, romaji and notes (SDD ADR-10, mockup v4.2 "Settings"),
 * rendered with the real plugin, services and fake community plugins.
 * One file per topic: vitest keeps every vi.fn of a file alive.
 */

import { describe, expect, it } from "vitest";
import { SR_PLUGIN_URL, TRANSLATE_PLUGIN_URL } from "../../../src/ui/settings/links";
import { BUNDLE_URL_ALLOWLIST } from "../../helpers/staticGuards";
import { descOf, isDisabled, LANGUAGE_HINT, openTab, RELOAD_HINT, typeInto } from "./harness";

describe("SettingsTab languages and translation", () => {
	it.each(["Native language", "English", "Native description first", "English suggestions", "Native-language suggestions"])(
		"AC-17.2 %s states that it applies to new notes only",
		async (name) => {
			const h = await openTab({ plugins: { translate: true } });
			expect(descOf(h.row(name))).toContain(LANGUAGE_HINT);
		},
	);

	it("AC-17.2 the English toggle shows English meaning fields for new notes", async () => {
		const h = await openTab();
		expect(descOf(h.row("English"))).toBe(`Show English meaning fields. ${LANGUAGE_HINT}`);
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
