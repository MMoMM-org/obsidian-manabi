/**
 * FormView test setup: one fake App with the real services (index, folder
 * roles, templates, NoteCreator, NoteEditor, Translate adapter), the form
 * view type registered as T5.3 / T7.1 will do, and a deterministic timer
 * (`clock.advance(ms)`) as the form store's `schedule`.
 */

import YAML from "yaml";
import { MarkdownView, type App, type WorkspaceLeaf } from "../__mocks__/obsidian";
import { makeApp, type MakeAppOptions } from "./makeApp";
import { harnessFor, type FormHarness } from "./formHarness";
import { manualClock, settingsWith } from "../kinds/fixtures";
import { createPluginShim } from "../../src/adapters/PluginShim";
import { createTranslateAdapter } from "../../src/adapters/TranslateAdapter";
import type { Schedule } from "../../src/core/form/store";
import { defaultData, type ManabiData, type Settings } from "../../src/core/settings";
import type { Yaml } from "../../src/core/yaml";
import { registry } from "../../src/kinds/registry";
import { FolderRoles } from "../../src/services/FolderRoles";
import { NoteCreator } from "../../src/services/NoteCreator";
import { NoteEditor } from "../../src/services/NoteEditor";
import { TemplateStore } from "../../src/services/TemplateStore";
import { VaultIndexService } from "../../src/services/VaultIndexService";
import { FORM_VIEW_TYPE, FormView, openForm, type FormServices, type FormTarget } from "../../src/ui/forms/FormView";

export const TEST_FOLDERS = { vocab: "Vocab", kanji: "Kanji", grammar: "Grammar", collections: "Collections", notes: "Notes", books: "Books", exercises: "Exercises" };

const yamlPort: Yaml = { parse: (text) => YAML.parse(text) as unknown, stringify: (value) => YAML.stringify(value) };

export interface FormEnvOptions {
	files?: Record<string, string>;
	settings?: Parameters<typeof settingsWith>[0];
	plugins?: MakeAppOptions["plugins"];
	/** Default true; false keeps the index building until `startIndex()`. */
	indexReady?: boolean;
	data?: (data: ManabiData) => void;
	/** Leave `schedule` unset, so the view uses the window's timers. */
	windowTimers?: boolean;
	/** Replace parts of the services (e.g. a failing `saveData`). */
	services?: (services: FormServices) => FormServices;
	/** Index change window; default the service's 250 ms (views tests use 0). */
	indexDebounceMs?: number;
}

export interface FormEnv {
	app: App;
	services: FormServices;
	settings: Settings;
	data: ManabiData;
	saves: () => number;
	clock: ReturnType<typeof manualClock>;
	/** Scheduled callbacks that neither ran nor were cancelled. */
	liveTimers: () => number;
	index: VaultIndexService;
	/** The real TemplateStore the creator renders with. */
	templates: TemplateStore;
	startIndex: () => Promise<void>;
	open: (target: FormTarget) => Promise<FormView | null>;
	/** The form views currently open, in leaf order. */
	forms: () => FormView[];
	h: (view: FormView) => FormHarness;
	/** Paths open in markdown leaves. */
	openNotes: () => string[];
}

function propWhitelist(settings: Settings): string[] {
	const props = registry.all(settings).flatMap((k) => k.fields.map((f) => f.out?.property));
	return [...new Set(props.filter((p): p is string => p !== undefined))];
}

export async function formEnv(opts: FormEnvOptions = {}): Promise<FormEnv> {
	const ready = opts.indexReady ?? true;
	const app = makeApp({ files: opts.files, plugins: opts.plugins, layoutReady: ready });
	const settings = settingsWith({ ...opts.settings, folders: { ...defaultData().settings.folders, ...TEST_FOLDERS, templates: "Templates", ...opts.settings?.folders } });
	const data = defaultData();
	data.settings = settings;
	opts.data?.(data);
	let saves = 0;
	const shim = createPluginShim(app as never);
	const folders = new FolderRoles(app as never, () => settings);
	const index = new VaultIndexService(app as never, { settings, propWhitelist: propWhitelist(settings), ...(opts.indexDebounceMs === undefined ? {} : { debounceMs: opts.indexDebounceMs }) });
	index.load();
	const templates = new TemplateStore({ app: app as never, folders, kinds: registry, settings: () => settings, manifest: () => data.templates, save: async () => {}, pluginVersion: "1.0.0", yaml: yamlPort });
	const clock = manualClock();
	let live = 0;
	const schedule: Schedule = (fn, ms) => {
		let done = false;
		live++;
		const cancel = clock.schedule(() => {
			done = true;
			live--;
			fn();
		}, ms);
		return () => {
			if (!done) live--;
			done = true;
			cancel();
		};
	};
	const base: FormServices = {
		app: app as never,
		settings: () => settings,
		data: () => data,
		saveData: async () => {
			saves++;
		},
		kinds: registry,
		index,
		creator: new NoteCreator({ app: app as never, folders, templates, kinds: registry, index, shim, settings: () => settings }),
		editor: new NoteEditor({ app: app as never, kinds: registry, shim, settings: () => settings }),
		folders,
		translate: createTranslateAdapter(shim),
		...(opts.windowTimers === true ? {} : { schedule }),
	};
	const services = opts.services ? opts.services(base) : base;
	app.viewCreators.set(FORM_VIEW_TYPE, (leaf) => {
		const view = new FormView(leaf as never, services);
		document.body.appendChild(view.containerEl);
		return view as never;
	});
	const startIndex = async () => {
		if (!app.workspace.layoutReady) app._simulateStartup();
		await index.whenReady();
	};
	if (ready) await index.whenReady();
	const leaves = (): WorkspaceLeaf[] => {
		const out: WorkspaceLeaf[] = [];
		app.workspace.iterateAllLeaves((l) => out.push(l));
		return out;
	};
	return {
		app,
		services,
		settings,
		data,
		saves: () => saves,
		clock,
		liveTimers: () => live,
		index,
		templates,
		startIndex,
		open: (target) => openForm(services, target),
		forms: () => leaves().map((l) => l.view).filter((v): v is never => (v as unknown) instanceof FormView) as FormView[],
		h: (view) => harnessFor(view.containerEl),
		openNotes: () => leaves().flatMap((l) => (l.view instanceof MarkdownView && l.view.file ? [l.view.file.path] : [])),
	};
}

/** Lets pending promises (and the index's 0 ms slices) settle. */
export async function settle(times = 3): Promise<void> {
	for (let i = 0; i < times; i++) await new Promise<void>((r) => setTimeout(r, 0));
}
