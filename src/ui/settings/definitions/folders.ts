/**
 * "Folders" group (PRD AC-17.4, AC-20.1): one row per folder role with a
 * "Change folder" dialog (folder suggester, rename offer) and the book folder
 * pattern. The template folder is read by the index once at load.
 */

import { Notice } from "obsidian";
import { HOME_NOTE_NAME } from "../../../core/init";
import type { FolderRole } from "../../../core/settings";
import { validateFolderPattern, type RenameOffer } from "../../../services/FolderRoles";
import { FolderChangeModal } from "../FolderChangeModal";
import { RELOAD_HINT, helpItem, type Item, type Row, type SettingsContext } from "../context";
import { writeSetting } from "../settingPath";

/** Folder role labels, shared with the setup folder-names step (T5.2). */
export const ROLE_LABELS: ReadonlyArray<[FolderRole, string]> = [
	["vocab", "Vocab"],
	["kanji", "Kanji"],
	["grammar", "Grammar"],
	["collections", "Collections"],
	["notes", "Notes"],
	["books", "Books"],
	["exercises", "Exercises"],
	["templates", "Template folder"],
	["home", "Home note"],
];

function folderDesc(role: FolderRole, path: string): DocumentFragment {
	return createFragment((f) => {
		if (role === "home") f.createDiv({ text: path === "" ? `(vault root) ${HOME_NOTE_NAME}` : `${path}/${HOME_NOTE_NAME}` });
		else f.createDiv({ text: path });
		if (role === "templates") f.createDiv({ text: RELOAD_HINT });
	});
}

async function applyFolder(ctx: SettingsContext, role: FolderRole, path: string, rename: RenameOffer | null): Promise<void> {
	if (rename) {
		const moved = await ctx.deps.folders.renameFolder(rename);
		if (!moved.ok) {
			new Notice(moved.error.detail ? `${moved.error.message} ${moved.error.detail}` : moved.error.message);
			return;
		}
	}
	// A rename can move the template folder too, so the template status is re-read after any change.
	ctx.invalidateTemplates();
	// Cannot be rejected: the dialog submits the string validateFolderSetting returned, and the stored-data
	// rules writeSetting applies only require a folder to be a string. A rejection is a bug; the dialog reports the throw.
	if (!writeSetting(ctx.settings(), `folders.${role}`, path)) throw new Error(`“${path}” was not stored as the ${role} folder.`);
	await ctx.save();
	ctx.refresh();
}

function changeFolder(ctx: SettingsContext, role: FolderRole, label: string): void {
	const current = ctx.settings().folders[role];
	new FolderChangeModal(ctx.app, {
		role,
		label,
		current,
		offer: (path) => ctx.deps.folders.renameOffer(role, current, path),
		submit: (path, rename) => applyFolder(ctx, role, path, rename),
	}).open();
}

function checkPattern(value: string): string | void {
	const result = validateFolderPattern(value);
	if (!result.ok) return result.error.message;
}

export function folderItems(ctx: SettingsContext): Item[] {
	const folders = ctx.settings().folders;
	return [
		{
			type: "group",
			heading: "Folders",
			items: [
				...ROLE_LABELS.map(([role, label]): Row => ({
					name: label,
					desc: folderDesc(role, folders[role]),
					action: () => changeFolder(ctx, role, label),
				})),
				{
					name: "Book folder pattern",
					desc: "Inside the books folder; {family}/{level} → Genki/Vol 1",
					control: { type: "text", key: "bookFolderPattern", placeholder: "{family}/{level}", validate: checkPattern },
				},
				helpItem("Folder rename help", (el) => el.setText("Changing a folder offers to rename the existing folder too; links are updated.")),
			],
		},
	];
}
