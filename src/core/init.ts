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

export const fileNeeded = (path: string): string => `“${path}” is a folder, a file is needed.`;
export const folderNeeded = (path: string): string => `“${path}” is a file, a folder is needed.`;
export const caseClash = (path: string): string => `“${path}” already exists with a different case.`;

export function planInit(input: InitPlanInput): InitPlan {
	const planner = new InitPlanner(input.probe);
	for (const role of Object.keys(input.folders) as FolderRole[]) planner.folderWithAncestors(input.folders[role], role);
	for (const id of input.templateIds) {
		planner.check({ type: "template", path: joinPath(input.folders.templates, `${id}.md`), id });
	}
	planner.check({ type: "home-note", path: joinPath(input.folders.home, HOME_NOTE_NAME) });
	return planner.result();
}

/**
 * Classifies targets one at a time, parents before children; a conflicting
 * folder makes everything below it a conflict with the same reason. Used for
 * the preview and, with a fresh instance, for the live re-check at apply time.
 */
export class InitPlanner {
	private readonly items: InitItem[] = [];
	private readonly seen = new Map<string, InitItem>();
	/** Conflicting folder path → the reason its children inherit. */
	private readonly blocked = new Map<string, string>();

	constructor(private readonly probe: InitProbe) {}

	/** Every segment of `path` once; only the last one carries the role. */
	folderWithAncestors(path: string, role: FolderRole): void {
		const segments = path === "" ? [] : path.split("/");
		for (let depth = 1; depth <= segments.length; depth++) {
			this.check({ type: "folder", path: segments.slice(0, depth).join("/"), role: depth === segments.length ? role : null });
		}
	}

	/** The item for `target`; a path already checked returns its first item. */
	check(target: InitTarget): InitItem {
		const known = this.seen.get(target.path);
		if (known !== undefined) return known;
		const item: InitItem = { target, ...this.assess(target.path, target.type === "folder" ? "folder" : "file") };
		this.items.push(item);
		this.seen.set(target.path, item);
		if (target.type === "folder" && item.reason !== undefined) this.blocked.set(target.path, item.reason);
		return item;
	}

	result(): InitPlan {
		const count = (action: InitItem["action"]) => this.items.filter((i) => i.action === action).length;
		const counts = { create: count("create"), keep: count("keep"), conflict: count("conflict") };
		return { items: this.items, counts, empty: counts.create === 0 };
	}

	private assess(path: string, wanted: "folder" | "file"): Pick<InitItem, "action" | "reason"> {
		const inherited = this.inheritedReason(path);
		if (inherited !== null) return { action: "conflict", reason: inherited };
		const occupant = this.probe.entryAt(path);
		if (occupant === wanted) return { action: "keep" };
		if (occupant !== null) return { action: "conflict", reason: wanted === "folder" ? folderNeeded(path) : fileNeeded(path) };
		const twin = this.probe.caseTwin(path);
		return twin === null ? { action: "create" } : { action: "conflict", reason: caseClash(twin) };
	}

	/** The reason a conflicting ancestor passes down, else null. */
	private inheritedReason(path: string): string | null {
		const segments = path.split("/");
		for (let depth = 1; depth < segments.length; depth++) {
			const prefix = segments.slice(0, depth).join("/");
			// A checked ancestor answers from its item (no re-probe); an unchecked one is probed for a blocking file.
			const reason = this.seen.has(prefix) ? this.blocked.get(prefix) : this.probe.entryAt(prefix) === "file" ? folderNeeded(prefix) : undefined;
			if (reason !== undefined) return reason;
		}
		return null;
	}
}
