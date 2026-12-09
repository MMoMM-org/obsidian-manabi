/**
 * Commands, menus and ribbon test setup (T5.3): the real form services from
 * `formEnv` plus a real TemplateStore and FolderRoles, registered on a mock
 * plugin as T7.1 will do. Commands run through `app.commands`.
 */

import YAML from "yaml";
import { MarkdownView, Menu, Plugin, TFolder } from "../__mocks__/obsidian";
import { formEnv, settle, type FormEnv, type FormEnvOptions } from "../helpers/formView";
import type { Yaml } from "../../src/core/yaml";
import { registry } from "../../src/kinds/registry";
import { createPluginShim } from "../../src/adapters/PluginShim";
import { FolderRoles } from "../../src/services/FolderRoles";
import { ReviewTagToggle } from "../../src/services/ReviewTagToggle";
import { TemplateStore } from "../../src/services/TemplateStore";
import { SIDE_PANEL_VIEW_TYPE, SidePanelView } from "../../src/ui/SidePanelView";
import { createAddExampleSentence, registerCommands, registerMenus, registerRibbon, type CommandDeps, type RibbonHandle } from "../../src/ui/commands";
import { createFormActions } from "../../src/ui/views/formActions";

export const PLUGIN_ID = "manabi";
const yamlPort: Yaml = { parse: (text) => YAML.parse(text) as unknown, stringify: (value) => YAML.stringify(value) };

export interface CommandEnv extends FormEnv {
	plugin: Plugin;
	deps: CommandDeps;
	ribbon: RibbonHandle;
	initializeCalls: () => number;
	updateCalls: () => number;
	/** Makes the settings read-only, as for data from a newer schema. */
	setReadOnly(readOnly: boolean): void;
	/** Runs `manabi:<id>`; false when the command is unavailable. */
	run(id: string): Promise<boolean>;
	/** Opens a note in the active leaf and returns its view. */
	openNote(path: string): Promise<MarkdownView>;
	/** Fires `file-menu` for a folder or file and returns the menu. */
	fileMenu(path: string): Menu;
	/** Fires `editor-menu` for the active note and returns the menu. */
	editorMenu(view: MarkdownView): Menu;
}

export async function commandEnv(opts: FormEnvOptions = {}): Promise<CommandEnv> {
	const env = await formEnv({ indexDebounceMs: 0, ...opts });
	const plugin = new Plugin(env.app, { id: PLUGIN_ID, name: "Manabi" });
	const settings = () => env.settings;
	const folders = new FolderRoles(env.app as never, settings);
	const templates = new TemplateStore({ app: env.app as never, folders, kinds: registry, settings, manifest: () => env.data.templates, save: async () => {}, pluginVersion: "1.0.0", yaml: yamlPort });
	let initializeCalls = 0;
	let updateCalls = 0;
	let readOnly = false;
	const deps: CommandDeps = {
		forms: env.services,
		templates,
		folders,
		reviewTags: new ReviewTagToggle({ app: env.app as never, shim: createPluginShim(env.app as never), settings }),
		initialize: () => void initializeCalls++,
		checkTemplateUpdates: () => void updateCalls++,
		readOnly: () => readOnly,
	};
	const addExampleSentence = createAddExampleSentence(env.services);
	env.app.viewCreators.set(SIDE_PANEL_VIEW_TYPE, (leaf) => {
		const actions = createFormActions(env.services, addExampleSentence);
		return new SidePanelView(leaf as never, { app: env.app as never, index: env.index, settings, actions, newNote: () => undefined }) as never;
	});
	registerCommands(plugin as never, deps);
	registerMenus(plugin as never, deps);
	const ribbon = registerRibbon(plugin as never, deps);
	return {
		...env,
		plugin,
		deps,
		ribbon,
		initializeCalls: () => initializeCalls,
		updateCalls: () => updateCalls,
		setReadOnly: (value) => {
			readOnly = value;
		},
		run: async (id) => {
			const ran = env.app.commands.executeCommandById(`${PLUGIN_ID}:${id}`);
			await settle(6);
			return ran;
		},
		openNote: async (path) => {
			const file = env.app.vault.getFileByPath(path);
			if (file === null) throw new Error(`no file ${path}`);
			const leaf = env.app.workspace.getLeaf(false);
			await leaf.openFile(file);
			return leaf.view as MarkdownView;
		},
		fileMenu: (path) => {
			const menu = new Menu();
			const entry = env.app.vault.getAbstractFileByPath(path);
			if (entry === null) throw new Error(`no entry ${path}`);
			env.app.workspace.trigger("file-menu", menu, entry, "file-explorer");
			return menu;
		},
		editorMenu: (view) => {
			const menu = new Menu();
			env.app.workspace.trigger("editor-menu", menu, view.editor, view);
			return menu;
		},
	};
}

export { TFolder, settle };

/** The open modal's suggestion rows (type picker, placeholder picker). */
export function pickerRows(): HTMLElement[] {
	return Array.from(document.querySelectorAll<HTMLElement>(".modal-container .suggestion-item"));
}

export async function choose(text: string): Promise<void> {
	await settle();
	const row = pickerRows().find((r) => r.textContent?.includes(text));
	if (row === undefined) throw new Error(`no row ${text}; have ${pickerRows().map((r) => r.textContent).join(" | ")}`);
	row.click();
	await settle(6);
}

export function titleOf(env: FormEnv): string[] {
	return env.forms().map((f) => f.getDisplayText());
}
