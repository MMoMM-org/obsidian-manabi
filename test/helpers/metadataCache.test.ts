/**
 * Self-test of the mock MetadataCache (research §6.1): frontmatter is parsed
 * from the file text, and changed/deleted/resolved fire like in Obsidian
 * (SDD Implementation Gotchas: no `changed` on rename, `resolved` after every
 * modify).
 */

import { describe, expect, it } from "vitest";
import { App, getAllTags, type TFile } from "../__mocks__/obsidian";

const NOTE = ["---", "tags: [manabi/vocab, \"#jlpt/n5\"]", "reading: たべる", "---", "Eat #food and `#notcode`", "```", "#incode", "```", "See [[飲む]] and [[食べ物|food]]."].join("\n");

function seeded(files: Record<string, string>): { app: App; file: (path: string) => TFile } {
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

describe("MetadataCache.getFileCache", () => {
	it("parses frontmatter with its position from the file text", () => {
		const { app, file } = seeded({ "食べる.md": NOTE });

		const cache = app.metadataCache.getFileCache(file("食べる.md"));

		expect(cache?.frontmatter).toEqual({ tags: ["manabi/vocab", "#jlpt/n5"], reading: "たべる" });
		expect(cache?.frontmatterPosition).toEqual({
			start: { line: 0, col: 0, offset: 0 },
			end: { line: 3, col: 3, offset: NOTE.indexOf("---", 4) + 3 },
		});
	});

	it("lists inline tags outside frontmatter and code, with positions", () => {
		const { app, file } = seeded({ "a.md": NOTE });

		const tags = app.metadataCache.getFileCache(file("a.md"))?.tags ?? [];

		expect(tags.map((t) => t.tag)).toEqual(["#food"]);
		expect(tags[0]?.position.start).toEqual({ line: 4, col: 4, offset: NOTE.indexOf("#food") });
	});

	it("lists wikilinks with their display text", () => {
		const { app, file } = seeded({ "a.md": NOTE });

		const links = app.metadataCache.getFileCache(file("a.md"))?.links ?? [];

		expect(links.map((l) => [l.link, l.displayText])).toEqual([["飲む", "飲む"], ["食べ物", "food"]]);
	});

	it("getAllTags merges frontmatter tags with a leading # and inline tags", () => {
		const { app, file } = seeded({ "a.md": NOTE, "b.md": "---\ntag: single\n---\n" });

		expect(getAllTags(app.metadataCache.getFileCache(file("a.md"))!)).toEqual(["#manabi/vocab", "#jlpt/n5", "#food"]);
		expect(getAllTags(app.metadataCache.getFileCache(file("b.md"))!)).toEqual(["#single"]);
	});

	it("omits frontmatter when the YAML is invalid", () => {
		const { app, file } = seeded({ "a.md": "---\nkey: [unclosed\n---\nbody" });

		const cache = app.metadataCache.getFileCache(file("a.md"));

		expect(cache).not.toBeNull();
		expect(cache?.frontmatter).toBeUndefined();
	});

	it("returns null for non-markdown and unknown files", () => {
		const { app, file } = seeded({ "img.png": "" });

		expect(app.metadataCache.getFileCache(file("img.png"))).toBeNull();
		expect(app.metadataCache.getCache("nope.md")).toBeNull();
	});
});

describe("MetadataCache events", () => {
	it("fires changed with fresh data, then resolve and resolved, after modify", async () => {
		const { app, file } = seeded({ "a.md": "---\nn: 1\n---\n" });
		const log: string[] = [];
		app.metadataCache.on("changed", (...args: unknown[]) => {
			const [changedFile, data, cache] = args as [TFile, string, { frontmatter?: { n?: number } }];
			log.push(`changed ${changedFile.path} ${data.length} n=${cache.frontmatter?.n}`);
		});
		app.metadataCache.on("resolve", (...args: unknown[]) => log.push(`resolve ${(args[0] as TFile).path}`));
		app.metadataCache.on("resolved", () => log.push("resolved"));

		await app.vault.modify(file("a.md"), "---\nn: 2\n---\n");

		expect(log).toEqual(["changed a.md 13 n=2", "resolve a.md", "resolved"]);
		expect(app.metadataCache.getFileCache(file("a.md"))?.frontmatter).toEqual({ n: 2 });
	});

	it("fires changed for a newly created note", async () => {
		const { app } = seeded({});
		const changed: string[] = [];
		app.metadataCache.on("changed", (...args: unknown[]) => changed.push((args[0] as TFile).path));

		await app.vault.create("new.md", "x");

		expect(changed).toEqual(["new.md"]);
	});

	it("fires deleted with the previous cache and forgets the file", async () => {
		const { app, file } = seeded({ "a.md": "---\nn: 1\n---\n" });
		const target = file("a.md");
		const deleted: unknown[] = [];
		app.metadataCache.on("deleted", (...args: unknown[]) => deleted.push(args));

		await app.vault.delete(target);

		expect(deleted).toEqual([[target, expect.objectContaining({ frontmatter: { n: 1 } })]]);
		expect(app.metadataCache.getCache("a.md")).toBeNull();
	});

	it("does not fire changed on rename, but serves the cache at the new path", async () => {
		const { app, file } = seeded({ "a.md": "---\nn: 1\n---\n" });
		const target = file("a.md");
		const changed: unknown[] = [];
		app.metadataCache.on("changed", (...args: unknown[]) => changed.push(args));

		await app.vault.rename(target, "b.md");

		expect(changed).toEqual([]);
		expect(app.metadataCache.getFileCache(target)?.frontmatter).toEqual({ n: 1 });
		expect(app.metadataCache.getCache("a.md")).toBeNull();
	});

	it("_triggerResolved fires resolved on demand", () => {
		const { app } = seeded({});
		let resolved = 0;
		app.metadataCache.on("resolved", () => resolved++);

		app.metadataCache._triggerResolved();

		expect(resolved).toBe(1);
	});

	it("_withhold serves a null cache until _release, which fires changed", () => {
		const { app, file } = seeded({ "a.md": "---\nn: 1\n---\n" });
		const changed: string[] = [];
		app.metadataCache.on("changed", (f: unknown) => changed.push((f as TFile).path));

		app.metadataCache._withhold("a.md");
		const withheld = app.metadataCache.getFileCache(file("a.md"));
		app.metadataCache._release("a.md");

		expect(withheld).toBeNull();
		expect(app.metadataCache.getFileCache(file("a.md"))?.frontmatter).toEqual({ n: 1 });
		expect(changed).toEqual(["a.md"]);
	});
});

describe("MetadataCache link resolution", () => {
	it("fileToLinktext uses the basename when unique and the path otherwise", () => {
		const { app, file } = seeded({ "A/x.md": "", "B/x.md": "", "B/y.md": "" });

		expect(app.metadataCache.fileToLinktext(file("B/y.md"), "")).toBe("y");
		expect(app.metadataCache.fileToLinktext(file("B/x.md"), "")).toBe("B/x");
		expect(app.metadataCache.fileToLinktext(file("B/y.md"), "", false)).toBe("y.md");
	});

	it("getFirstLinkpathDest prefers the source folder, accepts paths and ignores subpaths", () => {
		const { app, file } = seeded({ "A/x.md": "", "B/x.md": "", "C/z.md": "" });

		expect(app.metadataCache.getFirstLinkpathDest("x", "B/source.md")).toBe(file("B/x.md"));
		expect(app.metadataCache.getFirstLinkpathDest("A/x#Heading", "B/source.md")).toBe(file("A/x.md"));
		expect(app.metadataCache.getFirstLinkpathDest("z.md", "")).toBe(file("C/z.md"));
		expect(app.metadataCache.getFirstLinkpathDest("missing", "")).toBeNull();
	});
});
