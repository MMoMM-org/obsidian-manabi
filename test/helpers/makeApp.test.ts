/**
 * Self-test of makeApp: one App whose vault, metadata cache, file manager,
 * workspace and plugin registry share state, plus fake integrations
 * (translate, Spaced Repetition, Virtual Linker; SDD ADR-13).
 */

import { describe, expect, it } from "vitest";
import type { TFile } from "../__mocks__/obsidian";
import { takeGuardViolations } from "./guards";
import { makeApp } from "./makeApp";

describe("makeApp wiring", () => {
	it("seeds files that the metadata cache, file manager and workspace all see", async () => {
		const app = makeApp({ files: { "V/食べる.md": "---\nreading: たべる\n---\n" } });
		const file = app.vault.getFileByPath("V/食べる.md") as TFile;

		expect(app.metadataCache.getFileCache(file)?.frontmatter).toEqual({ reading: "たべる" });
		await app.fileManager.processFrontMatter(file, (fm: Record<string, unknown>) => {
			fm["romaji"] = "taberu";
		});
		expect(app.metadataCache.getFileCache(file)?.frontmatter).toMatchObject({ romaji: "taberu" });
		await app.workspace.openLinkText("食べる", "");
		expect(app.workspace.getActiveFile()).toBe(file);
	});

	it("is layout-ready by default and can start before layout-ready", () => {
		expect(makeApp().workspace.layoutReady).toBe(true);
		expect(makeApp({ layoutReady: false }).workspace.layoutReady).toBe(false);
	});

	it("_simulateStartup fires create for existing files before layout-ready", () => {
		const app = makeApp({ files: { "a.md": "", "F/b.md": "" }, layoutReady: false });
		const log: string[] = [];
		app.vault.on("create", (f: unknown) => log.push(`create ${(f as TFile).path}`));
		app.metadataCache.on("resolved", () => log.push("resolved"));
		app.workspace.onLayoutReady(() => log.push("layout-ready"));

		app._simulateStartup();

		expect(log).toEqual(["create F", "create F/b.md", "create a.md", "resolved", "layout-ready"]);
	});

	it("has no third-party plugins unless asked", () => {
		const app = makeApp();

		expect(app.plugins.enabledPlugins.size).toBe(0);
		expect(app.plugins.getPlugin("translate")).toBeNull();
	});
});

describe("fake integrations", () => {
	it("translate exposes the api with canTranslate as a property or a function", async () => {
		const asProperty = makeApp({ plugins: { translate: { responses: { 食べる: "to eat" } } } });
		const asFunction = makeApp({ plugins: { translate: { canTranslateAsFunction: true } } });
		const api = asProperty.plugins.plugins["translate"]?.api;

		expect(asProperty.plugins.enabledPlugins.has("translate")).toBe(true);
		expect(api?.canTranslate).toBe(true);
		expect(typeof asFunction.plugins.plugins["translate"]?.api?.canTranslate).toBe("function");
		await expect(api?.translate("食べる", "ja", "en")).resolves.toEqual({ status_code: 200, translation: "to eat" });
		await expect(api?.translate("飲む", "ja", "de")).resolves.toEqual({ status_code: 200, translation: "[de] 飲む" });
		expect(api?.translate).toHaveBeenCalledTimes(2);
	});

	it("translate can be made to fail", async () => {
		const app = makeApp({ plugins: { translate: { fail: "status" } } });

		await expect(app.plugins.plugins["translate"]?.api?.translate("x", "ja", "en")).resolves.toMatchObject({ status_code: 500 });
	});

	it("translate detect() is a guard violation (DeepL quota)", async () => {
		const app = makeApp({ plugins: { translate: {} } });

		await app.plugins.plugins["translate"]?.api?.detect("x");

		expect(takeGuardViolations()).toEqual([expect.objectContaining({ kind: "translate-detect" })]);
	});

	it("spaced repetition exposes settings at the runtime path", () => {
		const app = makeApp({ plugins: { spacedRepetition: { singleLineCardSeparator: ";;" } } });

		expect(app.plugins.plugins["obsidian-spaced-repetition"]?.data?.settings).toMatchObject({
			singleLineCardSeparator: ";;",
			singleLineReversedCardSeparator: ":::",
			flashcardTags: ["#flashcards"],
		});
	});

	it("virtual linker is registered and enabled", () => {
		const app = makeApp({ plugins: { virtualLinker: true } });

		expect(app.plugins.enabledPlugins.has("virtual-linker")).toBe(true);
		expect(app.plugins.getPlugin("virtual-linker")).not.toBeNull();
	});

	it("an installed but disabled plugin is not returned by getPlugin", () => {
		const app = makeApp({ plugins: { virtualLinker: { enabled: false } } });

		expect(app.plugins.plugins["virtual-linker"]).toBeDefined();
		expect(app.plugins.getPlugin("virtual-linker")).toBeNull();
	});
});
