/**
 * Folder roles (SDD Data Storage Changes, F20, AC-18.5): role → configured
 * folder, per-segment validation, encoding-independent lookup (NFC on both
 * sides, the disk may hold NFD), segment-by-segment creation and the
 * "Rename existing folder too" offer.
 */

import { normalizePath, TFolder, type FileManager, type TAbstractFile, type Vault } from "obsidian";
import { renderFolderPattern, type FolderResult } from "../core/codes";
import { DEFAULT_FOLDERS, type FolderRole, type Settings } from "../core/settings";
import { nfc, nfcEquals } from "../core/text";
import type { ContextNote, ManabiError } from "../core/types";
import type { NoteKind, Values } from "../kinds/types";

export type FolderCheck = { ok: true; value: string } | { ok: false; error: ManabiError };
export type RenameResult = { ok: true } | { ok: false; error: ManabiError };

export interface RenameOffer {
	role: FolderRole;
	from: TFolder;
	/** NFC. */
	to: string;
}

/** The slice of `App` FolderRoles uses. */
export interface FolderApp {
	vault: Pick<Vault, "getAbstractFileByPath" | "getRoot" | "createFolder" | "delete">;
	fileManager: Pick<FileManager, "renameFile">;
}

const ROLES = Object.keys(DEFAULT_FOLDERS) as readonly FolderRole[];
/** Roles whose sub-folder is rendered from the book folder pattern. */
const PATTERN_ROLES: ReadonlySet<FolderRole> = new Set<FolderRole>(["books", "exercises"]);

const REASON_MESSAGES: Record<Exclude<FolderResult, { ok: true }>["reason"], string> = {
	absolute: "Folder paths must be relative to the vault.",
	parent: "Folder names must not be “.” or “..”.",
	empty: "Folder names must not be empty.",
};
const RENAMED_MESSAGE =
	"Folder names must not contain \\ : * ? \" < > | # ^ [ ], start or end with a space or dot, or be a reserved name such as CON.";

function invalid(message: string, detail?: string): FolderCheck {
	return { ok: false, error: { code: "path-invalid", message, detail } };
}

/** Vault-relative NFC path segments; [] for the root. */
function segmentsOf(path: string): string[] {
	const normal = nfc(normalizePath(nfc(path)));
	return normal === "/" ? [] : normal.split("/");
}

/**
 * Per-segment check. `strict` (user-typed settings and patterns) also rejects
 * names the sanitiser would change, so a typed folder is never silently renamed;
 * `{placeholder}` text passes because braces are allowed in names.
 */
function checkSegments(value: string, allowEmpty: boolean, strict: boolean): FolderCheck {
	if (value.trim() === "") return allowEmpty ? { ok: true, value: "" } : invalid(REASON_MESSAGES.empty, value);
	const result = renderFolderPattern(value, {});
	if (!result.ok) return invalid(REASON_MESSAGES[result.reason], value);
	const path = segmentsOf(value).join("/");
	if (strict && result.value !== path) return invalid(RENAMED_MESSAGE, value);
	return { ok: true, value: path };
}

/** A folder setting; "" (vault root) only for `home`. Returns NFC without trailing slashes. */
export function validateFolderSetting(role: FolderRole, value: string): FolderCheck {
	return checkSegments(value, role === "home", true);
}

/** The book folder pattern, e.g. `{family}/{level}`, checked per segment. */
export function validateFolderPattern(pattern: string): FolderCheck {
	return checkSegments(pattern, false, true);
}

function startsWithSegments(path: readonly string[], prefix: readonly string[]): boolean {
	return prefix.length <= path.length && prefix.every((seg, i) => nfcEquals(seg, path[i] ?? ""));
}

function childPath(parent: TFolder, name: string): string {
	return parent.isRoot() ? name : `${parent.path}/${name}`;
}

function errorText(e: unknown): string {
	return e instanceof Error ? e.message : String(e);
}

/** Depth-first: NFC and NFD twins may both exist, so every NFC-equal child is tried. */
function findBelow(entry: TAbstractFile, segments: readonly string[]): TAbstractFile | null {
	const [head, ...rest] = segments;
	if (head === undefined) return entry;
	if (!(entry instanceof TFolder)) return null;
	for (const child of entry.children) {
		if (!nfcEquals(child.name, head)) continue;
		const found = findBelow(child, rest);
		if (found) return found;
	}
	return null;
}

export class FolderRoles {
	constructor(
		private readonly app: FolderApp,
		private readonly settings: () => Settings,
	) {}

	/** Configured folder of a role, NFC. `templates` reads `templateFolder`. */
	folderOf(role: FolderRole): FolderCheck {
		const s = this.settings();
		return validateFolderSetting(role, role === "templates" ? s.templateFolder : s.folders[role]);
	}

	/** Target folder of a new note: role folder plus the kind's sub-folder (AC-2.9). */
	resolve(kind: NoteKind, values: Values, ctx: ContextNote | null): FolderCheck {
		const settings = this.settings();
		const base = this.folderOf(kind.folder.role);
		if (!base.ok) return base;
		if (PATTERN_ROLES.has(kind.folder.role)) {
			const pattern = validateFolderPattern(settings.bookFolderPattern);
			if (!pattern.ok) return pattern;
		}
		const sub = kind.folder.sub?.(values, ctx, settings) ?? "";
		if (sub === "") return base;
		// Sub-folders come from core already sanitised; keep them as rendered.
		const checked = checkSegments(sub, false, false);
		if (!checked.ok) return checked;
		return { ok: true, value: base.value === "" ? checked.value : `${base.value}/${checked.value}` };
	}

	/** File or folder at `path`, whatever the on-disk encoding (AC-18.5). */
	findEntry(path: string): TAbstractFile | null {
		const vault = this.app.vault;
		const exact = vault.getAbstractFileByPath(normalizePath(path));
		if (exact) return exact;
		return findBelow(vault.getRoot(), segmentsOf(path));
	}

	findFolder(path: string): TFolder | null {
		const entry = this.findEntry(path);
		return entry instanceof TFolder ? entry : null;
	}

	/** Predicate form for `missingFolders`. */
	readonly folderExists = (path: string): boolean => this.findFolder(path) !== null;

	/**
	 * Creates missing segments parent → child; existing ones are reused in their
	 * on-disk spelling. Each folder this call creates is appended to `created`,
	 * also when a later segment fails, so the caller can roll back.
	 */
	async ensureFolder(path: string, created: TFolder[] = []): Promise<TFolder> {
		let current = this.app.vault.getRoot();
		for (const segment of segmentsOf(path)) {
			const existing = this.childOf(current, segment);
			current = existing instanceof TFolder ? existing : await this.createChild(current, segment, existing, created);
		}
		return current;
	}

	/** Only folders this call created are recorded; one created by another writer stays untouched. */
	private async createChild(parent: TFolder, name: string, existing: TAbstractFile | undefined, created: TFolder[]): Promise<TFolder> {
		const target = childPath(parent, name);
		if (existing) throw new Error(`A file blocks the folder “${target}”.`);
		try {
			const folder = await this.app.vault.createFolder(target);
			created.push(folder);
			return folder;
		} catch (e) {
			// "Folder already exists": another writer won the race.
			const raced = this.childOf(parent, name);
			if (raced instanceof TFolder) return raced;
			throw e;
		}
	}

	/** A folder child named `name` (NFC-equal) wins over a file of that name; twins in both encodings can coexist. */
	private childOf(parent: TFolder, name: string): TAbstractFile | undefined {
		const named = parent.children.filter((c) => nfcEquals(c.name, name));
		return named.find((c) => c instanceof TFolder) ?? named[0];
	}

	/** "Rename existing folder too" only when the old folder exists and the new path is free (AC-20.1). */
	renameOffer(role: FolderRole, oldPath: string, newPath: string): RenameOffer | null {
		const to = validateFolderSetting(role, newPath);
		if (!to.ok || to.value === "") return null;
		const from = this.findFolder(oldPath);
		if (!from || from.isRoot()) return null;
		if (startsWithSegments(segmentsOf(to.value), segmentsOf(oldPath))) return null;
		if (this.findEntry(to.value)) return null;
		return { role, from, to: to.value };
	}

	/** Moves the folder with `fileManager.renameFile` so links are updated. */
	async renameFolder(offer: RenameOffer): Promise<RenameResult> {
		if (this.findEntry(offer.to)) {
			return { ok: false, error: { code: "path-blocked", message: `“${offer.to}” already exists.` } };
		}
		const segments = segmentsOf(offer.to);
		const name = segments.pop() ?? "";
		const created: TFolder[] = [];
		try {
			const parent = await this.ensureFolder(segments.join("/"), created);
			await this.app.fileManager.renameFile(offer.from, childPath(parent, name));
			return { ok: true };
		} catch (e) {
			await this.removeEmptyFolders(created);
			return { ok: false, error: { code: "write-failed", message: "The folder could not be renamed.", detail: errorText(e) } };
		}
	}

	/** Best-effort rollback: deletes the given folders deepest first while they are empty; never throws. Returns the folders left. */
	async removeEmptyFolders(created: readonly TFolder[]): Promise<TFolder[]> {
		const left: TFolder[] = [];
		for (const folder of [...created].reverse()) {
			if (folder.children.length > 0 || !(await this.tryDelete(folder))) left.push(folder);
		}
		return left;
	}

	private async tryDelete(folder: TFolder): Promise<boolean> {
		try {
			await this.app.vault.delete(folder);
			return true;
		} catch {
			// Left in place; the caller reports the original error.
			return false;
		}
	}

	/** Role of a folder for the "New Manabi note here" pre-selection: the deepest role folder containing it. */
	roleOf(folderPath: string): FolderRole | null {
		const path = segmentsOf(folderPath);
		let best: { role: FolderRole; depth: number } | null = null;
		for (const role of ROLES) {
			const folder = this.folderOf(role);
			if (!folder.ok) continue;
			const prefix = segmentsOf(folder.value);
			const matches = prefix.length === 0 ? path.length === 0 : startsWithSegments(path, prefix);
			if (matches && (best === null || prefix.length > best.depth)) best = { role, depth: prefix.length };
		}
		return best?.role ?? null;
	}
}
