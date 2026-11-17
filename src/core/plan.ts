/**
 * CreatePlan (SDD Application Data Models, ADR-6): a pure description of what
 * NoteCreator writes, in write order. Folders run parent→child, companion files
 * precede the primary so a failed rollback leaves only valid leaf notes.
 */

import { nfc } from "./text";
import type { FrontmatterPatch } from "./types";

export interface CreatePlanFile {
	path: string;
	content: string;
	role: "companion" | "primary";
}

export interface CreatePlan {
	/** NFC, ordered parent→child. */
	folders: string[];
	/** Companions before primary. */
	files: CreatePlanFile[];
	/** E.g. book `next_chapter`. */
	patches: FrontmatterPatch[];
	/** Unknown placeholders. */
	warnings: string[];
}

export interface CreatePlanInput {
	files: readonly CreatePlanFile[];
	patches?: readonly FrontmatterPatch[];
	warnings?: readonly string[];
	/** Called with NFC folder paths. */
	folderExists: (folder: string) => boolean;
}

/** Missing ancestor folders of all file paths, NFC, deduplicated, parent→child. */
export function missingFolders(filePaths: readonly string[], folderExists: (folder: string) => boolean): string[] {
	const seen = new Set<string>();
	const missing: string[] = [];
	for (const filePath of filePaths) {
		const segments = nfc(filePath).split("/").slice(0, -1);
		for (let depth = 1; depth <= segments.length; depth++) {
			const folder = segments.slice(0, depth).join("/");
			if (seen.has(folder)) continue;
			seen.add(folder);
			if (!folderExists(folder)) missing.push(folder);
		}
	}
	return missing;
}

export function buildCreatePlan(input: CreatePlanInput): CreatePlan {
	const files = [
		...input.files.filter((f) => f.role === "companion"),
		...input.files.filter((f) => f.role === "primary"),
	];
	return {
		folders: missingFolders(
			files.map((f) => f.path),
			input.folderExists,
		),
		files,
		patches: [...(input.patches ?? [])],
		warnings: [...(input.warnings ?? [])],
	};
}

/** `folder/name`; the vault root ("") adds no slash. */
export function joinPath(folder: string, name: string): string {
	return folder === "" ? name : `${folder}/${name}`;
}

/** Splits at the last slash; a file in the vault root has folder "". */
export function splitPath(path: string): { folder: string; name: string } {
	const cut = path.lastIndexOf("/");
	return cut < 0 ? { folder: "", name: path } : { folder: path.slice(0, cut), name: path.slice(cut + 1) };
}
