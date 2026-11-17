/**
 * planInit (SDD User Interface & UX "First run"): the pure init preview —
 * create / keep / conflict for role folders (with their ancestors), the
 * bundled templates and the home note.
 */

import { describe, expect, it } from "vitest";
import { HOME_NOTE_NAME, planInit, type InitItem, type Occupant } from "../../src/core/init";
import type { FolderRole } from "../../src/core/settings";
import type { TemplateId } from "../../src/core/types";

const FOLDERS: Record<FolderRole, string> = {
	vocab: "Pillars/Vocab",
	kanji: "Pillars/Kanji",
	grammar: "Pillars/Grammar",
	collections: "Pillars/Collections",
	notes: "Personal/Notes",
	books: "Materials/Books",
	exercises: "Materials/Exercises",
	templates: "Support/Templates",
	home: "",
};
const IDS: readonly TemplateId[] = ["vocab", "kanji", "home"];

function vault(entries: Record<string, Exclude<Occupant, null>> = {}) {
	return {
		entryAt: (path: string): Occupant => entries[path] ?? null,
		caseTwin: (path: string): string | null => {
			const lower = path.toLowerCase();
			return Object.keys(entries).find((p) => p !== path && p.toLowerCase() === lower) ?? null;
		},
	};
}

const plan = (entries: Record<string, Exclude<Occupant, null>> = {}, folders = FOLDERS) =>
	planInit({ folders, templateIds: IDS, probe: vault(entries) });
const paths = (items: readonly InitItem[], action: InitItem["action"]) =>
	items.filter((i) => i.action === action).map((i) => i.target.path);

describe("planInit", () => {
	it("creates every role folder after its ancestors, the templates and the home note in an empty vault", () => {
		const p = plan();
		expect(paths(p.items, "create")).toEqual([
			"Pillars",
			"Pillars/Vocab",
			"Pillars/Kanji",
			"Pillars/Grammar",
			"Pillars/Collections",
			"Personal",
			"Personal/Notes",
			"Materials",
			"Materials/Books",
			"Materials/Exercises",
			"Support",
			"Support/Templates",
			"Support/Templates/vocab.md",
			"Support/Templates/kanji.md",
			"Support/Templates/home.md",
			HOME_NOTE_NAME,
		]);
		expect(p).toMatchObject({ counts: { create: 16, keep: 0, conflict: 0 }, empty: false });
	});

	it("labels role folders with their role and ancestors with none", () => {
		const items = plan().items;
		expect(items[0]?.target).toEqual({ type: "folder", path: "Pillars", role: null });
		expect(items[1]?.target).toEqual({ type: "folder", path: "Pillars/Vocab", role: "vocab" });
		expect(items.find((i) => i.target.path === "Support/Templates/kanji.md")?.target).toEqual({ type: "template", path: "Support/Templates/kanji.md", id: "kanji" });
		expect(items.at(-1)?.target).toEqual({ type: "home-note", path: HOME_NOTE_NAME });
	});

	it("keeps existing folders and existing template files whatever their content", () => {
		const p = plan({ Pillars: "folder", "Pillars/Vocab": "folder", Support: "folder", "Support/Templates": "folder", "Support/Templates/vocab.md": "file" });
		expect(paths(p.items, "keep")).toEqual(["Pillars", "Pillars/Vocab", "Support", "Support/Templates", "Support/Templates/vocab.md"]);
		expect(paths(p.items, "create")).not.toContain("Support/Templates/vocab.md");
	});

	it("puts the home note into the home folder", () => {
		const p = plan({}, { ...FOLDERS, home: "Home" });
		expect(paths(p.items, "create")).toEqual(expect.arrayContaining(["Home", `Home/${HOME_NOTE_NAME}`]));
	});

	it("reports a file where a folder is needed as a conflict, and everything below it too", () => {
		const p = plan({ Support: "file" });
		const conflicts = p.items.filter((i) => i.action === "conflict");
		expect(conflicts.map((i) => i.target.path)).toEqual(["Support", "Support/Templates", "Support/Templates/vocab.md", "Support/Templates/kanji.md", "Support/Templates/home.md"]);
		expect(conflicts[0]?.reason).toBe("“Support” is a file, a folder is needed.");
		expect(conflicts[1]?.reason).toBe("“Support” is a file, a folder is needed.");
	});

	it("reports a folder where a file is needed as a conflict", () => {
		const p = plan({ [HOME_NOTE_NAME]: "folder" });
		expect(p.items.at(-1)).toMatchObject({ action: "conflict", reason: `“${HOME_NOTE_NAME}” is a folder, a file is needed.` });
	});

	it("reports a file whose name differs only in case as a conflict", () => {
		const p = plan({ "manabi.md": "file" });
		expect(p.items.at(-1)).toMatchObject({ action: "conflict", reason: "“manabi.md” already exists with a different case." });
	});

	it("reports a folder whose name differs only in case as a conflict, and everything below it too", () => {
		const p = plan({ pillars: "folder" });
		const conflicts = p.items.filter((i) => i.action === "conflict");
		expect(conflicts.map((i) => i.target.path)).toEqual(["Pillars", "Pillars/Vocab", "Pillars/Kanji", "Pillars/Grammar", "Pillars/Collections"]);
		expect(new Set(conflicts.map((i) => i.reason))).toEqual(new Set(["“pillars” already exists with a different case."]));
	});

	it("lists a folder shared by two roles once", () => {
		const p = plan({}, { ...FOLDERS, kanji: "Pillars/Vocab" });
		expect(paths(p.items, "create").filter((x) => x === "Pillars/Vocab")).toHaveLength(1);
	});

	it("is empty when everything exists", () => {
		const all: Record<string, "folder" | "file"> = {};
		for (const item of plan().items) all[item.target.path] = item.target.type === "folder" ? "folder" : "file";
		const p = plan(all);
		expect(p).toMatchObject({ counts: { create: 0, keep: 16, conflict: 0 }, empty: true });
	});

	it("is empty but keeps the conflicts when nothing can be created", () => {
		const all: Record<string, "folder" | "file"> = {};
		for (const item of plan().items) all[item.target.path] = item.target.type === "folder" ? "folder" : "file";
		all[HOME_NOTE_NAME] = "folder";
		const p = plan(all);
		expect(p).toMatchObject({ counts: { create: 0, keep: 15, conflict: 1 }, empty: true });
	});
});
