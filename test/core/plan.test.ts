/**
 * CreatePlan assembly and missing-folder computation
 * (SDD Application Data Models, Complex Logic "NoteCreator.create" steps 2 and 4, ADR-6).
 */

import { describe, expect, it } from "vitest";
import { buildCreatePlan, joinPath, missingFolders, splitPath, type CreatePlanFile } from "../../src/core/plan";
import type { FrontmatterPatch } from "../../src/core/types";

const NFD_GA = "\u304B\u3099"; // か + combining dakuten
const NFC_GA = "\u304C"; // が

function file(path: string, role: CreatePlanFile["role"]): CreatePlanFile {
	return { path, content: `# ${path}`, role };
}

const none = (): boolean => false;

describe("missingFolders", () => {
	it.each([
		["root-level file needs no folder", ["a.md"], [], []],
		["nested file yields every ancestor parent→child", ["a/b/c/x.md"], [], ["a", "a/b", "a/b/c"]],
		["existing ancestors are skipped", ["a/b/c/x.md"], ["a", "a/b"], ["a/b/c"]],
		["fully existing chain yields nothing", ["a/b/x.md"], ["a", "a/b"], []],
		["shared ancestors appear once", ["a/b/x.md", "a/c/y.md", "a/b/z.md"], [], ["a", "a/b", "a/c"]],
		["independent trees keep first-seen order", ["p/q/x.md", "a/y.md"], [], ["p", "p/q", "a"]],
	])("%s", (_name, paths, existing, expected) => {
		const exists = (folder: string): boolean => existing.includes(folder);
		expect(missingFolders(paths, exists)).toEqual(expected);
	});

	it("every folder comes after its parent", () => {
		const folders = missingFolders(["z/y/x/w.md", "z/a.md", "m/n/o.md", "z/y/b/c.md"], none);
		folders.forEach((folder, i) => {
			const parent = folder.slice(0, folder.lastIndexOf("/"));
			if (parent !== "") expect(folders.indexOf(parent)).toBeLessThan(i);
		});
	});

	it("returns NFC folder names and asks existence with NFC paths", () => {
		const asked: string[] = [];
		const folders = missingFolders([`${NFD_GA}/x.md`], (f) => {
			asked.push(f);
			return false;
		});
		expect(folders).toEqual([NFC_GA]);
		expect(asked).toEqual([NFC_GA]);
	});

	it("treats NFD and NFC spellings of one folder as the same folder", () => {
		expect(missingFolders([`${NFD_GA}/x.md`, `${NFC_GA}/y.md`], none)).toEqual([NFC_GA]);
	});
});

describe("buildCreatePlan", () => {
	it("orders companions before the primary, keeping companion order", () => {
		const plan = buildCreatePlan({
			files: [file("v/vocab.md", "primary"), file("k/k1.md", "companion"), file("k/k2.md", "companion")],
			folderExists: none,
		});
		expect(plan.files.map((f) => f.path)).toEqual(["k/k1.md", "k/k2.md", "v/vocab.md"]);
	});

	it("computes missing folders parent→child for all files", () => {
		const plan = buildCreatePlan({
			files: [file("v/w/vocab.md", "primary"), file("k/k1.md", "companion")],
			folderExists: (f) => f === "v",
		});
		expect(plan.folders).toEqual(["k", "v/w"]);
	});

	it("carries patches and warnings through; defaults to empty", () => {
		const patch: FrontmatterPatch = { path: "b/book.md", set: { next_chapter: 3 }, skipIfHandsoff: true };
		const plan = buildCreatePlan({
			files: [file("c/ch.md", "primary")],
			patches: [patch],
			warnings: ["unknown placeholder {{x}}"],
			folderExists: none,
		});
		expect(plan.patches).toEqual([patch]);
		expect(plan.warnings).toEqual(["unknown placeholder {{x}}"]);
		const bare = buildCreatePlan({ files: [file("x.md", "primary")], folderExists: none });
		expect(bare.patches).toEqual([]);
		expect(bare.warnings).toEqual([]);
	});

	it("does not mutate its input", () => {
		const files = [file("v.md", "primary"), file("k.md", "companion")];
		buildCreatePlan({ files, folderExists: none });
		expect(files.map((f) => f.role)).toEqual(["primary", "companion"]);
	});
});

describe("joinPath / splitPath", () => {
	it("joins under a folder and keeps the vault root bare", () => {
		expect(joinPath("a/b", "c.md")).toBe("a/b/c.md");
		expect(joinPath("", "c.md")).toBe("c.md");
	});

	it("splits at the last slash; a root file has folder \"\"", () => {
		expect(splitPath("a/b/c.md")).toEqual({ folder: "a/b", name: "c.md" });
		expect(splitPath("c.md")).toEqual({ folder: "", name: "c.md" });
	});
});
