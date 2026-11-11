/**
 * Workspace, leaves and views (research §6.1).
 *
 * - `getLeaf(false)` reuses the active root leaf unless it is pinned or its
 *   view has `navigation = false` (SDD gotcha for FormView/SidePanelView).
 * - `setViewState` builds views from `plugin.registerView` creators, loads
 *   them and awaits `onOpen`; replacing or detaching calls `onClose` and
 *   unloads the view. Deferred leaves (`_setDeferred`) hold a placeholder
 *   view until `loadIfDeferred()`.
 * - `getActiveFile()` as obsidian.d.ts documents it: the active view's file if
 *   it is a file view, otherwise the most recently active file (so a sidebar
 *   panel or form being active still gives the note); null once deleted.
 * - `requestSaveLayout` / `updateOptions` are recording spies.
 * - `MarkdownView.getMode()` is "source" until `_setMode("preview")`;
 *   `previewMode.rerender` is a recording spy.
 */

import { vi } from "vitest";
import type { FakeVault } from "../../helpers/fakeVault";
import { Component } from "./component";
import { makeObsidianEl } from "./dom";
import { Editor } from "./editor";
import { Events } from "./events";
import { TFile, normalizePath } from "./files";
import type { MetadataCache } from "./metadataCache";

export type Side = "left" | "right";
export type ViewCreator = (leaf: WorkspaceLeaf) => View;

export interface ViewState {
	type: string;
	state?: Record<string, unknown>;
	active?: boolean;
	pinned?: boolean;
}

export interface OpenViewState {
	active?: boolean;
	state?: Record<string, unknown>;
}

/** What a Workspace needs from its App (avoids an import cycle with app.ts). */
export interface WorkspaceHost {
	vault: FakeVault;
	metadataCache: MetadataCache;
	viewCreators: Map<string, ViewCreator>;
}

export class WorkspaceSplit {
	constructor(readonly side: "root" | Side) {}
}

// --- Views ---

export abstract class View extends Component {
	app: WorkspaceHost;
	icon = "document";
	navigation = true;
	leaf: WorkspaceLeaf;
	containerEl = makeObsidianEl("div");
	scope: unknown = null;
	private _state: Record<string, unknown> = {};

	constructor(leaf: WorkspaceLeaf) {
		super();
		this.leaf = leaf;
		this.app = leaf.app;
		this.containerEl.className = "workspace-leaf-content";
	}

	abstract getViewType(): string;

	getDisplayText(): string {
		return this.getViewType();
	}

	getIcon(): string {
		return this.icon;
	}

	getState(): Record<string, unknown> {
		return this._state;
	}

	async setState(state: unknown, _result?: unknown): Promise<void> {
		this._state = (state ?? {}) as Record<string, unknown>;
	}

	async onOpen(): Promise<void> {}
	async onClose(): Promise<void> {}
}

/** A file view's file (null while it shows none); undefined for a view without files (sidebar panel, form). */
function fileOf(view: View | undefined): TFile | null | undefined {
	return (view as { file?: TFile | null } | undefined)?.file;
}

export abstract class ItemView extends View {
	contentEl = makeObsidianEl("div");

	constructor(leaf: WorkspaceLeaf) {
		super(leaf);
		this.contentEl.className = "view-content";
		this.containerEl.appendChild(this.contentEl);
	}

	addAction(icon: string, title: string, callback: (evt: MouseEvent) => unknown): HTMLElement {
		const el = this.containerEl.createDiv({ cls: "view-action", attr: { "aria-label": title, "data-icon": icon } });
		el.addEventListener("click", callback);
		return el;
	}
}

class EmptyView extends ItemView {
	getViewType(): string {
		return "empty";
	}
}

/** Placeholder held by a deferred leaf; reports the target view type. */
class DeferredView extends ItemView {
	constructor(leaf: WorkspaceLeaf, private readonly type: string) {
		super(leaf);
	}
	getViewType(): string {
		return this.type;
	}
}

export type MarkdownViewModeType = "source" | "preview";

/** The Reading-view sub view; `rerender(full)` only records the call. */
export class MarkdownPreviewView {
	rerender = vi.fn((_full?: boolean) => {});
}

export class MarkdownView extends ItemView {
	editor = new Editor();
	file: TFile | null = null;
	previewMode = new MarkdownPreviewView();
	private mode: MarkdownViewModeType = "source";

	getMode(): MarkdownViewModeType {
		return this.mode;
	}

	/** Test hook: switch between editing (source / Live Preview) and Reading view. */
	_setMode(mode: MarkdownViewModeType): void {
		this.mode = mode;
	}

	get data(): string {
		return this.editor.getValue();
	}

	getViewType(): string {
		return "markdown";
	}

	getDisplayText(): string {
		return this.file?.basename ?? "";
	}

	getState(): Record<string, unknown> {
		return this.file ? { file: this.file.path } : {};
	}

	async setState(state: unknown): Promise<void> {
		const path = (state as { file?: string } | undefined)?.file;
		this.file = path ? this.app.vault.getFileByPath(path) : null;
		if (this.file) this.editor.setValue(await this.app.vault.read(this.file));
	}

	getViewData(): string {
		return this.editor.getValue();
	}

	async save(): Promise<void> {
		if (this.file) await this.app.vault.modify(this.file, this.editor.getValue());
	}
}

// --- Leaves ---

export class WorkspaceLeaf {
	view: View;
	pinned = false;
	/** How `getLeaf` created this leaf: "tab" for `true`/"tab", else the pane type; null when reused or a sidebar leaf. */
	_paneType: "tab" | "split" | "window" | null = null;
	private deferred = false;
	private pending: ViewState | null = null;

	constructor(
		readonly app: WorkspaceHost,
		private readonly workspace: Workspace,
		private readonly root: WorkspaceSplit,
	) {
		this.view = new EmptyView(this);
	}

	get isDeferred(): boolean {
		return this.deferred;
	}

	/** Test hook: emulate a leaf restored from the layout but not yet loaded. */
	_setDeferred(deferred: boolean): void {
		this.deferred = deferred;
	}

	getRoot(): WorkspaceSplit {
		return this.root;
	}

	getViewState(): ViewState {
		return { type: this.view.getViewType(), state: this.pending?.state ?? this.view.getState() };
	}

	async setViewState(viewState: ViewState, _eState?: unknown): Promise<void> {
		const creator = this.creatorFor(viewState.type);
		if (this.deferred) {
			this.replaceView(new DeferredView(this, viewState.type));
			this.pending = viewState;
			return;
		}
		this.pending = null;
		const view = creator(this);
		this.replaceView(view);
		view.load();
		await view.setState(viewState.state ?? {});
		await view.onOpen();
		if (viewState.pinned !== undefined) this.pinned = viewState.pinned;
		if (viewState.active) this.workspace.setActiveLeaf(this);
	}

	async loadIfDeferred(): Promise<void> {
		if (!this.deferred) return;
		this.deferred = false;
		const pending = this.pending;
		if (pending) await this.setViewState(pending);
	}

	async openFile(file: TFile, openState: OpenViewState = {}): Promise<void> {
		await this.setViewState({ type: "markdown", state: { ...openState.state, file: file.path }, active: openState.active ?? true });
	}

	setPinned(pinned: boolean): void {
		this.pinned = pinned;
	}

	getDisplayText(): string {
		return this.view.getDisplayText();
	}

	detach(): void {
		this.workspace._removeLeaf(this);
		this.closeView(this.view);
	}

	private creatorFor(type: string): ViewCreator {
		if (type === "empty") return (leaf) => new EmptyView(leaf);
		if (type === "markdown") return (leaf) => new MarkdownView(leaf);
		const creator = this.app.viewCreators.get(type);
		if (!creator) throw new Error(`View type "${type}" is unknown (not registered)`);
		return creator;
	}

	private replaceView(view: View): void {
		const previous = this.view;
		this.view = view;
		this.closeView(previous);
	}

	private closeView(view: View): void {
		void view.onClose();
		view._runCleanup();
	}
}

// --- Workspace ---

export class Workspace extends Events {
	layoutReady = false;
	activeLeaf: WorkspaceLeaf | null = null;
	readonly rootSplit = new WorkspaceSplit("root");
	readonly leftSplit = new WorkspaceSplit("left");
	readonly rightSplit = new WorkspaceSplit("right");
	/** Leaves passed to `revealLeaf`, in order. */
	readonly revealed: WorkspaceLeaf[] = [];
	requestSaveLayout = Object.assign(vi.fn(), { cancel: vi.fn(), run: vi.fn() });
	updateOptions = vi.fn();

	private leaves: WorkspaceLeaf[] = [];
	private readyCallbacks: Array<() => unknown> = [];
	private lastActiveFile: TFile | null = null;

	constructor(private readonly app: WorkspaceHost) {
		super();
	}

	onLayoutReady(callback: () => unknown): void {
		if (this.layoutReady) callback();
		else this.readyCallbacks.push(callback);
	}

	/** Test hook: the app finished restoring the layout. */
	_setLayoutReady(): void {
		if (this.layoutReady) return;
		this.layoutReady = true;
		const callbacks = this.readyCallbacks;
		this.readyCallbacks = [];
		for (const cb of callbacks) cb();
	}

	getLeaf(newLeaf?: boolean | "tab" | "split" | "window"): WorkspaceLeaf {
		if (newLeaf) {
			const leaf = this.createLeaf(this.rootSplit);
			leaf._paneType = newLeaf === true ? "tab" : newLeaf;
			return leaf;
		}
		const reusable = (leaf: WorkspaceLeaf | null): leaf is WorkspaceLeaf =>
			!!leaf && leaf.getRoot() === this.rootSplit && !leaf.pinned && leaf.view.navigation;
		if (reusable(this.activeLeaf)) return this.activeLeaf;
		const other = [...this.leaves].reverse().find(reusable);
		return other ?? this.createLeaf(this.rootSplit);
	}

	getLeftLeaf(_split: boolean): WorkspaceLeaf {
		return this.createLeaf(this.leftSplit);
	}

	getRightLeaf(_split: boolean): WorkspaceLeaf {
		return this.createLeaf(this.rightSplit);
	}

	async ensureSideLeaf(
		type: string,
		side: Side,
		options: { active?: boolean; split?: boolean; reveal?: boolean; state?: Record<string, unknown> } = {},
	): Promise<WorkspaceLeaf> {
		const split = side === "left" ? this.leftSplit : this.rightSplit;
		let leaf = this.getLeavesOfType(type).find((l) => l.getRoot() === split);
		if (!leaf) {
			leaf = this.createLeaf(split);
			await leaf.setViewState({ type, state: options.state, active: options.active });
		}
		if (options.reveal ?? true) await this.revealLeaf(leaf);
		return leaf;
	}

	async revealLeaf(leaf: WorkspaceLeaf): Promise<void> {
		this.revealed.push(leaf);
		await leaf.loadIfDeferred();
	}

	getLeavesOfType(viewType: string): WorkspaceLeaf[] {
		return this.leaves.filter((leaf) => leaf.view.getViewType() === viewType);
	}

	detachLeavesOfType(viewType: string): void {
		for (const leaf of this.getLeavesOfType(viewType)) leaf.detach();
	}

	iterateAllLeaves(callback: (leaf: WorkspaceLeaf) => unknown): void {
		for (const leaf of [...this.leaves]) callback(leaf);
	}

	iterateRootLeaves(callback: (leaf: WorkspaceLeaf) => unknown): void {
		for (const leaf of this.leaves.filter((l) => l.getRoot() === this.rootSplit)) callback(leaf);
	}

	setActiveLeaf(leaf: WorkspaceLeaf, _params?: unknown): void {
		this.activeLeaf = leaf;
		this.trigger("active-leaf-change", leaf);
		const file = fileOf(leaf.view);
		if (file !== undefined && file !== this.lastActiveFile) {
			this.lastActiveFile = file;
			this.trigger("file-open", file);
		}
	}

	/** obsidian.d.ts: the active view's file if it is a file view, otherwise the most recently active file; null once deleted. */
	getActiveFile(): TFile | null {
		const own = fileOf(this.activeLeaf?.view);
		const file = own === undefined ? this.lastActiveFile : own;
		return file && this.app.vault.getFileByPath(file.path) === file ? file : null;
	}

	getActiveViewOfType<T extends View>(type: abstract new (...args: never[]) => T): T | null {
		const view = this.activeLeaf?.view;
		return view instanceof type ? view : null;
	}

	get activeEditor(): { editor: Editor; file: TFile | null } | null {
		const view = this.getActiveViewOfType(MarkdownView);
		return view ? { editor: view.editor, file: view.file } : null;
	}

	async openLinkText(linktext: string, sourcePath: string, newLeaf?: boolean | "tab" | "split" | "window", openViewState?: OpenViewState): Promise<void> {
		let file = this.app.metadataCache.getFirstLinkpathDest(linktext, sourcePath);
		if (!file) file = await this.app.vault.create(normalizePath(`${linktext.split("#")[0] ?? linktext}.md`), "");
		await this.getLeaf(newLeaf).openFile(file, { active: true, ...openViewState });
	}

	/** Internal: called by WorkspaceLeaf.detach. */
	_removeLeaf(leaf: WorkspaceLeaf): void {
		this.leaves = this.leaves.filter((l) => l !== leaf);
		if (this.activeLeaf === leaf) this.activeLeaf = null;
	}

	private createLeaf(split: WorkspaceSplit): WorkspaceLeaf {
		const leaf = new WorkspaceLeaf(this.app, this, split);
		this.leaves.push(leaf);
		return leaf;
	}
}
