/**
 * The plugin's service graph (T7.1; SDD Building Block View). Builds every
 * service once per plugin instance and connects them; `main.ts` keeps only
 * the lifecycle: it adds the components as children, registers the views,
 * commands and processors with these services, and reports settings
 * changes. Constructing the graph reads nothing from the vault and writes
 * nothing (PRD AC-1.7). No module-level state: everything lives on the
 * returned object (hot reload, two instances).
 */

import { parseYaml, stringifyYaml, type App } from "obsidian";
import { createPluginShim, type PluginShim } from "./adapters/PluginShim";
import { createTranslateAdapter } from "./adapters/TranslateAdapter";
import type { ManabiData, Settings } from "./core/settings";
import type { TranslateAdapter } from "./core/types";
import { registry, type KindRegistry } from "./kinds/registry";
import { FolderRoles } from "./services/FolderRoles";
import { Initializer } from "./services/Initializer";
import { Linker } from "./services/Linker";
import { NoteCreator } from "./services/NoteCreator";
import { NoteEditor } from "./services/NoteEditor";
import { ReviewTagToggle } from "./services/ReviewTagToggle";
import { TemplateStore } from "./services/TemplateStore";
import { VaultIndexService } from "./services/VaultIndexService";
import { createAddExampleSentence, openTypePicker, type CommandDeps } from "./ui/commands";
import { openPath } from "./ui/forms/submit";
import type { FormServices } from "./ui/forms/FormView";
import { SetupModal, type SetupDeps, type SetupOptions } from "./ui/modals/SetupModal";
import { TemplateUpdateModal } from "./ui/modals/TemplateDiff";
import type { SidePanelDeps } from "./ui/SidePanelView";
import { createFormActions } from "./ui/views/formActions";
import type { HomeServices, ViewDeps } from "./ui/views/block";

/** What the graph needs from the plugin. */
export interface CompositionHost {
	app: App;
	pluginVersion: string;
	/** The live settings (`plugin.settings`; replaced on an external change). */
	settings: () => Settings;
	/** The live `ManabiData`. */
	data: () => ManabiData;
	/** `plugin.saveSettings()`. */
	save: () => Promise<void>;
	/** `plugin.isReadOnly`: stored data from a newer schema, never saved. */
	readOnly: () => boolean;
}

/** The services the settings tab uses too. */
export interface BaseServices {
	shim: PluginShim;
	translate: TranslateAdapter;
	folders: FolderRoles;
	templates: TemplateStore;
	/** Opens the template update dialog (settings button, once-per-version notice, command). */
	onCheckUpdates: () => void;
}

export interface ManabiServices extends BaseServices {
	kinds: KindRegistry;
	index: VaultIndexService;
	creator: NoteCreator;
	editor: NoteEditor;
	initializer: Initializer;
	forms: FormServices;
	linker: Linker;
	commands: CommandDeps;
	views: ViewDeps;
	sidePanel: SidePanelDeps;
	/** The first-run offer (AC-1.1, AC-1.2); a failed save is logged, never thrown. */
	checkFirstRun: () => Promise<void>;
	/** After a successful save or an external change: home banner and linker follow the settings. */
	settingsChanged: (external: boolean) => void;
}

/** The frontmatter keys the index keeps: the union of the kinds' `out.property` names. */
export function propWhitelist(kinds: Pick<KindRegistry, "all">, settings: Settings): string[] {
	const props = kinds.all(settings).flatMap((kind) => kind.fields.flatMap((field) => (field.out?.property === undefined ? [] : [field.out.property])));
	return [...new Set(props)];
}

export function createBaseServices(host: CompositionHost): BaseServices {
	const { app } = host;
	const shim = createPluginShim(app);
	const folders = new FolderRoles(app, host.settings);
	const templates = new TemplateStore({
		app,
		folders,
		kinds: registry,
		settings: host.settings,
		manifest: () => host.data().templates,
		save: host.save,
		pluginVersion: host.pluginVersion,
		yaml: { parse: (text) => parseYaml(text) as unknown, stringify: (value) => stringifyYaml(value) },
	});
	// The settings button, the command and the once-per-version notice open the same dialog (AC-16.1, AC-16.3).
	const onCheckUpdates = (): void => new TemplateUpdateModal(app, { templates }).open();
	templates.onCheckUpdates = onCheckUpdates;
	return { shim, translate: createTranslateAdapter(shim), folders, templates, onCheckUpdates };
}

export function createServices(host: CompositionHost, base: BaseServices): ManabiServices {
	const { app } = host;
	const { shim, folders, templates, translate } = base;
	const kinds = registry;
	// The index snapshots tagRoot and the folders: a change takes effect after a reload (the settings say so).
	const index = new VaultIndexService(app, { settings: host.settings(), propWhitelist: propWhitelist(kinds, host.settings()) });
	const creator = new NoteCreator({ app, folders, templates, kinds, index, shim, settings: host.settings });
	const editor = new NoteEditor({ app, kinds, shim, settings: host.settings });
	const initializer = new Initializer({ app, folders, templates, data: host.data, save: host.save });
	const forms: FormServices = { app, settings: host.settings, data: host.data, saveData: host.save, kinds, index, creator, editor, folders, translate };
	const linker = new Linker({ index, shim, settings: host.settings });

	const actions = createFormActions(forms, createAddExampleSentence(forms));
	const setupDeps: SetupDeps = {
		initializer,
		folders: () => host.settings().folders,
		openPath: (path) => void openPath(app, path).catch((e: unknown) => console.error("manabi: could not open the note", e)),
		createFirstVocab: () => actions.create("vocab", null),
	};
	const openSetup = (start: SetupOptions["start"]): void => new SetupModal(app, setupDeps, { start }).open();
	initializer.onSetup = () => openSetup("intro");
	initializer.onInitialize = () => openSetup("preview");

	const commands: CommandDeps = {
		forms,
		templates,
		folders,
		reviewTags: new ReviewTagToggle({ app, shim, settings: host.settings }),
		initialize: () => openSetup("preview"),
		checkTemplateUpdates: base.onCheckUpdates,
		readOnly: host.readOnly,
	};
	const initState = createInitStateWatch(host);
	const home: HomeServices = {
		initState: () => host.data().initState,
		initialize: () => initializer.onInitialize?.(),
		onInitStateChange: initState.subscribe,
	};
	const views: ViewDeps = { app, index, settings: host.settings, actions, home };
	const sidePanel: SidePanelDeps = { app, index, settings: host.settings, actions, newNote: () => openTypePicker(commands) };

	// What the trie is built from: a change rebuilds it. The display options only redraw.
	const linkerKey = (): string => {
		const { linker: s, folders } = host.settings();
		return JSON.stringify({ enabled: s.enabled, excludedFolders: s.excludedFolders, kindOrder: s.kindOrder, folders });
	};
	const displayKey = (): string => {
		const { numberedTargets, wordTypes } = host.settings().linker;
		return JSON.stringify({ numberedTargets, wordTypes });
	};
	let appliedLinkerKey = linkerKey();
	let appliedDisplayKey = displayKey();
	return {
		...base,
		kinds,
		index,
		creator,
		editor,
		initializer,
		forms,
		linker,
		commands,
		views,
		sidePanel,
		checkFirstRun: () =>
			initializer.checkFirstRun().then(
				() => undefined,
				(e: unknown) => console.error("manabi: could not save the first-run state", e),
			),
		settingsChanged: (external) => {
			initState.check();
			const key = linkerKey();
			const display = displayKey();
			const rebuild = external || key !== appliedLinkerKey;
			const redraw = display !== appliedDisplayKey;
			appliedLinkerKey = key;
			appliedDisplayKey = display;
			// A rebuild publishes the current display options with the swap.
			if (rebuild) linker.reconfigure().catch((e: unknown) => console.error("manabi: could not rebuild the automatic links", e));
			else if (redraw) linker.refreshDisplay();
		},
	};
}

/** Tells the home views when `initState` changed since the last check (markDone, the first-run dismissal, an external change). */
function createInitStateWatch(host: CompositionHost): { subscribe: (cb: () => void) => () => void; check: () => void } {
	const listeners = new Set<() => void>();
	let seen = host.data().initState;
	return {
		subscribe: (cb) => {
			const listener = (): void => cb();
			listeners.add(listener);
			return () => void listeners.delete(listener);
		},
		check: () => {
			const now = host.data().initState;
			if (now === seen) return;
			seen = now;
			for (const listener of [...listeners]) listener();
		},
	};
}
