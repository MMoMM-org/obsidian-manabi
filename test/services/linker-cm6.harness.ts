/**
 * Harness for the Live Preview linker (T6.2): a real CM6 `EditorView` in jsdom
 * with the extensions `registerLivePreviewLinker` registered on a fake plugin,
 * Obsidian's state fields, and a tiny stream language whose node names match
 * Obsidian's (`inline-code`, `hmd-internal-link`). `workspace.updateOptions()`
 * reconfigures the view with the registered extensions, as Obsidian does.
 * `realLinker` puts a real `Linker` behind the renderers where settings matter.
 */

import { StreamLanguage } from "@codemirror/language";
import { EditorSelection, EditorState, StateEffect, type Extension } from "@codemirror/state";
import { EditorView } from "@codemirror/view";
import { tags } from "@lezer/highlight";
import { vi } from "vitest";
import { App, Plugin, createMockTFile, editorInfoField, editorLivePreviewField, type FakeMarkdownFileInfo } from "../__mocks__/obsidian";
import { createPluginShim } from "../../src/adapters/PluginShim";
import { LinkTrie } from "../../src/core/linker/trie";
import { defaultData, type Settings } from "../../src/core/settings";
import type { VocabType } from "../../src/core/types";
import { Linker, type LinkDecision, type LinkerConfig, type LinkerDisplay } from "../../src/services/Linker";
import { VaultIndexService } from "../../src/services/VaultIndexService";
import { linkerDisplay } from "../helpers/linkerDisplay";
import { makeApp } from "../helpers/makeApp";
import { registerLivePreviewLinker, type LinkerFeed, type LivePreviewLinkerOptions } from "../../src/services/linker-cm6";

/** Inline code, wiki links and bold, named like Obsidian's HyperMD tokens. */
export const testMarkdown = StreamLanguage.define<null>({
	startState: () => null,
	tokenTable: { "inline-code": tags.monospace, "hmd-internal-link": tags.link, strong: tags.strong },
	token(stream) {
		if (stream.match(/^`[^`]*`/)) return "inline-code";
		if (stream.match(/^\[\[[^\]]*\]\]/)) return "hmd-internal-link";
		if (stream.match(/^\*\*[^*]*\*\*/)) return "strong";
		stream.next();
		return null;
	},
});

export function trieOf(notes: Record<string, string[]>): LinkTrie {
	const trie = new LinkTrie();
	for (const [path, keys] of Object.entries(notes)) {
		trie.setNote(path, keys.map((key, i) => ({ key, source: i === 0 ? "title" : "alias" })), "vocab");
	}
	return trie;
}

/**
 * Stand-in for `Linker`'s read side: a real trie, a decision, change listeners
 * and a live word type lookup (`wordTypes`, path → strict vocab type).
 */
export class FeedLinker implements LinkerFeed {
	config: LinkerConfig;
	decision: LinkDecision = { link: true };
	readonly listeners = new Set<(config: LinkerConfig) => void>();
	readonly asked: Array<[string, number]> = [];
	readonly wordTypes: Map<string, VocabType>;

	constructor(notes: Record<string, string[]>, wordTypes: Record<string, VocabType> = {}) {
		this.wordTypes = new Map(Object.entries(wordTypes));
		const wordTypeOf = (path: string): VocabType | null => this.wordTypes.get(path) ?? null;
		this.config = { enabled: true, trie: trieOf(notes), display: linkerDisplay(), wordTypeOf, version: 0 };
	}

	shouldLink(path: string, size: number): LinkDecision {
		this.asked.push([path, size]);
		return this.decision;
	}

	onChange(cb: (config: LinkerConfig) => void): () => void {
		this.listeners.add(cb);
		return () => this.listeners.delete(cb);
	}

	/** Publishes a new snapshot, like a patch or swap. */
	publish(notes: Record<string, string[]>): void {
		this.config = { ...this.config, trie: trieOf(notes), version: this.config.version + 1 };
		this.notify();
	}

	/** Publishes a word type change of a vocab note, like `Linker` after a tag change (trie unchanged). */
	publishWordType(path: string, type: VocabType | null): void {
		if (type === null) this.wordTypes.delete(path);
		else this.wordTypes.set(path, type);
		this.config = { ...this.config, version: this.config.version + 1 };
		this.notify();
	}

	/** Publishes new display settings, like `Linker.refreshDisplay`. */
	publishDisplay(display: LinkerDisplay): void {
		this.config = { ...this.config, display, version: this.config.version + 1 };
		this.notify();
	}

	private notify(): void {
		for (const listener of this.listeners) listener(this.config);
	}
}

export interface RealLinker {
	app: App;
	linker: Linker;
	/** A harness feed serving the real linker's snapshot and deciding through it. */
	feed(): FeedLinker;
	unload(): void;
}

/** A real `Linker` over a real index of `files`, with `change` applied to the default settings; resolves once built. */
export async function realLinker(files: Record<string, string>, change: (settings: Settings) => void = () => {}): Promise<RealLinker> {
	const app = makeApp({ files });
	const settings = defaultData().settings;
	change(settings);
	const index = new VaultIndexService(app as never, { settings, propWhitelist: [], debounceMs: 0 });
	index.load();
	const linker = new Linker({ index, shim: createPluginShim(app as never), settings: () => settings });
	linker.load();
	await vi.waitFor(() => {
		if (linker.rebuildCount < 1) throw new Error("initial build pending");
	});
	const feed = (): FeedLinker => {
		const fed = new FeedLinker({});
		fed.config = linker.config;
		fed.shouldLink = (path, size) => linker.shouldLink(path, size);
		return fed;
	};
	return { app, linker, feed, unload: () => (linker.unload(), index.unload()) };
}

export interface EditorOptions {
	doc: string;
	notes?: Record<string, string[]>;
	/** Word types of vocab notes (path → type) for a new `FeedLinker`. */
	wordTypes?: Record<string, VocabType>;
	/** Path of the note in the editor; null for no file. */
	path?: string | null;
	size?: number;
	livePreview?: boolean;
	/** Cursor offset; default the end of the document. */
	cursor?: number;
	linker?: FeedLinker;
	options?: LivePreviewLinkerOptions;
}

export interface Editor {
	app: App;
	plugin: Plugin;
	linker: FeedLinker;
	view: EditorView;
	info: FakeMarkdownFileInfo;
	/** Rendered automatic links. */
	links(): HTMLAnchorElement[];
	moveCursor(pos: number): void;
	/** Switches between Live Preview and source mode (reconfigures the editor). */
	setLivePreview(on: boolean): void;
	destroy(): void;
}

export function mountEditor(opts: EditorOptions): Editor {
	const app = new App();
	const plugin = new Plugin(app, { id: "manabi", name: "Manabi" });
	const linker = opts.linker ?? new FeedLinker(opts.notes ?? {}, opts.wordTypes);
	registerLivePreviewLinker(plugin as never, linker, opts.options);
	const path = opts.path === undefined ? "Diary/Today.md" : opts.path;
	const info: FakeMarkdownFileInfo = {
		app,
		file: path === null ? null : createMockTFile({ path, stat: { size: opts.size ?? opts.doc.length } }),
		hoverPopover: null,
	};
	let livePreview = opts.livePreview ?? true;
	const extensions = (): Extension[] => [
		testMarkdown,
		editorLivePreviewField.init(() => livePreview),
		editorInfoField.init(() => info),
		app.editorExtensions as Extension[],
	];
	const state = EditorState.create({
		doc: opts.doc,
		selection: EditorSelection.cursor(opts.cursor ?? opts.doc.length),
		extensions: extensions(),
	});
	const parent = document.body.createDiv();
	const view = new EditorView({ state, parent });
	const reconfigure = (): void => view.dispatch({ effects: StateEffect.reconfigure.of(extensions()) });
	app.workspace.updateOptions.mockImplementation(reconfigure);
	return {
		app,
		plugin,
		linker,
		view,
		info,
		links: () => [...view.contentDOM.querySelectorAll<HTMLAnchorElement>("a.mnb-auto-link")],
		moveCursor: (pos) => view.dispatch({ selection: EditorSelection.cursor(pos) }),
		setLivePreview: (on) => {
			livePreview = on;
			reconfigure();
		},
		destroy: () => {
			view.destroy();
			plugin._runCleanup();
		},
	};
}
