/**
 * VaultIndexService: the plugin-owned read model (SDD ADR-3). Builds the
 * index store from the metadata cache in time-sliced steps once the layout is
 * ready and the cache has resolved, keeps it current from `changed`, `deleted`,
 * vault `rename` and `create`, and publishes the merged diff of each 250 ms
 * window to subscribers. Never reads note text (SDD Quality Requirements).
 * Add it with `plugin.addChild(...)` so unload stops the build and the events.
 * Single-use: after `unload()` a second `load()` does not rebuild; create a
 * new service instead.
 */

import { Component, TFile, debounce, getAllTags, type App, type CachedMetadata, type TAbstractFile } from "obsidian";
import { createChangeAccumulator } from "../core/index/changes";
import { createIndexStore, type IndexStore, type NoteInput } from "../core/index/store";
import type { Settings } from "../core/settings";
import type { IndexChange, IndexFilter, KindId, NoteSummary, VaultIndex } from "../core/types";
import { classifier, isIndexExcluded } from "../kinds/registry";

export interface VaultIndexServiceOptions {
	/** Read once at construction: a later change takes effect after a reload. */
	settings: Pick<Settings, "tagRoot" | "folders">;
	/** Frontmatter keys kept in `NoteSummary.props` (the kinds' `out.property`). */
	propWhitelist: readonly string[];
	/** Work per build slice before yielding; default 8 ms. */
	sliceBudgetMs?: number;
	/** Change event window; default 250 ms. */
	debounceMs?: number;
	/** Millisecond clock; default `performance.now`. */
	now?: () => number;
}

export interface BuildStats {
	notes: number;
	slices: number;
	longestSliceMs: number;
	/** From the first slice to ready, yields included. */
	durationMs: number;
}

const DEFAULT_SLICE_BUDGET_MS = 8;
const DEFAULT_DEBOUNCE_MS = 250;

export class VaultIndexService extends Component implements VaultIndex {
	private readonly store: IndexStore;
	/** Snapshot of the settings the index classifies with (reload needed after a change). */
	private readonly classifySettings: Pick<Settings, "tagRoot" | "folders">;
	private readonly pending = createChangeAccumulator();
	private readonly flush: () => void;
	private readonly cancelFlush: () => void;
	private readonly now: () => number;
	private readonly sliceBudgetMs: number;
	private readonly ready: Promise<void>;
	private resolveReady: () => void = () => undefined;
	private layoutReady = false;
	private resolved = false;
	private started = false;
	private cancelled = false;
	private sliceTimer: number | null = null;
	private stats: BuildStats | null = null;

	constructor(
		private readonly app: App,
		private readonly options: VaultIndexServiceOptions,
	) {
		super();
		this.classifySettings = { tagRoot: options.settings.tagRoot, folders: { ...options.settings.folders } };
		this.store = createIndexStore({ classify: classifier(this.classifySettings), propWhitelist: options.propWhitelist });
		this.now = options.now ?? (() => performance.now());
		this.sliceBudgetMs = options.sliceBudgetMs ?? DEFAULT_SLICE_BUDGET_MS;
		const flush = debounce(() => this.store.publish(this.pending.take()), options.debounceMs ?? DEFAULT_DEBOUNCE_MS);
		this.flush = () => void flush();
		this.cancelFlush = () => void flush.cancel();
		this.ready = new Promise((resolve) => (this.resolveReady = resolve));
	}

	// ── VaultIndex ──────────────────────────────────────────────────────

	get state(): VaultIndex["state"] {
		return this.store.state;
	}

	/** Statistics of the finished build; null while building. */
	get lastBuild(): BuildStats | null {
		return this.stats;
	}

	/**
	 * Resolves once the build is complete (at once when it already is). Never
	 * resolves when the service is unloaded before the build finishes.
	 */
	whenReady(): Promise<void> {
		return this.ready;
	}

	get(path: string): NoteSummary | undefined {
		return this.store.get(path);
	}

	byKind(k: KindId): readonly NoteSummary[] {
		return this.store.byKind(k);
	}

	byTag(tag: string): readonly NoteSummary[] {
		return this.store.byTag(tag);
	}

	findByName(name: string, kinds?: KindId[]): NoteSummary[] {
		return this.store.findByName(name, kinds);
	}

	bookByCode(code: string): NoteSummary | undefined {
		return this.store.bookByCode(code);
	}

	chapterByCode(code: string): NoteSummary | undefined {
		return this.store.chapterByCode(code);
	}

	chaptersOf(bookCode: string): NoteSummary[] {
		return this.store.chaptersOf(bookCode);
	}

	subscribe(filter: IndexFilter, cb: (c: IndexChange) => void): () => void {
		return this.store.subscribe(filter, cb);
	}

	// ── Lifecycle ───────────────────────────────────────────────────────

	onload(): void {
		// Enabled after startup: the cache is warm and `resolved` may not come again.
		this.resolved = this.app.workspace.layoutReady;
		this.registerEvent(this.app.metadataCache.on("resolved", () => this.onStartSignal("resolved")));
		this.app.workspace.onLayoutReady(() => this.onStartSignal("layout"));
	}

	onunload(): void {
		this.cancelled = true;
		if (this.sliceTimer !== null) window.clearTimeout(this.sliceTimer);
		this.sliceTimer = null;
		this.cancelFlush();
	}

	private onStartSignal(signal: "resolved" | "layout"): void {
		if (signal === "resolved") this.resolved = true;
		else this.layoutReady = true;
		if (this.started || this.cancelled) return;
		// `resolved` can come before onload (an empty or small vault: live 1.15.0) and not again;
		// a cache entry for every note means the cache is warm anyway.
		if (signal === "layout") this.resolved ||= this.cacheIsWarm();
		if (!this.resolved || !this.layoutReady) return;
		this.started = true;
		this.registerUpdates();
		this.build(this.app.vault.getMarkdownFiles());
	}

	private cacheIsWarm(): boolean {
		return this.app.vault.getMarkdownFiles().every((file) => this.app.metadataCache.getFileCache(file) !== null);
	}

	// ── Build ───────────────────────────────────────────────────────────

	private build(files: readonly TFile[]): void {
		const stats: BuildStats = { notes: files.length, slices: 0, longestSliceMs: 0, durationMs: 0 };
		let next = 0;
		let startedAt: number | null = null;
		const step = (): void => {
			this.sliceTimer = null;
			if (this.cancelled) return;
			const sliceStart = this.now();
			startedAt ??= sliceStart;
			next = this.slice(files, next, sliceStart);
			stats.slices++;
			stats.longestSliceMs = Math.max(stats.longestSliceMs, this.now() - sliceStart);
			if (next < files.length) this.sliceTimer = window.setTimeout(step, 0);
			else this.finishBuild(stats, startedAt);
		};
		this.sliceTimer = window.setTimeout(step, 0);
	}

	/** Indexes files from `from` until the slice budget is used; returns the next index. */
	private slice(files: readonly TFile[], from: number, sliceStart: number): number {
		let i = from;
		while (i < files.length) {
			const file = files[i++];
			// a file deleted since the snapshot is no longer in the vault
			if (file !== undefined && this.app.vault.getFileByPath(file.path) === file) this.index(file);
			if (this.now() - sliceStart >= this.sliceBudgetMs) break;
		}
		return i;
	}

	private finishBuild(stats: BuildStats, startedAt: number): void {
		stats.durationMs = this.now() - startedAt;
		this.stats = stats;
		this.store.markReady();
		this.resolveReady();
	}

	// ── Incremental updates ─────────────────────────────────────────────

	private registerUpdates(): void {
		const { metadataCache, vault } = this.app;
		this.registerEvent(metadataCache.on("changed", (file) => this.index(file)));
		this.registerEvent(metadataCache.on("deleted", (file) => this.record(this.store.remove(file.path))));
		this.registerEvent(vault.on("rename", (file, oldPath) => this.onRename(file, oldPath)));
		// registered after layout-ready, so the startup replay of every file is not seen
		this.registerEvent(vault.on("create", (file) => file instanceof TFile && this.index(file)));
	}

	/** Upserts a note from its cache; a missing cache waits for `changed`. */
	private index(file: TFile): void {
		if (!this.indexable(file)) return;
		const cache = this.app.metadataCache.getFileCache(file);
		if (cache !== null) this.record(this.store.upsert(noteInput(file, cache)));
	}

	private onRename(file: TAbstractFile, oldPath: string): void {
		// folders: every moved file gets its own rename event
		if (!(file instanceof TFile)) return;
		const cache = this.indexable(file) ? this.app.metadataCache.getFileCache(file) : null;
		this.record(cache === null ? this.store.remove(oldPath) : this.store.rename(oldPath, noteInput(file, cache)));
	}

	private indexable(file: TFile): boolean {
		return file.extension === "md" && !isIndexExcluded(file.path, this.classifySettings);
	}

	private record(change: IndexChange): void {
		if (change.added.length === 0 && change.removed.length === 0 && change.changed.length === 0) return;
		this.pending.add(change);
		this.flush();
	}
}

function noteInput(file: TFile, cache: CachedMetadata): NoteInput {
	return { path: file.path, mtime: file.stat.mtime, tags: getAllTags(cache) ?? [], frontmatter: cache.frontmatter };
}
