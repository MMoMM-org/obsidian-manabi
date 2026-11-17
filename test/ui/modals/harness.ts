/**
 * Modal test harness (T5.2): the fake app with the real FolderRoles,
 * TemplateStore and Initializer, plus DOM queries scoped to the open modal.
 * Nothing in core, kinds or the index is mocked.
 */

import YAML from "yaml";
import type { App } from "../../__mocks__/obsidian";
import { makeApp } from "../../helpers/makeApp";
import { defaultData, type FolderRole, type ManabiData } from "../../../src/core/settings";
import { hashTemplate } from "../../../src/core/template/hash";
import type { TemplateId } from "../../../src/core/types";
import type { Yaml } from "../../../src/core/yaml";
import { createRegistry } from "../../../src/kinds/registry";
import { FolderRoles } from "../../../src/services/FolderRoles";
import { Initializer } from "../../../src/services/Initializer";
import { TEMPLATE_IDS } from "../../../src/services/TemplateCatalogue";
import { TemplateStore } from "../../../src/services/TemplateStore";

export const FOLDERS: Record<FolderRole, string> = {
	vocab: "Pillars/Vocab",
	kanji: "Pillars/Kanji",
	grammar: "Pillars/Grammar",
	collections: "Pillars/Collections",
	notes: "Personal/Notes",
	books: "Materials/Books",
	exercises: "Materials/Exercises",
	templates: "Support/Templates",
	home: "",
};

const yamlPort: Yaml = { parse: (text) => YAML.parse(text) as unknown, stringify: (value) => YAML.stringify(value) };

export interface ModalEnv {
	app: App;
	data: ManabiData;
	folders: FolderRoles;
	store: TemplateStore;
	init: Initializer;
	writes: () => number;
}

export function modalEnv(files: Record<string, string> = {}): ModalEnv {
	const app = makeApp({ files });
	const data = defaultData();
	data.settings.folders = { ...FOLDERS };
	const save = async (): Promise<void> => undefined;
	const folders = new FolderRoles(app as never, () => data.settings);
	const store = new TemplateStore({
		app: app as never,
		folders,
		kinds: createRegistry({}),
		settings: () => data.settings,
		manifest: () => data.templates,
		save,
		pluginVersion: "1.0.0",
		yaml: yamlPort,
	});
	const init = new Initializer({ app: app as never, folders, templates: store, data: () => data, save });
	return { app, data, folders, store, init, writes: () => app.vault.writeLog.length };
}

export const templatePath = (id: TemplateId): string => `${FOLDERS.templates}/${id}.md`;

/**
 * Every template written as Manabi's current default, then per id:
 * `update` = an older text Manabi wrote, `modified` = a user edit of an older default, `missing` = no file.
 */
export async function seedTemplates(env: ModalEnv, states: Partial<Record<TemplateId, "update" | "modified" | "missing">>): Promise<void> {
	const files: Record<string, string> = {};
	for (const id of TEMPLATE_IDS) {
		const bundled = env.store.bundledText(id);
		const state = states[id];
		const old = `old ${id}\n${bundled}`;
		const text = state === "update" ? old : state === "modified" ? `${old}my edit\n` : bundled;
		if (state !== "missing") files[templatePath(id)] = text;
		env.data.templates.entries[id] = { writtenHash: await hashTemplate(state === undefined ? bundled : old), skippedHashes: [] };
	}
	env.app.vault.seed(files);
}

/** The open modal's container; throws when none is open. */
export function modal(): HTMLElement {
	const el = document.querySelector<HTMLElement>(".modal-container");
	if (el === null) throw new Error("no modal open");
	return el;
}

export function title(): string {
	return modal().querySelector(".modal-title")?.textContent ?? "";
}

export function buttons(): string[] {
	return Array.from(modal().querySelectorAll("button"), (b) => b.textContent ?? "");
}

export function button(text: string): HTMLButtonElement {
	const found = Array.from(modal().querySelectorAll("button")).find((b) => b.textContent === text);
	if (found === undefined) throw new Error(`no button ${text}; have ${buttons().join(" | ")}`);
	return found;
}

export function click(el: Element): void {
	el.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true }));
}

export function texts(selector: string): string[] {
	return Array.from(modal().querySelectorAll(selector), (el) => el.textContent ?? "");
}

export async function settle(times = 6): Promise<void> {
	for (let i = 0; i < times; i++) await new Promise((r) => setTimeout(r, 0));
}

/** A promise released from outside: holds an async call pending. */
export function gate(): { wait: Promise<void>; release: () => void } {
	let release = (): void => undefined;
	const wait = new Promise<void>((resolve) => (release = resolve));
	return { wait, release };
}

export function typeInto(input: HTMLInputElement, value: string): void {
	input.value = value;
	input.dispatchEvent(new Event("input", { bubbles: true }));
}
