/** PluginShim: guarded, lazy access to `app.plugins` (SDD ADR-13). */

import { describe, expect, it } from "vitest";
import { createPluginShim, isVirtualLinkerEnabled, type PluginShim } from "../../src/adapters/PluginShim";
import { fakeVirtualLinkerPlugin, makeApp } from "../helpers/makeApp";

function shimOf(app: unknown): PluginShim {
	return createPluginShim(app as never);
}

describe("PluginShim", () => {
	it("returns an enabled plugin", () => {
		const app = makeApp({ plugins: { virtualLinker: true } });

		const shim = shimOf(app);

		expect(shim.isEnabled("virtual-linker")).toBe(true);
		expect(shim.getPlugin("virtual-linker")).toBe(app.plugins.plugins["virtual-linker"]);
	});

	it("returns null for an installed but disabled plugin", () => {
		const shim = shimOf(makeApp({ plugins: { virtualLinker: { enabled: false } } }));

		expect(shim.isEnabled("virtual-linker")).toBe(false);
		expect(shim.getPlugin("virtual-linker")).toBeNull();
	});

	it("returns null for a plugin that is not installed", () => {
		const shim = shimOf(makeApp());

		expect(shim.isEnabled("translate")).toBe(false);
		expect(shim.getPlugin("translate")).toBeNull();
	});

	it("returns null for an enabled id without a loaded plugin object", () => {
		const app = makeApp();
		app.plugins.enabledPlugins.add("ghost");

		expect(shimOf(app).getPlugin("ghost")).toBeNull();
	});

	it("returns null when app.plugins is absent", () => {
		const shim = shimOf({});

		expect(shim.isEnabled("translate")).toBe(false);
		expect(shim.getPlugin("translate")).toBeNull();
	});

	it.each([
		["plugins is not an object", { plugins: "nope" }],
		["plugins is null", { plugins: null }],
		["enabledPlugins is missing", { plugins: { plugins: { translate: {} } } }],
		["enabledPlugins has no has()", { plugins: { enabledPlugins: ["translate"], plugins: { translate: {} } } }],
		["the plugin map is missing", { plugins: { enabledPlugins: new Set(["translate"]) } }],
		["the plugin entry is not an object", { plugins: { enabledPlugins: new Set(["translate"]), plugins: { translate: 42 } } }],
	])("returns null when the registry is malformed: %s", (_name, app) => {
		expect(shimOf(app).getPlugin("translate")).toBeNull();
	});

	it("returns null when reading the registry throws", () => {
		const app = {
			get plugins(): unknown {
				throw new Error("boom");
			},
		};

		const shim = shimOf(app);

		expect(shim.isEnabled("translate")).toBe(false);
		expect(shim.getPlugin("translate")).toBeNull();
	});

	it("looks the plugin up on every call, so runtime toggles are seen", () => {
		const app = makeApp();
		const shim = shimOf(app);
		expect(shim.getPlugin("virtual-linker")).toBeNull();

		app.plugins._install(fakeVirtualLinkerPlugin());
		expect(shim.getPlugin("virtual-linker")).not.toBeNull();

		app.plugins.enabledPlugins.delete("virtual-linker");
		expect(shim.getPlugin("virtual-linker")).toBeNull();
	});
});

describe("isVirtualLinkerEnabled", () => {
	it("AC-10.6 is true while Virtual Linker is enabled", () => {
		expect(isVirtualLinkerEnabled(shimOf(makeApp({ plugins: { virtualLinker: true } })))).toBe(true);
	});

	it("AC-10.6 is false when Virtual Linker is disabled or absent", () => {
		expect(isVirtualLinkerEnabled(shimOf(makeApp({ plugins: { virtualLinker: { enabled: false } } })))).toBe(false);
		expect(isVirtualLinkerEnabled(shimOf(makeApp()))).toBe(false);
	});
});

describe("PluginShim.openPluginSettings", () => {
	it("opens the settings window on the plugin's tab", () => {
		const app = makeApp();
		const shim = shimOf(app);

		expect(shim.canOpenPluginSettings()).toBe(true);
		expect(shim.openPluginSettings("virtual-linker")).toBe(true);
		expect(app.setting._opened).toEqual({ open: true, tabId: "virtual-linker" });
	});

	it.each([
		["no settings registry", (app: Record<string, unknown>) => delete app["setting"]],
		["no openTabById", (app: Record<string, unknown>) => (app["setting"] = { open: () => undefined })],
		["a registry that is not an object", (app: Record<string, unknown>) => (app["setting"] = 3)],
	])("is unavailable with %s", (_label, damage) => {
		const app = makeApp() as unknown as Record<string, unknown>;
		damage(app);
		const shim = shimOf(app);

		expect(shim.canOpenPluginSettings()).toBe(false);
		expect(shim.openPluginSettings("virtual-linker")).toBe(false);
	});

	it("reports false when opening throws", () => {
		const app = makeApp();
		app.setting.openTabById = () => {
			throw new Error("boom");
		};
		expect(shimOf(app).openPluginSettings("virtual-linker")).toBe(false);
	});
});
