/**
 * Self-test of FakeVault (SDD ADR-14): Map-backed vault with Obsidian's write
 * semantics — create throws on existing paths, atomic process, injectable
 * failures and real create/modify/delete/rename events.
 */

import { afterEach, describe, expect, it } from "vitest";
import { TFile, TFolder, normalizePath, setNormalizePathNfc } from "../__mocks__/obsidian";
import { FakeVault } from "./fakeVault";

function recordEvents(vault: FakeVault): string[] {
	const log: string[] = [];
	for (const name of ["create", "modify", "delete", "rename"]) {
		vault.on(name, (...args: unknown[]) => {
			const file = args[0] as TFile | TFolder;
			const extra = typeof args[1] === "string" ? ` <- ${args[1]}` : "";
			log.push(`${name} ${file.path}${extra}`);
		});
	}
	return log;
}

afterEach(() => {
	setNormalizePathNfc(true);
});

describe("FakeVault create", () => {
	it("returns a real TFile wired to its parent folder", async () => {
		const vault = new FakeVault();
		await vault.createFolder("Notes");

		const file = await vault.create("Notes/食べる.md", "body");

		expect(file).toBeInstanceOf(TFile);
		expect(file).toMatchObject({ path: "Notes/食べる.md", name: "食べる.md", basename: "食べる", extension: "md" });
		expect(file.parent?.path).toBe("Notes");
		expect(vault.getFolderByPath("Notes")?.children).toContain(file);
		expect(file.stat.size).toBe(new TextEncoder().encode("body").length);
	});

	it("throws when the path already exists and leaves the content untouched", async () => {
		const vault = new FakeVault();
		await vault.create("a.md", "original");

		await expect(vault.create("a.md", "other")).rejects.toThrow(/already exists/i);
		expect(vault.contentOf("a.md")).toBe("original");
	});

	it("throws when the parent folder does not exist", async () => {
		const vault = new FakeVault();

		await expect(vault.create("missing/a.md", "")).rejects.toThrow(/ENOENT|not exist/i);
		expect(vault.getAbstractFileByPath("missing/a.md")).toBeNull();
	});
});

describe("FakeVault createFolder", () => {
	it("creates a folder under an existing parent", async () => {
		const vault = new FakeVault();
		await vault.createFolder("A");

		const folder = await vault.createFolder("A/B");

		expect(folder).toBeInstanceOf(TFolder);
		expect(folder.parent).toBe(vault.getFolderByPath("A"));
	});

	it("throws when the folder already exists", async () => {
		const vault = new FakeVault();
		await vault.createFolder("A");

		await expect(vault.createFolder("A")).rejects.toThrow(/already exists/i);
	});
});

describe("FakeVault reads and writes", () => {
	it("read and cachedRead return the current content", async () => {
		const vault = new FakeVault();
		const file = await vault.create("a.md", "x");

		expect(await vault.read(file)).toBe("x");
		expect(await vault.cachedRead(file)).toBe("x");
	});

	it("modify replaces the content and strictly increases mtime", async () => {
		const vault = new FakeVault();
		const file = await vault.create("a.md", "x");
		const before = file.stat.mtime;

		await vault.modify(file, "longer");

		expect(vault.contentOf("a.md")).toBe("longer");
		expect(file.stat.mtime).toBeGreaterThan(before);
		expect(file.stat.size).toBe(6);
	});

	it("rejects reads and writes of a file that is no longer in the vault", async () => {
		const vault = new FakeVault();
		const file = await vault.create("a.md", "x");
		await vault.delete(file);

		await expect(vault.read(file)).rejects.toThrow(/ENOENT|not exist/i);
		await expect(vault.modify(file, "y")).rejects.toThrow(/ENOENT|not exist/i);
	});

	it("process applies the transform to the latest content atomically", async () => {
		const vault = new FakeVault();
		const file = await vault.create("a.md", "");

		const pending = [vault.modify(file, "A"), vault.process(file, (s) => s + "B"), vault.process(file, (s) => s + "C")];
		await Promise.all(pending);

		expect(vault.contentOf("a.md")).toBe("ABC");
		await expect(vault.process(file, (s) => s + "D")).resolves.toBe("ABCD");
	});

	it("process writes nothing when the transform throws", async () => {
		const vault = new FakeVault();
		const file = await vault.create("a.md", "keep");
		const log = recordEvents(vault);

		await expect(vault.process(file, () => {
			throw new Error("transform failed");
		})).rejects.toThrow("transform failed");

		expect(vault.contentOf("a.md")).toBe("keep");
		expect(log).toEqual([]);
	});
});

describe("FakeVault failNext", () => {
	it("makes only the next call of that operation fail, without side effects", async () => {
		const vault = new FakeVault();
		const injected = new Error("disk full");
		vault.failNext("create", injected);

		await expect(vault.create("a.md", "x")).rejects.toBe(injected);
		expect(vault.getAbstractFileByPath("a.md")).toBeNull();
		await expect(vault.create("a.md", "x")).resolves.toBeInstanceOf(TFile);
	});

	it("uses a default error and leaves other operations unaffected", async () => {
		const vault = new FakeVault();
		const file = await vault.create("a.md", "x");
		vault.failNext("process");

		await vault.modify(file, "y");
		await expect(vault.process(file, (s) => s + "z")).rejects.toThrow(/injected/i);
		expect(vault.contentOf("a.md")).toBe("y");
	});

	it("with skip, lets that many calls succeed and fails the one after", async () => {
		const vault = new FakeVault();
		const injected = new Error("disk full");
		vault.failNext("create", injected, { skip: 2 });

		await vault.create("a.md", "x");
		await vault.create("b.md", "x");
		await expect(vault.create("c.md", "x")).rejects.toBe(injected);
		expect(vault.getAbstractFileByPath("c.md")).toBeNull();
		await expect(vault.create("c.md", "x")).resolves.toBeInstanceOf(TFile);
	});
});

describe("FakeVault events", () => {
	it("fires create, modify, rename and delete with Obsidian's arguments", async () => {
		const vault = new FakeVault();
		const log = recordEvents(vault);

		await vault.createFolder("F");
		const file = await vault.create("F/a.md", "x");
		await vault.modify(file, "y");
		await vault.rename(file, "F/b.md");
		await vault.delete(file);

		expect(log).toEqual(["create F", "create F/a.md", "modify F/a.md", "rename F/b.md <- F/a.md", "delete F/b.md"]);
	});

	it("seed populates files and folders silently", () => {
		const vault = new FakeVault();
		const log = recordEvents(vault);

		vault.seed({ "A/B/c.md": "c", "d.md": "d" });

		expect(log).toEqual([]);
		expect(vault.getFolderByPath("A/B")?.parent?.path).toBe("A");
		expect(vault.getMarkdownFiles().map((f) => f.path).sort()).toEqual(["A/B/c.md", "d.md"]);
	});
});

describe("FakeVault rename and delete", () => {
	it("rename of a folder moves its descendants and fires rename for each", async () => {
		const vault = new FakeVault();
		vault.seed({ "Old/sub/a.md": "a" });
		const log = recordEvents(vault);
		const file = vault.getFileByPath("Old/sub/a.md");

		const folder = vault.getFolderByPath("Old");
		if (!folder) throw new Error("seed failed");
		await vault.rename(folder, "New");

		expect(file?.path).toBe("New/sub/a.md");
		expect(vault.getAbstractFileByPath("Old")).toBeNull();
		expect(vault.contentOf("New/sub/a.md")).toBe("a");
		expect(log).toEqual(["rename New <- Old", "rename New/sub <- Old/sub", "rename New/sub/a.md <- Old/sub/a.md"]);
	});

	it.each([["Old", "Old"], ["Old", "Old/sub/Old"]])("rename of %s to %s (itself or inside itself) throws and leaves the vault intact", async (from, to) => {
		const vault = new FakeVault();
		vault.seed({ "Old/sub/a.md": "a" });
		const log = recordEvents(vault);
		const folder = vault.getFolderByPath(from);
		if (!folder) throw new Error("seed failed");

		await expect(vault.rename(folder, to)).rejects.toThrow(/into itself/);

		expect(folder.path).toBe("Old");
		expect(vault.getFileByPath("Old/sub/a.md")?.parent?.path).toBe("Old/sub");
		expect(vault.contentOf("Old/sub/a.md")).toBe("a");
		expect(vault.getAllLoadedFiles().map((f) => f.path).sort()).toEqual(["/", "Old", "Old/sub", "Old/sub/a.md"]);
		expect(vault.writeLog).toEqual([]);
		expect(log).toEqual([]);
	});

	it("rename onto an existing path throws", async () => {
		const vault = new FakeVault();
		vault.seed({ "a.md": "a", "b.md": "b" });

		const file = vault.getFileByPath("a.md");
		if (!file) throw new Error("seed failed");
		await expect(vault.rename(file, "b.md")).rejects.toThrow(/already exists/i);
		expect(vault.contentOf("b.md")).toBe("b");
	});

	it("delete of a non-empty folder requires force", async () => {
		const vault = new FakeVault();
		vault.seed({ "F/a.md": "a" });
		const folder = vault.getFolderByPath("F");
		if (!folder) throw new Error("seed failed");

		await expect(vault.delete(folder)).rejects.toThrow(/not empty/i);
		await vault.delete(folder, true);

		expect(vault.getAllLoadedFiles().map((f) => f.path)).toEqual(["/"]);
	});

	it("trash removes the file and records it", async () => {
		const vault = new FakeVault();
		vault.seed({ "a.md": "a" });
		const file = vault.getFileByPath("a.md");
		if (!file) throw new Error("seed failed");

		await vault.trash(file, true);

		expect(vault.getFileByPath("a.md")).toBeNull();
		expect(vault.trashed).toEqual(["a.md"]);
	});
});

describe("FakeVault lookups and write log", () => {
	it("typed lookups only return the matching kind", () => {
		const vault = new FakeVault();
		vault.seed({ "F/a.md": "a", "F/img.png": "" });

		expect(vault.getFileByPath("F")).toBeNull();
		expect(vault.getFolderByPath("F/a.md")).toBeNull();
		expect(vault.getAbstractFileByPath("/")).toBe(vault.getRoot());
		expect(vault.getRoot().path).toBe("/");
		expect(vault.getFiles()).toHaveLength(2);
		expect(vault.getMarkdownFiles()).toHaveLength(1);
	});

	it("records mutating operations only", async () => {
		const vault = new FakeVault();
		const file = await vault.create("a.md", "x");
		await vault.read(file);
		await vault.process(file, (s) => s);
		await vault.rename(file, "b.md");

		expect(vault.writeLog).toEqual([
			{ op: "create", path: "a.md" },
			{ op: "process", path: "a.md" },
			{ op: "rename", path: "a.md", newPath: "b.md" },
		]);
	});

	it("looks paths up exactly, so an NFD path is not found by its NFC spelling", () => {
		const vault = new FakeVault();
		const nfd = "ご.md".normalize("NFD");
		vault.seed({ [nfd]: "" });

		expect(vault.getFileByPath("ご.md")).toBeNull();
		expect(vault.getFileByPath(nfd)).not.toBeNull();
	});
});

describe("normalizePath", () => {
	it("cleans slashes and applies NFC", () => {
		expect(normalizePath("\\a//b/" + "ご".normalize("NFD") + "/")).toBe("a/b/ご");
	});

	it("can be switched to keep NFD to emulate the regression", () => {
		setNormalizePathNfc(false);
		const nfd = "ご".normalize("NFD");

		expect(normalizePath(nfd)).toBe(nfd);
	});
});
