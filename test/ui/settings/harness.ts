/** Settings tab harness: the real plugin, its real services and the definitions renderer. */

import { vi } from "vitest";
import ManabiPlugin from "../../../src/main";
import { SettingsTab, type SettingsTabDeps } from "../../../src/ui/settings/SettingsTab";
import { openSettingTab, type App } from "../../__mocks__/obsidian";
import { makeApp, type MakeAppOptions } from "../../helpers/makeApp";

export const MANIFEST = { id: "manabi", name: "Manabi", version: "1.0.0", author: "Marcus Breiden", minAppVersion: "1.13.1", description: "d" };

export interface Harness {
	app: App;
	plugin: ManabiPlugin;
	tab: SettingsTab;
	/** The row of a setting by name. */
	row(name: string): HTMLElement;
	/** Waits for async saves and re-renders. */
	flush(): Promise<void>;
}

export interface HarnessOptions extends MakeAppOptions {
	stored?: unknown;
	deps?: Partial<SettingsTabDeps>;
}

export async function openTab(options: HarnessOptions = {}): Promise<Harness> {
	const app = makeApp(options);
	const plugin = new ManabiPlugin(app as never, MANIFEST as never);
	vi.mocked(plugin.loadData).mockResolvedValue(options.stored ?? null);
	await plugin.loadSettings();
	const tab = new SettingsTab(app as never, plugin, { ...plugin.createSettingsTabDeps(), ...options.deps });
	openSettingTab(tab as never);
	const harness: Harness = {
		app,
		plugin,
		tab,
		row: (name) => rowIn(tab.containerEl, name),
		flush: async () => {
			for (let i = 0; i < 5; i++) await new Promise((resolve) => setTimeout(resolve, 0));
		},
	};
	// The template status loads once after opening and re-renders the tab.
	await harness.flush();
	return harness;
}

export function rowIn(root: ParentNode, name: string): HTMLElement {
	const el = root.querySelector<HTMLElement>(`[data-setting-name="${name}"]`);
	if (!el) throw new Error(`no setting ${name}`);
	return el;
}

export function descOf(row: HTMLElement): string {
	return row.querySelector(".setting-item-description")?.textContent ?? "";
}

export function isDisabled(row: HTMLElement): boolean {
	return row.classList.contains("is-disabled");
}

export function clickToggle(row: HTMLElement): void {
	const toggle = row.querySelector<HTMLElement>("[role=switch]");
	if (!toggle) throw new Error("no toggle");
	toggle.click();
}

export function typeInto(row: HTMLElement, value: string): void {
	const input = row.querySelector<HTMLInputElement>("input");
	if (!input) throw new Error("no input");
	input.value = value;
	input.dispatchEvent(new Event("input"));
}

export function choose(row: HTMLElement, value: string): void {
	const select = row.querySelector<HTMLSelectElement>("select");
	if (!select) throw new Error("no select");
	select.value = value;
	select.dispatchEvent(new Event("change"));
}

export function savedCount(plugin: ManabiPlugin): number {
	return vi.mocked(plugin.saveData).mock.calls.length;
}
