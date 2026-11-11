/**
 * Init preview (PRD Feature 1, SDD User Interface & UX "First run"): what
 * "Initialize vault" creates, keeps and cannot create. Pure; the caller probes
 * the vault. Folders run parent→child, then the templates, then the home note.
 */

import type { FolderRole } from "./settings";
import { joinPath } from "./plan";
import type { TemplateId } from "./types";

export const HOME_NOTE_NAME = "Manabi.md";

/** What stands at a path: NFC lookup, case-sensitive. */
export type Occupant = "folder" | "file" | null;

export interface InitProbe {
	entryAt: (path: string) => Occupant;
	/** An existing sibling whose name differs from the path's only in case, else null. */
	caseTwin: (path: string) => string | null;
}

export type InitTarget =
	/** `role` is null for an ancestor folder of a role folder. */
	| { type: "folder"; path: string; role: FolderRole | null }
	| { type: "template"; path: string; id: TemplateId }
	| { type: "home-note"; path: string };

export interface InitItem {
	target: InitTarget;
	action: "create" | "keep" | "conflict";
	/** Why a conflict cannot be created. */
	reason?: string;
}

export interface InitPlan {
	items: InitItem[];
	counts: { create: number; keep: number; conflict: number };
	/** Nothing to create (conflicts may remain). */
	empty: boolean;
}

export interface InitPlanInput {
	/** Validated NFC folders per role; `templates` is the template folder, `home` may be "" (vault root). */
	folders: Readonly<Record<FolderRole, string>>;
	templateIds: readonly TemplateId[];
	probe: InitProbe;
}

const fileNeeded = (path: string): string => `“${path}” is a folder, a file is needed.`;
const folderNeeded = (path: string): string => `“${path}” is a file, a folder is needed.`;
const caseClash = (path: string): string => `“${path}” already exists with a different case.`;

export function planInit(input: InitPlanInput): InitPlan {
	const planner = new Planner(input.probe);
	for (const role of Object.keys(input.folders) as FolderRole[]) planner.folder(input.folders[role], role);
	for (const id of input.templateIds) {
		planner.file({ type: "template", path: joinPath(input.folders.templates, `${id}.md`), id });
	}
	planner.file({ type: "home-note", path: joinPath(input.folders.home, HOME_NOTE_NAME) });
	return planner.result();
}

class Planner {
	private readonly items: InitItem[] = [];
	private readonly seen = new Map<string, InitItem>();
	/** Conflicting folder path → the file that blocks it. */
	private readonly blocked = new Map<string, string>();

	constructor(private readonly probe: InitProbe) {}

	/** Adds every segment of `path` once; a file on the way blocks the rest. */
	folder(path: string, role: FolderRole): void {
		const segments = path === "" ? [] : path.split("/");
		for (let depth = 1; depth <= segments.length; depth++) {
			const prefix = segments.slice(0, depth).join("/");
			if (this.seen.has(prefix)) continue;
			const target: InitTarget = { type: "folder", path: prefix, role: depth === segments.length ? role : null };
			const occupant = this.probe.entryAt(prefix);
			const blocker = this.blockerOf(prefix) ?? (occupant === "file" ? prefix : null);
			if (blocker === null) {
				this.add({ target, action: occupant === "folder" ? "keep" : "create" });
				continue;
			}
			this.blocked.set(prefix, blocker);
			this.add({ target, action: "conflict", reason: folderNeeded(blocker) });
		}
	}

	file(target: Extract<InitTarget, { type: "template" | "home-note" }>): void {
		if (this.seen.has(target.path)) return;
		const blocker = this.blockerOf(target.path);
		if (blocker !== null) return this.add({ target, action: "conflict", reason: folderNeeded(blocker) });
		const occupant = this.probe.entryAt(target.path);
		if (occupant === "file") return this.add({ target, action: "keep" });
		if (occupant === "folder") return this.add({ target, action: "conflict", reason: fileNeeded(target.path) });
		const twin = this.probe.caseTwin(target.path);
		this.add(twin === null ? { target, action: "create" } : { target, action: "conflict", reason: caseClash(twin) });
	}

	result(): InitPlan {
		const count = (action: InitItem["action"]) => this.items.filter((i) => i.action === action).length;
		const counts = { create: count("create"), keep: count("keep"), conflict: count("conflict") };
		return { items: this.items, counts, empty: counts.create === 0 };
	}

	/** The file blocking an ancestor of `path`, else null. */
	private blockerOf(path: string): string | null {
		const segments = path.split("/");
		for (let depth = 1; depth < segments.length; depth++) {
			const prefix = segments.slice(0, depth).join("/");
			const blocker = this.seen.has(prefix) ? this.blocked.get(prefix) : this.probe.entryAt(prefix) === "file" ? prefix : undefined;
			if (blocker !== undefined) return blocker;
		}
		return null;
	}

	private add(item: InitItem): void {
		this.items.push(item);
		this.seen.set(item.target.path, item);
	}
}

