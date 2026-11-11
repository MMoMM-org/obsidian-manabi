/**
 * One rendered `manabi-*` code block (PRD AC-13.1, AC-13.4; SDD
 * Implementation Gotchas). A `MarkdownRenderChild` per block: Obsidian
 * unloads it on every section re-render, which drops its index subscription
 * and listeners. It shows "Loading index…" until the index is ready, reads
 * the host note from the index (never the stale `ctx.frontmatter`),
 * re-renders only for changes of the host or the block's own `affects`, and
 * shows a render error inside the block.
 */

import { Component, MarkdownRenderChild, type App } from "obsidian";
import type { ManabiData, Settings } from "../../core/settings";
import { nfc } from "../../core/text";
import type { IndexChange, IndexReader, KindId, NoteSummary, Value, VaultIndex } from "../../core/types";
import { ViewDataError, renderBlockError, renderLoading } from "./shared";

/** What the view buttons do; wired by T5.3 / T7.1 (`createFormActions`). */
export interface ViewActions {
	/** Opens the edit form of the note. */
	edit(path: string): void;
	/** Opens a create form; `host` (a book or chapter note) becomes the locked context. */
	create(kind: KindId, host: string | null, prefill?: Record<string, Value>): void;
	addExampleSentence(path: string): void;
}

/**
 * What the home view needs besides the index (PRD AC-14.3). T7.1 wires it:
 * `initState` reads `data.initState`, `initialize` starts the set-up flow
 * (`initializer.onInitialize`), and `onInitStateChange` must fire after the
 * Initializer marks the vault done and after the first-run offer is dismissed.
 */
export interface HomeServices {
	initState(): ManabiData["initState"];
	initialize(): void;
	/** Calls `cb` whenever `initState` changes; returns the unsubscribe. */
	onInitStateChange(cb: () => void): () => void;
}

export type ViewIndex = IndexReader & Pick<VaultIndex, "subscribe"> & { whenReady(): Promise<void> };

export interface ViewDeps {
	app: App;
	index: ViewIndex;
	settings: () => Settings;
	actions: ViewActions;
	home: HomeServices;
}

/** One render of a block. */
export interface BlockView {
	readonly deps: ViewDeps;
	readonly el: HTMLElement;
	/** Owns this render's listeners and rendered markdown; unloaded on the next render. */
	readonly scope: Component;
	/** The host note's current path. */
	readonly path: string;
	/** The code block's text. */
	readonly source: string;
	host(): NoteSummary | undefined;
}

export interface BlockDef {
	language: string;
	/** Builds the block into `view.el`; throw a `ViewDataError` for invalid note data. */
	render(view: BlockView): void;
	/** Besides changes of the host note itself: does this change alter the block? */
	affects?(change: IndexChange, view: BlockView): boolean;
	/** Further events that re-render the block, registered on `owner`; `view()` gives the current state. */
	watch?(view: () => BlockView, owner: Component, rerender: () => void): void;
}

function samePath(a: string, b: string): boolean {
	return nfc(a) === nfc(b);
}

/** Every summary a change reports, old and new. */
export function changedNotes(change: IndexChange): NoteSummary[] {
	return [...change.added, ...change.removed, ...change.changed.flatMap((c) => [c.old, c.new])];
}

export class ManabiBlockChild extends MarkdownRenderChild {
	private path: string;
	private scope: Component | null = null;
	private active = false;
	/** The host summary of the last render; the build's first publish repeats it. */
	private rendered: NoteSummary | undefined;

	constructor(
		containerEl: HTMLElement,
		private readonly def: BlockDef,
		private readonly deps: ViewDeps,
		sourcePath: string,
		private readonly source: string,
	) {
		super(containerEl);
		this.path = sourcePath;
	}

	onload(): void {
		this.active = true;
		// tracked from the start, so a rename while the index loads is not missed
		this.registerEvent(
			this.deps.app.vault.on("rename", (file, oldPath) => {
				if (samePath(oldPath, this.path)) this.path = file.path;
			}),
		);
		if (this.deps.index.state === "ready") {
			this.start();
			return;
		}
		renderLoading(this.containerEl);
		void this.deps.index.whenReady().then(() => {
			if (this.active) this.start();
		});
	}

	onunload(): void {
		this.active = false;
		this.scope = null;
	}

	private start(): void {
		this.register(this.deps.index.subscribe({}, (change) => this.onChange(change)));
		this.def.watch?.(() => this.view(), this, () => this.render());
		this.render();
	}

	private onChange(change: IndexChange): void {
		const touchesHost = changedNotes(change).some((n) => samePath(n.path, this.path)) && this.deps.index.get(this.path) !== this.rendered;
		if (touchesHost || this.def.affects?.(change, this.view()) === true) this.render();
	}

	private render(): void {
		if (this.scope !== null) this.removeChild(this.scope);
		this.scope = this.addChild(new Component());
		const el = this.containerEl;
		this.rendered = this.deps.index.get(this.path);
		el.empty();
		try {
			this.def.render(this.view());
		} catch (error) {
			el.empty();
			if (!(error instanceof ViewDataError)) console.error(`manabi: ${this.def.language} view failed`, error);
			renderBlockError(el, error);
		}
	}

	private view(): BlockView {
		const { deps, path, source } = this;
		return { deps, el: this.containerEl, scope: this.scope ?? this, path, source, host: () => deps.index.get(path) };
	}
}
