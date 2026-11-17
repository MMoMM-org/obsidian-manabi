/**
 * First run and the home banner (T7.1; PRD Feature 1, AC-14.3): the check
 * runs from onLayoutReady and onUserEnable, binds the set-up dialog, writes
 * nothing to the vault, and the home view follows `initState`.
 */

import { describe, expect, it, vi } from "vitest";
import { Notice, renderCodeBlock } from "./__mocks__/obsidian";
import { createPlugin, loadPlugin, settle } from "./helpers/pluginEnv";

const HOME = "Manabi.md";
const HOME_NOTE = "---\ncssclasses: [manabi-home]\n---\n";
const FRESH = { schemaVersion: 1 };

const modalTitle = (): string | null => document.querySelector(".modal-container .modal-title")?.textContent ?? null;
const modals = (): number => document.querySelectorAll(".modal-container").length;
const offers = (): Notice[] => Notice._instances.filter((n) => n.message.startsWith("Manabi can set up"));

describe("ManabiPlugin first run", () => {
	it("AC-1.1 opens the set-up dialog at its intro on layout-ready in an empty vault", async () => {
		const env = await loadPlugin({ stored: FRESH });
		expect(modalTitle()).toBe("Set up Manabi");
		expect(env.plugin.data.initState).toBe("dismissed");
		expect(env.plugin.saveData).toHaveBeenCalledTimes(1);
	});

	it("AC-1.2 offers initialisation in a notice when notes exist; its button opens the dialog at the preview", async () => {
		await loadPlugin({ stored: FRESH, files: { "Diary/today.md": "hello" } });
		expect(modals()).toBe(0);
		expect(offers()).toHaveLength(1);
		offers()[0]?.messageEl.querySelector("button")?.click();
		expect(modalTitle()).toBe("Initialize vault: preview");
	});

	it("AC-1.1 waits for layout-ready when loaded during startup", async () => {
		const env = await loadPlugin({ stored: FRESH, layoutReady: false });
		expect(modals()).toBe(0);
		expect(env.plugin.saveData).not.toHaveBeenCalled();
		env.app._simulateStartup();
		await settle();
		expect(modalTitle()).toBe("Set up Manabi");
	});

	it("AC-1.3 runs the check from onUserEnable too, and only once with onLayoutReady", async () => {
		const env = await loadPlugin({ stored: FRESH });
		env.plugin.onUserEnable();
		await settle();
		expect(modals()).toBe(1);
		expect(env.plugin.saveData).toHaveBeenCalledTimes(1);
	});

	it("runs the check from onUserEnable when the layout-ready check did not show it", async () => {
		const env = await loadPlugin({ stored: FRESH, layoutReady: false });
		const check = vi.spyOn(env.services().initializer, "checkFirstRun");
		env.plugin.onUserEnable();
		await settle();
		expect(check).toHaveBeenCalledTimes(1);
		expect(modalTitle()).toBe("Set up Manabi");
	});

	it("shows nothing once the vault is set up or the offer was dismissed", async () => {
		for (const initState of ["done", "dismissed"]) {
			const env = await loadPlugin({ stored: { schemaVersion: 1, initState } });
			env.plugin.onUserEnable();
			await settle();
			expect(modals() + offers().length).toBe(0);
			expect(env.plugin.saveData).not.toHaveBeenCalled();
			document.body.empty();
		}
	});

	it("AC-1.7 writes nothing to the vault on load, enable and layout-ready", async () => {
		for (const files of [{}, { "Diary/today.md": "hello" }] as Array<Record<string, string>>) {
			const env = await loadPlugin({ stored: FRESH, files, layoutReady: false });
			env.app._simulateStartup();
			env.plugin.onUserEnable();
			await settle();
			await env.services().index.whenReady();
			expect(env.app.vault.writeLog).toEqual([]);
			document.body.empty();
		}
	});

	it("restores initState when saving the dismissal fails, without an unhandled rejection", async () => {
		const env = createPlugin({ stored: FRESH });
		vi.mocked(env.plugin.saveData).mockRejectedValue(new Error("data.json is read-only"));
		const error = vi.spyOn(console, "error").mockImplementation(() => undefined);
		env.host.load();
		await settle();
		expect(env.plugin.data.initState).toBe("never");
		expect(error).toHaveBeenCalled();
		error.mockRestore();
	});

	it("offers nothing while the stored data comes from a newer schema", async () => {
		const env = await loadPlugin({ stored: { schemaVersion: 2, initState: "never" } });
		env.plugin.onUserEnable();
		await settle();
		expect(modals() + offers().length).toBe(0);
		expect(env.plugin.saveData).not.toHaveBeenCalled();
	});

	it("does not run the check after unload", async () => {
		const env = createPlugin({ stored: FRESH, layoutReady: false });
		env.host.load();
		await settle();
		env.host._runCleanup();
		env.app._simulateStartup();
		env.plugin.onUserEnable();
		await settle();
		expect(modals() + offers().length).toBe(0);
		expect(env.plugin.saveData).not.toHaveBeenCalled();
	});
});

describe("ManabiPlugin home banner", () => {
	async function home(stored: unknown) {
		const env = await loadPlugin({ stored, files: { [HOME]: HOME_NOTE, "Diary/today.md": "hello" } });
		await env.services().index.whenReady();
		const block = await renderCodeBlock(env.app, "manabi-home", "", { sourcePath: HOME });
		await settle();
		const banner = () => block.el.querySelector(".mnb-banner")?.textContent ?? null;
		return { env, block, banner };
	}

	it("AC-14.3 offers Initialize vault until set up, also after the first-run dismissal re-renders it", async () => {
		const { env, banner, block } = await home({ schemaVersion: 1, initState: "never" });
		expect(env.plugin.data.initState).toBe("dismissed");
		expect(banner()).toContain("Initialize vault");
		const button = [...block.el.querySelectorAll("button")].find((b) => b.textContent === "Initialize vault");
		button?.click();
		expect(modalTitle()).toBe("Initialize vault: preview");
	});

	it("AC-14.3 re-renders the home view when initState changes after the dismissal", async () => {
		const env = await loadPlugin({ stored: { schemaVersion: 1, initState: "never" }, files: { "Diary/today.md": "hello" }, layoutReady: false });
		let changes = 0;
		env.services().views.home.onInitStateChange(() => changes++);
		env.app._simulateStartup();
		await settle();
		expect(env.plugin.data.initState).toBe("dismissed");
		expect(changes).toBe(1);
	});

	it("AC-14.3 drops the banner after initialisation marks the vault done", async () => {
		const { env, banner } = await home({ schemaVersion: 1, initState: "dismissed" });
		expect(banner()).not.toBeNull();
		const { initializer } = env.services();
		const planned = initializer.plan();
		if (!planned.ok) throw new Error(planned.error.message);
		const report = await initializer.apply(planned.plan);
		expect(report.failed).toEqual([]);
		await settle();
		expect(env.plugin.data.initState).toBe("done");
		expect(banner()).toBeNull();
	});

	it("keeps the banner and fires no change when saving the done state fails", async () => {
		const { env, banner } = await home({ schemaVersion: 1, initState: "dismissed" });
		let changes = 0;
		env.services().views.home.onInitStateChange(() => changes++);
		const { initializer } = env.services();
		const planned = initializer.plan();
		if (!planned.ok) throw new Error(planned.error.message);
		vi.mocked(env.plugin.saveData).mockImplementation(async (data) => {
			if ((data as { initState?: string }).initState === "done") throw new Error("data.json is read-only");
		});
		const report = await initializer.apply(planned.plan);
		expect(report.failed.map((f) => f.item)).toEqual([null]);
		expect(env.plugin.data.initState).toBe("dismissed");
		expect(changes).toBe(0);
		expect(banner()).not.toBeNull();
	});
});
