/**
 * Linker service (SDD ADR-4, Integration Points "Linker ↔ VaultIndexService"):
 * owns the link trie built from vocab, kanji and grammar titles and aliases,
 * patches it from index changes and rebuilds it, time-sliced into a fresh trie
 * with an atomic swap, only when `reconfigure()` is called after a settings
 * change (kind order included); display options only republish the snapshot
 * through `refreshDisplay()`. Word types are resolved from the live index by
 * `config.wordTypeOf` (spec 006 ADR-1); a strict word type change of a vocab
 * note republishes without touching the trie (ADR-4). The Live Preview facet
 * and the Reading-view post-processor read `config` and `shouldLink`, and redraw on `onChange`. A note refused for its
 * size gets one notice per session (decision 2026-11-11 D2).
 * Add it with `plugin.addChild(...)` so unload stops a rebuild and the subscription.
 */

import { Component, Notice } from "obsidian";
import type { PluginShim } from "../adapters/PluginShim";
import { isVirtualLinkerEnabled } from "../adapters/PluginShim";
import { LINK_KIND_IDS, LinkTrie, type LinkKind, type LinkTerm } from "../core/linker/trie";
import { WORD_TYPES, strictVocabType, type WordTypeDisplay } from "../core/linker/wordType";
import type { Settings } from "../core/settings";
import { nfc } from "../core/text";
import type { IndexChange, KindId, NoteSummary, VaultIndex, VocabType } from "../core/types";
import { isIndexExcluded } from "../kinds/registry";

/** Kinds whose notes are link targets. */
export const LINK_KINDS: readonly LinkKind[] = LINK_KIND_IDS;

function isLinkKind(kind: KindId | null): kind is LinkKind {
	return kind !== null && (LINK_KINDS as readonly string[]).includes(kind);
}

/** Notes above this size are not linked (SDD Quality Requirements). */
export const MAX_LINKED_NOTE_BYTES = 500 * 1024;

/** Shown once per note and session when a note is too large to link. */
export const TOO_LARGE_NOTICE = "Automatic links are off for this note because it is larger than 500 KB.";

const DEFAULT_SLICE_BUDGET_MS = 8;
const TRAILING_SLASHES = /\/+$/;

export type LinkerSettings = Pick<Settings, "linker" | "folders" | "tagRoot">;

/** How links are drawn; changing it redraws without a rebuild. */
export interface LinkerDisplay {
	readonly numberedTargets: boolean;
	readonly wordTypes: WordTypeDisplay;
}

/** Immutable snapshot for the editor facet; a new object on every change. */
export interface LinkerConfig {
	readonly enabled: boolean;
	readonly trie: LinkTrie;
	readonly display: LinkerDisplay;
	/** Strict word type of an indexed vocab note (live index, current tag root); null for anything else. */
	readonly wordTypeOf: (path: string) => VocabType | null;
	/** Increases on every patch, swap and display refresh. */
	readonly version: number;
}

export type LinkDecision = { link: true } | { link: false; reason: "disabled" | "excluded" | "too-large" };

export interface LinkerOptions {
	index: Pick<VaultIndex, "subscribe" | "byKind" | "get"> & { whenReady(): Promise<void> };
	shim: PluginShim;
	/** Read on load and on every `reconfigure()`. */
	settings: () => LinkerSettings;
	/** Work per rebuild slice before yielding; default 8 ms. */
	sliceBudgetMs?: number;
	/** Millisecond clock; default `performance.now`. */
	now?: () => number;
}

/** Automatic links on: the stored choice, else off while Virtual Linker is enabled (AC-10.6). */
export function effectiveLinkerEnabled(linker: Settings["linker"], shim: PluginShim): boolean {
	return linker.enabled ?? !isVirtualLinkerEnabled(shim);
}

/** One trie with the settings it was built for. */
interface Generation {
	readonly enabled: boolean;
	readonly trie: LinkTrie;
	readonly excludedFolders: readonly string[];
	readonly templates: Pick<Settings, "folders">;
	readonly tagRoot: string;
}

interface Rebuild {
	readonly next: Generation;
	timer: number | null;
	readonly finish: () => void;
}

export class Linker extends Component {
	private current: Generation;
	private rebuild: Rebuild | null = null;
	private snapshot: LinkerConfig;
	private readonly listeners = new Set<(config: LinkerConfig) => void>();
	private readonly now: () => number;
	private readonly sliceBudgetMs: number;
	private builds = 0;
	/** Too-large notes already told about in this session (Live Preview and Reading view share it). */
	private readonly tooLargeNoticed = new Set<string>();
	private unloaded = false;

	constructor(private readonly options: LinkerOptions) {
		super();
		this.now = options.now ?? (() => performance.now());
		this.sliceBudgetMs = options.sliceBudgetMs ?? DEFAULT_SLICE_BUDGET_MS;
		this.current = this.generation();
		this.snapshot = { ...this.served(), version: 0 };
	}

	// ── Read side ───────────────────────────────────────────────────────

	get config(): LinkerConfig {
		return this.snapshot;
	}

	get enabled(): boolean {
		return this.current.enabled;
	}

	get trie(): LinkTrie {
		return this.current.trie;
	}

	/** Completed builds (initial build included); patches never count. */
	get rebuildCount(): number {
		return this.builds;
	}

	get rebuilding(): boolean {
		return this.rebuild !== null;
	}

	/**
	 * Whether a document at `path` of `size` bytes gets automatic links, and
	 * why not. Asked by the renderers for the note they draw; the first
	 * too-large answer for a path in this session shows `TOO_LARGE_NOTICE`.
	 */
	shouldLink(path: string, size: number): LinkDecision {
		if (!this.current.enabled) return { link: false, reason: "disabled" };
		if (isExcludedDocument(path, this.current)) return { link: false, reason: "excluded" };
		if (size > MAX_LINKED_NOTE_BYTES) {
			this.noticeTooLarge(path);
			return { link: false, reason: "too-large" };
		}
		return { link: true };
	}

	/** Called after every swap, patch and display refresh; returns the unsubscribe. */
	onChange(cb: (config: LinkerConfig) => void): () => void {
		this.listeners.add(cb);
		return () => this.listeners.delete(cb);
	}

	// ── Lifecycle ───────────────────────────────────────────────────────

	onload(): void {
		this.register(this.options.index.subscribe({ kinds: [...LINK_KINDS] }, (change) => this.patch(change)));
		void this.options.index.whenReady().then(() => this.reconfigure());
	}

	onunload(): void {
		this.unloaded = true;
		this.cancelRebuild();
		this.listeners.clear();
		this.tooLargeNoticed.clear();
	}

	/**
	 * Rebuilds from the index with the current settings into a fresh trie and
	 * swaps it in when done; the old trie is served meanwhile. Resolves on the
	 * swap, or at once when superseded by a later call or unloaded.
	 */
	reconfigure(): Promise<void> {
		this.cancelRebuild();
		if (this.unloaded) return Promise.resolve();
		const next = this.generation();
		const paths = next.enabled ? LINK_KINDS.flatMap((kind) => this.options.index.byKind(kind).map((s) => s.path)) : [];
		return new Promise((resolve) => {
			const rebuild: Rebuild = { next, timer: null, finish: resolve };
			let i = 0;
			const step = (): void => {
				rebuild.timer = null;
				const sliceStart = this.now();
				while (i < paths.length) {
					const summary = this.options.index.get(paths[i++]!);
					if (summary) setTarget(next, summary);
					if (this.now() - sliceStart >= this.sliceBudgetMs) break;
				}
				if (i < paths.length) rebuild.timer = window.setTimeout(step, 0);
				else this.swap(rebuild);
			};
			this.rebuild = rebuild;
			rebuild.timer = window.setTimeout(step, 0);
		});
	}

	/** Publishes a new snapshot when the display options changed; never rebuilds. */
	refreshDisplay(): void {
		if (this.unloaded || sameDisplay(this.display(), this.snapshot.display)) return;
		this.publish();
	}

	// ── Internals ───────────────────────────────────────────────────────

	private noticeTooLarge(path: string): void {
		const key = nfc(path);
		if (this.unloaded || this.tooLargeNoticed.has(key)) return;
		this.tooLargeNoticed.add(key);
		new Notice(TOO_LARGE_NOTICE);
	}

	private generation(): Generation {
		const settings = this.options.settings();
		return {
			enabled: effectiveLinkerEnabled(settings.linker, this.options.shim),
			trie: new LinkTrie({ kindOrder: settings.linker.kindOrder }),
			excludedFolders: settings.linker.excludedFolders.map(folderPrefix).filter((prefix) => prefix !== "/"),
			templates: { folders: { ...settings.folders } },
			tagRoot: settings.tagRoot,
		};
	}

	private display(): LinkerDisplay {
		const { numberedTargets, wordTypes } = this.options.settings().linker;
		return { numberedTargets, wordTypes: copyWordTypes(wordTypes) };
	}

	/** Bound once, so every snapshot carries the same function; reads the served generation's tag root. */
	private readonly wordTypeOf = (path: string): VocabType | null => {
		const summary = this.options.index.get(path);
		return summary?.kind === "vocab" ? strictVocabType(summary.tags, this.current.tagRoot) : null;
	};

	private served(): Omit<LinkerConfig, "version"> {
		return { enabled: this.current.enabled, trie: this.current.trie, display: this.display(), wordTypeOf: this.wordTypeOf };
	}

	private swap(rebuild: Rebuild): void {
		this.rebuild = null;
		this.current = rebuild.next;
		this.builds++;
		this.publish();
		rebuild.finish();
	}

	private cancelRebuild(): void {
		const rebuild = this.rebuild;
		if (rebuild === null) return;
		this.rebuild = null;
		if (rebuild.timer !== null) window.clearTimeout(rebuild.timer);
		rebuild.finish();
	}

	/** Applies an index change to the served trie and to the one being built. */
	private patch(change: IndexChange): void {
		if (this.rebuild) patchGeneration(this.rebuild.next, change);
		if (patchGeneration(this.current, change)) this.publish();
	}

	private publish(): void {
		this.snapshot = { ...this.served(), version: this.snapshot.version + 1 };
		for (const listener of this.listeners) listener(this.snapshot);
	}
}

/** Applies `change` to `generation`'s trie; false when nothing could have changed. */
function patchGeneration(generation: Generation, change: IndexChange): boolean {
	if (!generation.enabled) return false;
	let touched = false;
	for (const summary of change.added) touched = setTarget(generation, summary) || touched;
	for (const summary of change.removed) {
		generation.trie.removeNote(summary.path);
		touched = true;
	}
	for (const { old, new: next, dirty } of change.changed) {
		if (!dirty.has("path") && !dirty.has("aliases") && !dirty.has("kind")) {
			touched = (dirty.has("tags") && wordTypeChanged(generation, old, next)) || touched;
			continue;
		}
		if (old.path !== next.path) generation.trie.removeNote(old.path);
		if (!setTarget(generation, next)) generation.trie.removeNote(next.path);
		touched = true;
	}
	return touched;
}

/** A vocab note whose strict word type changed (ADR-4): links redraw, the trie stays. */
function wordTypeChanged(generation: Generation, old: NoteSummary, next: NoteSummary): boolean {
	return (
		next.kind === "vocab" &&
		!isExcludedDocument(next.path, generation) &&
		strictVocabType(old.tags, generation.tagRoot) !== strictVocabType(next.tags, generation.tagRoot)
	);
}

/** A copy, so later in-place settings edits are seen as a change; `satisfies` keeps settings and display in step. */
function copyWordTypes(wordTypes: Settings["linker"]["wordTypes"]): WordTypeDisplay {
	const { enabled, verb, noun, adjective, adverb } = wordTypes;
	return { enabled, verb: { ...verb }, noun: { ...noun }, adjective: { ...adjective }, adverb: { ...adverb } } satisfies WordTypeDisplay;
}

function sameDisplay(a: LinkerDisplay, b: LinkerDisplay): boolean {
	const x = a.wordTypes;
	const y = b.wordTypes;
	return (
		a.numberedTargets === b.numberedTargets &&
		x.enabled === y.enabled &&
		WORD_TYPES.every((type) => x[type].enabled === y[type].enabled && x[type].color === y[type].color)
	);
}

/** Sets `summary`'s terms when it is a link target of `generation`; false when it is not one. */
function setTarget(generation: Generation, summary: NoteSummary): boolean {
	if (!isLinkKind(summary.kind) || isExcludedDocument(summary.path, generation)) return false;
	const terms: LinkTerm[] = [{ key: summary.title, source: "title" }];
	for (const alias of summary.aliases) terms.push({ key: alias, source: "alias" });
	generation.trie.setNote(summary.path, terms, summary.kind);
	return true;
}

function isExcludedDocument(path: string, generation: Generation): boolean {
	if (isIndexExcluded(path, generation.templates)) return true;
	const normalized = nfc(path);
	return generation.excludedFolders.some((prefix) => normalized.startsWith(prefix));
}

function folderPrefix(folder: string): string {
	return `${nfc(folder).replace(TRAILING_SLASHES, "")}/`;
}
