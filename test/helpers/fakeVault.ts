/**
 * FakeVault — Map-backed behavioural Vault (SDD ADR-14). The mock exports it
 * as `Vault`, and every mock `App` owns one.
 *
 * Semantics kept from Obsidian:
 * - `create` / `createFolder` throw when the path exists or the parent folder
 *   is missing (folders are created segment by segment by callers).
 * - `process` reads, transforms and writes with no await in between, so it is
 *   atomic with respect to other vault calls.
 * - Paths are looked up exactly — an NFD path is not found by its NFC
 *   spelling (callers normalise via `normalizePath`).
 * - `create`, `modify`, `delete`, `rename` events fire synchronously after the
 *   change; `stat.mtime` strictly increases on every write.
 * - `rename` rejects a destination equal to or inside the source before any
 *   mutation.
 *
 * Known stricter than (or unverified against) Obsidian:
 * - `create` / `createFolder` require the parent folder to exist.
 * - `delete(folder)` without `force` throws when the folder is not empty
 *   (real Obsidian's behaviour here is unverified).
 *
 * Test-only API: `seed()` (silent population), `failNext()` (one-shot fault
 * injection), `writeLog` (mutating calls), `trashed`, `contentOf()`.
 */

import { Events } from "../__mocks__/obsidian/events";
import { TAbstractFile, TFile, TFolder, parentPathOf } from "../__mocks__/obsidian/files";

export type VaultOp =
	| "create"
	| "createFolder"
	| "read"
	| "cachedRead"
	| "modify"
	| "process"
	| "delete"
	| "trash"
	| "rename";

export interface VaultWrite {
	op: Exclude<VaultOp, "read" | "cachedRead">;
	path: string;
	newPath?: string;
}

const ROOT_PATH = "/";

function enoent(path: string): Error {
	return new Error(`ENOENT: no such file or directory, '${path}'`);
}

export class FakeVault extends Events {
	configDir = ".obsidian";
	readonly writeLog: VaultWrite[] = [];
	readonly trashed: string[] = [];

	private readonly root = new TFolder(ROOT_PATH);
	private readonly entries = new Map<string, TAbstractFile>();
	private readonly contents = new Map<string, string>();
	private readonly failures = new Map<VaultOp, { error: Error; skip: number }>();
	private lastMtime = 0;

	constructor() {
		super();
		this.root.vault = this;
		this.root.name = "";
	}

	// --- Test API ---

	/** Populate files (and their folders) without events or write-log entries. */
	seed(files: Record<string, string>): void {
		for (const [path, content] of Object.entries(files)) {
			this.ensureFolderSilently(parentPathOf(path));
			const existing = this.entries.get(path);
			if (existing instanceof TFile) {
				this.writeContent(existing, content);
				continue;
			}
			const file = this.attach(new TFile(path)) as TFile;
			file.stat.ctime = this.tick();
			this.writeContent(file, content);
		}
	}

	/** The next call of `op` (after `skip` successful ones) rejects with `error` once, with no side effects. */
	failNext(op: VaultOp, error: Error = new Error(`Injected ${op} failure`), opts: { skip?: number } = {}): void {
		this.failures.set(op, { error, skip: opts.skip ?? 0 });
	}

	contentOf(path: string): string | undefined {
		return this.contents.get(path);
	}

	// --- Lookups ---

	getName(): string {
		return "Test vault";
	}

	getRoot(): TFolder {
		return this.root;
	}

	getAbstractFileByPath(path: string): TAbstractFile | null {
		if (path === "" || path === ROOT_PATH) return this.root;
		return this.entries.get(path) ?? null;
	}

	getFileByPath(path: string): TFile | null {
		const found = this.getAbstractFileByPath(path);
		return found instanceof TFile ? found : null;
	}

	getFolderByPath(path: string): TFolder | null {
		const found = this.getAbstractFileByPath(path);
		return found instanceof TFolder ? found : null;
	}

	getAllLoadedFiles(): TAbstractFile[] {
		return [this.root, ...this.entries.values()];
	}

	getFiles(): TFile[] {
		return [...this.entries.values()].filter((f): f is TFile => f instanceof TFile);
	}

	getMarkdownFiles(): TFile[] {
		return this.getFiles().filter((f) => f.extension === "md");
	}

	// --- Reads ---

	async read(file: TFile): Promise<string> {
		this.consumeFailure("read");
		return this.requireContent(file);
	}

	async cachedRead(file: TFile): Promise<string> {
		this.consumeFailure("cachedRead");
		return this.requireContent(file);
	}

	// --- Writes ---

	async create(path: string, data: string): Promise<TFile> {
		this.consumeFailure("create");
		this.assertFree(path);
		this.requireParent(path);
		const file = this.attach(new TFile(path)) as TFile;
		file.stat.ctime = this.tick();
		this.writeContent(file, data);
		this.log({ op: "create", path });
		this.trigger("create", file);
		return file;
	}

	async createFolder(path: string): Promise<TFolder> {
		this.consumeFailure("createFolder");
		this.assertFree(path, "Folder already exists.");
		this.requireParent(path);
		const folder = this.attach(new TFolder(path)) as TFolder;
		this.log({ op: "createFolder", path });
		this.trigger("create", folder);
		return folder;
	}

	async modify(file: TFile, data: string): Promise<void> {
		this.consumeFailure("modify");
		this.requireContent(file);
		this.writeContent(file, data);
		this.log({ op: "modify", path: file.path });
		this.trigger("modify", file);
	}

	async process(file: TFile, fn: (data: string) => string): Promise<string> {
		this.consumeFailure("process");
		const next = fn(this.requireContent(file));
		this.writeContent(file, next);
		this.log({ op: "process", path: file.path });
		this.trigger("modify", file);
		return next;
	}

	async delete(file: TAbstractFile, force = false): Promise<void> {
		this.consumeFailure("delete");
		this.remove(file, force);
		this.log({ op: "delete", path: file.path });
	}

	async trash(file: TAbstractFile, _system: boolean): Promise<void> {
		this.consumeFailure("trash");
		this.remove(file, true);
		this.trashed.push(file.path);
		this.log({ op: "trash", path: file.path });
	}

	async rename(file: TAbstractFile, newPath: string): Promise<void> {
		this.consumeFailure("rename");
		this.requireAttached(file);
		if (newPath === file.path || newPath.startsWith(`${file.path}/`)) {
			throw new Error(`Cannot move '${file.path}' into itself: '${newPath}'`);
		}
		this.assertFree(newPath, "Destination file already exists!");
		this.requireParent(newPath);
		const oldPath = file.path;
		const moves: Array<[TAbstractFile, string]> = [];
		this.detach(file);
		this.movePaths(file, newPath, moves);
		this.reattach(file);
		this.log({ op: "rename", path: oldPath, newPath });
		for (const [moved, from] of moves) this.trigger("rename", moved, from);
	}

	// --- Internals ---

	private consumeFailure(op: VaultOp): void {
		const failure = this.failures.get(op);
		if (!failure) return;
		if (failure.skip > 0) {
			failure.skip--;
			return;
		}
		this.failures.delete(op);
		throw failure.error;
	}

	private log(entry: VaultWrite): void {
		this.writeLog.push(entry);
	}

	private tick(): number {
		this.lastMtime = Math.max(Date.now(), this.lastMtime + 1);
		return this.lastMtime;
	}

	private assertFree(path: string, message = "File already exists."): void {
		if (path === "" || path === ROOT_PATH || this.entries.has(path)) throw new Error(message);
	}

	private requireParent(path: string): TFolder {
		const parentPath = parentPathOf(path);
		const parent = this.getFolderByPath(parentPath);
		if (!parent) throw enoent(path);
		return parent;
	}

	private requireAttached(file: TAbstractFile): void {
		if (this.entries.get(file.path) !== file) throw enoent(file.path);
	}

	private requireContent(file: TFile): string {
		this.requireAttached(file);
		const content = this.contents.get(file.path);
		if (content === undefined) throw enoent(file.path);
		return content;
	}

	private writeContent(file: TFile, data: string): void {
		this.contents.set(file.path, data);
		file.stat.mtime = this.tick();
		file.stat.size = new TextEncoder().encode(data).length;
	}

	private attach(entry: TAbstractFile): TAbstractFile {
		entry.vault = this;
		this.entries.set(entry.path, entry);
		const parent = this.getFolderByPath(parentPathOf(entry.path)) ?? this.root;
		entry.parent = parent;
		parent.children.push(entry);
		return entry;
	}

	private ensureFolderSilently(path: string): TFolder {
		const existing = this.getFolderByPath(path);
		if (existing) return existing;
		this.ensureFolderSilently(parentPathOf(path));
		return this.attach(new TFolder(path)) as TFolder;
	}

	/** Remove from the parent's children and the path index (with descendants). */
	private detach(entry: TAbstractFile): void {
		if (entry.parent) entry.parent.children = entry.parent.children.filter((c) => c !== entry);
		this.unindex(entry);
	}

	private unindex(entry: TAbstractFile): void {
		this.entries.delete(entry.path);
		if (entry instanceof TFolder) for (const child of entry.children) this.unindex(child);
	}

	private movePaths(entry: TAbstractFile, newPath: string, moves: Array<[TAbstractFile, string]>): void {
		const from = entry.path;
		const content = this.contents.get(from);
		this.contents.delete(from);
		entry._setPath(newPath);
		if (content !== undefined) this.contents.set(newPath, content);
		moves.push([entry, from]);
		if (entry instanceof TFolder) {
			for (const child of entry.children) this.movePaths(child, `${newPath}/${child.name}`, moves);
		}
	}

	private reattach(entry: TAbstractFile): void {
		const parent = this.requireParent(entry.path);
		entry.parent = parent;
		parent.children.push(entry);
		this.reindex(entry);
	}

	private reindex(entry: TAbstractFile): void {
		this.entries.set(entry.path, entry);
		if (entry instanceof TFolder) for (const child of entry.children) this.reindex(child);
	}

	private remove(entry: TAbstractFile, force: boolean): void {
		this.requireAttached(entry);
		if (entry instanceof TFolder && entry.children.length > 0 && !force) {
			throw new Error(`Folder is not empty: '${entry.path}'`);
		}
		const removed: TAbstractFile[] = [];
		const collect = (e: TAbstractFile): void => {
			if (e instanceof TFolder) for (const child of e.children) collect(child);
			removed.push(e);
		};
		collect(entry);
		this.detach(entry);
		// Content outlives the events so listeners (metadata cache) can report the previous state.
		for (const e of removed) this.trigger("delete", e);
		for (const e of removed) this.contents.delete(e.path);
	}
}
