/** TranslateAdapter over fevol's Translate plugin (SDD ADR-13, PRD Feature 8). */

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createPluginShim } from "../../src/adapters/PluginShim";
import { TRANSLATE_TIMEOUT_MS, createTranslateAdapter } from "../../src/adapters/TranslateAdapter";
import type { TranslateAdapter } from "../../src/core/types";
import type { App, FakeTranslateApi } from "../__mocks__/obsidian";
import { makeApp, type FakeTranslateOptions } from "../helpers/makeApp";

function adapterFor(app: App): TranslateAdapter {
	return createTranslateAdapter(createPluginShim(app as never));
}

function withTranslate(options: FakeTranslateOptions = {}): { app: App; adapter: TranslateAdapter; api: FakeTranslateApi } {
	const app = makeApp({ plugins: { translate: options } });
	const api = app.plugins.plugins["translate"]?.api;
	if (!api) throw new Error("fake translate api missing");
	return { app, adapter: adapterFor(app), api };
}

/** Replaces the fake's translate with one returning `reply`. */
function replying(reply: unknown): { adapter: TranslateAdapter; api: FakeTranslateApi } {
	const { adapter, api } = withTranslate();
	api.translate.mockImplementation(async () => reply as never);
	return { adapter, api };
}

describe("TranslateAdapter.isAvailable", () => {
	it("AC-8.1 is true when canTranslate is a true property", () => {
		expect(withTranslate().adapter.isAvailable()).toBe(true);
	});

	it("AC-8.1 is true when canTranslate is a function returning true", () => {
		expect(withTranslate({ canTranslateAsFunction: true }).adapter.isAvailable()).toBe(true);
	});

	it("is false when canTranslate is false, as property or function", () => {
		expect(withTranslate({ canTranslate: false }).adapter.isAvailable()).toBe(false);
		expect(withTranslate({ canTranslate: false, canTranslateAsFunction: true }).adapter.isAvailable()).toBe(false);
	});

	it("is false when canTranslate throws", () => {
		const { adapter, api } = withTranslate();
		api.canTranslate = () => {
			throw new Error("not configured");
		};

		expect(adapter.isAvailable()).toBe(false);
	});

	it("AC-8.3 is false when the plugin is missing or disabled", () => {
		expect(adapterFor(makeApp()).isAvailable()).toBe(false);
		expect(withTranslate({ enabled: false }).adapter.isAvailable()).toBe(false);
	});

	it("is false without an api object or a translate function", () => {
		const { app, adapter } = withTranslate();
		const plugin = app.plugins.plugins["translate"];
		if (!plugin?.api) throw new Error("fake translate api missing");

		(plugin.api as unknown as Record<string, unknown>)["translate"] = "nope";
		expect(adapter.isAvailable()).toBe(false);

		delete plugin.api;
		expect(adapter.isAvailable()).toBe(false);
	});

	it("follows the plugin being disabled at runtime", () => {
		const { app, adapter } = withTranslate();
		expect(adapter.isAvailable()).toBe(true);

		app.plugins.enabledPlugins.delete("translate");

		expect(adapter.isAvailable()).toBe(false);
	});
});

describe("TranslateAdapter.translate", () => {
	it("AC-8.1 returns the translation, asking with source language auto", async () => {
		const { adapter, api } = withTranslate({ responses: { 食べる: "to eat" } });

		await expect(adapter.translate("食べる", "en")).resolves.toEqual({ ok: true, value: "to eat" });
		expect(api.translate).toHaveBeenCalledTimes(1);
		expect(api.translate.mock.calls[0]?.slice(0, 3)).toEqual(["食べる", "auto", "en"]);
	});

	it("trims the translation", async () => {
		const { adapter } = replying({ status_code: 200, translation: "  essen \n" });

		await expect(adapter.translate("食べる", "de")).resolves.toEqual({ ok: true, value: "essen" });
	});

	it("works when canTranslate is a function", async () => {
		const { adapter } = withTranslate({ canTranslateAsFunction: true, responses: { 犬: "dog" } });

		await expect(adapter.translate("犬", "en")).resolves.toEqual({ ok: true, value: "dog" });
	});

	it("AC-8.3 reports missing without calling a disabled plugin", async () => {
		const { adapter, api } = withTranslate({ enabled: false });

		await expect(adapter.translate("犬", "en")).resolves.toEqual({ ok: false, reason: "missing" });
		expect(api.translate).not.toHaveBeenCalled();
	});

	it("AC-8.3 reports missing when the plugin is not installed or cannot translate", async () => {
		await expect(adapterFor(makeApp()).translate("犬", "en")).resolves.toEqual({ ok: false, reason: "missing" });
		const { adapter, api } = withTranslate({ canTranslate: false });
		await expect(adapter.translate("犬", "en")).resolves.toEqual({ ok: false, reason: "missing" });
		expect(api.translate).not.toHaveBeenCalled();
	});

	it.each([
		["status 500", { status_code: 500, message: "Translation failed" }],
		["status 404", { status_code: 404 }],
		["status 400 with a translation", { status_code: 400, translation: "dog" }],
		["status 300", { status_code: 300, translation: "dog" }],
		["no status code", { translation: "dog" }],
		["an empty translation", { status_code: 200, translation: "  " }],
		["no translation", { status_code: 200 }],
		["a non-string translation", { status_code: 200, translation: 42 }],
		["a non-object reply", "dog"],
		["an undefined reply", undefined],
	])("AC-8.3 reports error for %s", async (_name, reply) => {
		const { adapter } = replying(reply);

		await expect(adapter.translate("犬", "en")).resolves.toEqual({ ok: false, reason: "error" });
	});

	it("accepts any 2xx status", async () => {
		const { adapter } = replying({ status_code: 204, translation: "dog" });

		await expect(adapter.translate("犬", "en")).resolves.toEqual({ ok: true, value: "dog" });
	});

	it("AC-8.3 reports error when the plugin throws or rejects", async () => {
		await expect(withTranslate({ fail: "throw" }).adapter.translate("犬", "en")).resolves.toEqual({
			ok: false,
			reason: "error",
		});
		const { adapter, api } = withTranslate();
		api.translate.mockImplementation(() => {
			throw new Error("sync failure");
		});
		await expect(adapter.translate("犬", "en")).resolves.toEqual({ ok: false, reason: "error" });
	});

	it.each([
		["empty text", "", "en"],
		["blank text", "  ", "en"],
		["an empty target", "犬", ""],
	])("reports error for %s without calling the plugin", async (_name, text, to) => {
		const { adapter, api } = withTranslate();

		await expect(adapter.translate(text, to)).resolves.toEqual({ ok: false, reason: "error" });
		expect(api.translate).not.toHaveBeenCalled();
	});

	it("never calls detect()", async () => {
		const { adapter, api } = withTranslate();

		adapter.isAvailable();
		await adapter.translate("犬", "en");
		await adapter.translate("", "en");

		expect(api.detect).not.toHaveBeenCalled();
	});
});

describe("TranslateAdapter timeout", () => {
	beforeEach(() => {
		vi.useFakeTimers();
	});

	afterEach(() => {
		vi.useRealTimers();
	});

	it("waits 8 seconds", () => {
		expect(TRANSLATE_TIMEOUT_MS).toBe(8000);
	});

	it("AC-8.3 reports timeout when the plugin is slower than 8 s", async () => {
		const { adapter } = withTranslate({ delayMs: TRANSLATE_TIMEOUT_MS + 1000 });

		const pending = adapter.translate("犬", "en");
		await vi.advanceTimersByTimeAsync(TRANSLATE_TIMEOUT_MS);

		await expect(pending).resolves.toEqual({ ok: false, reason: "timeout" });
	});

	it("reports timeout for a plugin that never answers", async () => {
		const { adapter, api } = withTranslate();
		api.translate.mockImplementation(() => new Promise(() => undefined));

		const pending = adapter.translate("犬", "en");
		await vi.advanceTimersByTimeAsync(TRANSLATE_TIMEOUT_MS);

		await expect(pending).resolves.toEqual({ ok: false, reason: "timeout" });
	});

	it("returns a translation that arrives just before the timeout", async () => {
		const { adapter } = withTranslate({ delayMs: TRANSLATE_TIMEOUT_MS - 1, responses: { 犬: "dog" } });

		const pending = adapter.translate("犬", "en");
		await vi.advanceTimersByTimeAsync(TRANSLATE_TIMEOUT_MS - 1);

		await expect(pending).resolves.toEqual({ ok: true, value: "dog" });
	});

	it("clears its timer once the plugin answers", async () => {
		const { adapter } = withTranslate();

		await adapter.translate("犬", "en");

		expect(vi.getTimerCount()).toBe(0);
	});

	it("ignores a rejection that arrives after the timeout", async () => {
		const unhandled = vi.fn();
		process.on("unhandledRejection", unhandled);
		try {
			const { adapter } = withTranslate({ delayMs: TRANSLATE_TIMEOUT_MS * 2, fail: "throw" });

			const pending = adapter.translate("犬", "en");
			await vi.advanceTimersByTimeAsync(TRANSLATE_TIMEOUT_MS * 2);

			await expect(pending).resolves.toEqual({ ok: false, reason: "timeout" });
			await vi.runAllTimersAsync();
			expect(unhandled).not.toHaveBeenCalled();
		} finally {
			process.off("unhandledRejection", unhandled);
		}
	});
});
