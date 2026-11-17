/**
 * TAbstractFile / TFile / TFolder with real parent/children links and names
 * derived from the path, plus `normalizePath` with a switchable NFC step
 * (research §6.1) to emulate the NFD regression.
 */

export interface FileStats {
	ctime: number;
	mtime: number;
	size: number;
}

export abstract class TAbstractFile {
	vault: unknown = {};
	path: string;
	name: string;
	parent: TFolder | null = null;

	constructor(path: string) {
		this.path = path;
		this.name = nameOf(path);
	}

	/** Test hook used by FakeVault on rename. */
	_setPath(path: string): void {
		this.path = path;
		this.name = nameOf(path);
	}
}

export class TFile extends TAbstractFile {
	basename: string;
	extension: string;
	stat: FileStats = { ctime: 1000, mtime: 2000, size: 100 };

	constructor(path = "test.md") {
		super(path);
		const parts = splitName(this.name);
		this.basename = parts.basename;
		this.extension = parts.extension;
	}

	_setPath(path: string): void {
		super._setPath(path);
		const parts = splitName(this.name);
		this.basename = parts.basename;
		this.extension = parts.extension;
	}
}

export class TFolder extends TAbstractFile {
	children: TAbstractFile[] = [];

	constructor(path = "test-folder") {
		super(path);
	}

	isRoot(): boolean {
		return this.path === "" || this.path === "/";
	}
}

function nameOf(path: string): string {
	const slash = path.lastIndexOf("/");
	return slash === -1 ? path : path.slice(slash + 1);
}

function splitName(name: string): { basename: string; extension: string } {
	const dot = name.lastIndexOf(".");
	if (dot <= 0) return { basename: name, extension: "" };
	return { basename: name.slice(0, dot), extension: name.slice(dot + 1) };
}

export function parentPathOf(path: string): string {
	const slash = path.lastIndexOf("/");
	return slash === -1 ? "" : path.slice(0, slash);
}

let normalizeNfc = true;

/** Test hook: `false` makes normalizePath keep NFD (the pre-fix behaviour). */
export function setNormalizePathNfc(enabled: boolean): void {
	normalizeNfc = enabled;
}

export function normalizePath(path: string): string {
	let out = path.replace(/[\\/]+/g, "/").replace(/^\/+|\/+$/g, "");
	if (out === "") out = "/";
	out = out.replace(/ | /g, " ");
	return normalizeNfc ? out.normalize("NFC") : out;
}
