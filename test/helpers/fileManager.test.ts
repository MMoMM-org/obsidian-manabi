/**
 * Self-test of the mock FileManager (research §6.1): processFrontMatter goes
 * through vault.process so write counting and failure injection apply.
 */

import { describe, expect, it } from "vitest";
import { App, type TFile } from "../__mocks__/obsidian";

function appWith(files: Record<string, string>): { app: App; file: (path: string) => TFile } {
	const app = new App();
	app.vault.seed(files);
	return {
		app,
		file: (path) => {
			const found = app.vault.getFileByPath(path);
			if (!found) throw new Error(`missing ${path}`);
			return found;
		},
	};
}

describe("FileManager.processFrontMatter", () => {
	it("applies the mutation and preserves the body byte for byte", async () => {
		const body = "Body line\n<!--SR:!2026-01-01,1,230-->\n\n";
		const { app, file } = appWith({ "a.md": `---\nreading: たべる\n---\n${body}` });
		let modifies = 0;
		app.vault.on("modify", () => modifies++);

		await app.fileManager.processFrontMatter(file("a.md"), (fm: Record<string, unknown>) => {
			fm["romaji"] = "taberu";
		});

		const text = app.vault.contentOf("a.md") ?? "";
		expect(text.endsWith(`---\n${body}`)).toBe(true);
		expect(app.metadataCache.getFileCache(file("a.md"))?.frontmatter).toEqual({ reading: "たべる", romaji: "taberu" });
		expect(modifies).toBe(1);
	});

	it("adds a frontmatter block to a note without one", async () => {
		const { app, file } = appWith({ "a.md": "Just body" });

		await app.fileManager.processFrontMatter(file("a.md"), (fm: Record<string, unknown>) => {
			fm["kind"] = "vocab";
		});

		expect(app.vault.contentOf("a.md")).toBe("---\nkind: vocab\n---\nJust body");
	});

	it("writes nothing when the callback throws", async () => {
		const { app, file } = appWith({ "a.md": "---\na: 1\n---\n" });

		await expect(app.fileManager.processFrontMatter(file("a.md"), () => {
			throw new Error("nope");
		})).rejects.toThrow("nope");

		expect(app.vault.writeLog).toEqual([]);
	});

	it("rejects without writing when the existing YAML is invalid", async () => {
		const { app, file } = appWith({ "a.md": "---\na: [x\n---\n" });

		await expect(app.fileManager.processFrontMatter(file("a.md"), () => {})).rejects.toThrow();

		expect(app.vault.contentOf("a.md")).toBe("---\na: [x\n---\n");
	});

	it("is subject to vault failure injection", async () => {
		const { app, file } = appWith({ "a.md": "" });
		app.vault.failNext("process", new Error("locked"));

		await expect(app.fileManager.processFrontMatter(file("a.md"), () => {})).rejects.toThrow("locked");
	});
});

describe("FileManager file operations", () => {
	it("renameFile moves the file and emits the vault rename", async () => {
		const { app, file } = appWith({ "a.md": "x" });
		const target = file("a.md");
		const renames: unknown[] = [];
		app.vault.on("rename", (...args: unknown[]) => renames.push(args));

		await app.fileManager.renameFile(target, "b.md");

		expect(target.path).toBe("b.md");
		expect(renames).toEqual([[target, "a.md"]]);
	});

	it("trashFile removes the file and emits delete", async () => {
		const { app, file } = appWith({ "a.md": "x" });
		let deletes = 0;
		app.vault.on("delete", () => deletes++);

		await app.fileManager.trashFile(file("a.md"));

		expect(app.vault.getFileByPath("a.md")).toBeNull();
		expect(app.vault.trashed).toEqual(["a.md"]);
		expect(deletes).toBe(1);
	});
});

describe("FileManager.generateMarkdownLink", () => {
	it("builds a wikilink with subpath and alias", () => {
		const { app, file } = appWith({ "V/食べる.md": "" });

		expect(app.fileManager.generateMarkdownLink(file("V/食べる.md"), "x.md")).toBe("[[食べる]]");
		expect(app.fileManager.generateMarkdownLink(file("V/食べる.md"), "x.md", "#Meaning", "taberu")).toBe("[[食べる#Meaning|taberu]]");
	});

	it("disambiguates by path when the basename is not unique", () => {
		const { app, file } = appWith({ "A/x.md": "", "B/x.md": "" });

		expect(app.fileManager.generateMarkdownLink(file("B/x.md"), "")).toBe("[[B/x]]");
	});

	it("emits markdown links when the vault prefers them", () => {
		const { app, file } = appWith({ "V/食 べる.md": "" });
		app.fileManager.useMarkdownLinks = true;

		expect(app.fileManager.generateMarkdownLink(file("V/食 べる.md"), "", "", "eat")).toBe("[eat](食%20べる.md)");
	});
});
