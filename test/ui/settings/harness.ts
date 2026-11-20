/** Settings tab harness: the real plugin, its real services and the definitions renderer. */

import type { SettingDefinitionItem } from "obsidian";
import { onTestFinished, vi } from "vitest";
import { DEFAULT_FOLDERS } from "../../../src/core/settings";
import ManabiPlugin from "../../../src/main";
import { SettingsTab, type SettingsTabDeps } from "../../../src/ui/settings/SettingsTab";
import { openSettingTab, type App } from "../../__mocks__/obsidian";
import { makeApp, type MakeAppOptions } from "../../helpers/makeApp";

export const MANIFEST = { id: "manabi", name: "Manabi", version: "1.0.0", author: "Marcus Breiden", minAppVersion: "1.15.0", description: "d" };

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
	/** false: build the tab without rendering it (definition-only tests). */
	render?: boolean;
}

export async function openTab(options: HarnessOptions = {}): Promise<Harness> {
	const app = makeApp(options);
	const plugin = new ManabiPlugin(app as never, MANIFEST as never);
	vi.mocked(plugin.loadData).mockResolvedValue(options.stored ?? null);
	await plugin.loadSettings();
	const tab = new SettingsTab(app as never, plugin, { ...plugin.createSettingsTabDeps(), ...options.deps });
	// Closed at test end like the settings modal: a template status load still running is dropped, never outlives teardown.
	onTestFinished(() => tab.hide());
	if (options.render !== false) openSettingTab(tab as never);
	const harness: Harness = {
		app,
		plugin,
		tab,
		row: (name) => rowIn(tab.containerEl, name),
		flush: async () => {
			for (let i = 0; i < 5; i++) await new Promise((resolve) => setTimeout(resolve, 0));
		},
	};
	// The template status loads once after opening and re-renders the tab: wait for it.
	const checking = (): boolean => tab.containerEl.querySelector('[data-setting-name="Templates"] .setting-page-value')?.textContent === "Checking…";
	if (options.render === false) return harness;
	await harness.flush();
	for (let i = 0; i < 50 && checking(); i++) await harness.flush();
	if (checking()) throw new Error("template status did not load");
	return harness;
}

export function rowIn(root: ParentNode, name: string): HTMLElement {
	const el = root.querySelector<HTMLElement>(`[data-setting-name="${name}"]`);
	if (!el) throw new Error(`no setting ${name}`);
	return el;
}

/** A group of the tab by its heading. */
export function groupIn(root: ParentNode, heading: string): HTMLElement {
	const found = Array.from(root.querySelectorAll<HTMLElement>(".setting-group")).find(
		(g) => g.querySelector(".setting-group-heading")?.textContent === heading,
	);
	if (!found) throw new Error(`no group ${heading}`);
	return found;
}

/** The row of a setting by name inside the group with this heading (row names repeat across groups). */
export function groupRow(root: ParentNode, heading: string, name: string): HTMLElement {
	return rowIn(groupIn(root, heading), name);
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

export const LANGUAGE_HINT = "Applies to new notes; existing notes are not changed.";
export const RELOAD_HINT = "Takes effect after you reload Manabi or restart Obsidian.";
export const TEMPLATES = DEFAULT_FOLDERS.templates;

export function controlKeys(items: readonly SettingDefinitionItem[]): string[] {
	return items.flatMap((item) => {
		const nested = "items" in item && item.items ? controlKeys(item.items) : [];
		const own = "control" in item && item.control ? [item.control.key] : [];
		return [...own, ...nested];
	});
}

export function itemNames(items: readonly SettingDefinitionItem[]): string[] {
	return items.flatMap((item) => [
		...("name" in item && typeof item.name === "string" ? [item.name] : []),
		...("heading" in item && item.heading ? [item.heading] : []),
		...("items" in item && item.items ? itemNames(item.items) : []),
	]);
}

export function modal(): HTMLElement {
	const el = document.querySelector<HTMLElement>(".modal-container .modal");
	if (!el) throw new Error("no modal open");
	return el;
}

export function button(root: ParentNode, text: string): HTMLButtonElement {
	const found = Array.from(root.querySelectorAll("button")).find((b) => b.textContent === text);
	if (!found) throw new Error(`no button ${text}`);
	return found;
}
