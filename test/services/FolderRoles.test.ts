/**
 * FolderRoles against the behavioural fake vault (T4.3): role → folder,
 * per-segment validation, encoding-independent lookup (NFD on disk is
 * generated here, never committed), folder creation and folder rename.
 */

import { describe, expect, it } from "vitest";
import { setNormalizePathNfc, TFolder, type App } from "../__mocks__/obsidian";
import { makeApp } from "../helpers/makeApp";
import { PROP } from "../../src/core/schema";
import { defaultData, DEFAULT_FOLDERS, type FolderRole, type Settings } from "../../src/core/settings";
import type { ContextNote } from "../../src/core/types";
import { bookKind } from "../../src/kinds/book";
import { chapterKind } from "../../src/kinds/chapter";
import { collectionKind } from "../../src/kinds/collection";
import { exerciseKind, BOOK_FOLDER_FIELD } from "../../src/kinds/exercise";
import { grammarKind } from "../../src/kinds/grammar";
import { kanjiKind } from "../../src/kinds/kanji";
import { noteKind } from "../../src/kinds/note";
import { vocabKind } from "../../src/kinds/vocab";
import { FolderRoles, validateFolderPattern, validateFolderSetting } from "../../src/services/FolderRoles";

const NFD = (s: string): string => s.normalize("NFD");
/** The service's own folder type (the mock's TFolder is a different type to tsc). */
type CreatedFolders = Parameters<FolderRoles["removeEmptyFolders"]>[0] extends readonly (infer F)[] ? F[] : never;
/** Parent NFC, last segment NFD. */
const MIXED = (s: string): string => {
	const cut = s.lastIndexOf("/");
	return `${s.slice(0, cut)}/${NFD(s.slice(cut + 1))}`;
};

function settingsWith(patch: Partial<Settings> = {}): Settings {
	return { ...defaultData().settings, ...patch };
}

function setup(files: Record<string, string> = {}, patch: Partial<Settings> = {}): { app: App; roles: FolderRoles; settings: Settings } {
	const app = makeApp({ files });
	const settings = settingsWith(patch);
	return { app, roles: new FolderRoles(app as never, () => settings), settings };
}

function okValue(r: { ok: true; value: string } | { ok: false }): string {
	if (!r.ok) throw new Error("expected ok");
	return r.value;
}

const bookContext = (props: Record<string, unknown>): ContextNote => ({
	path: "b.md",
	kind: "book",
	bookCode: "GenSI",
	title: "Genki",
	tags: [],
	props,
});

describe("FolderRoles.resolve", () => {
	it("AC-2.9: places each kind in the folder configured for its role", () => {
		const { roles, settings } = setup();
		const cases = [
			[vocabKind(settings), DEFAULT_FOLDERS.vocab],
			[kanjiKind(settings), DEFAULT_FOLDERS.kanji],
			[grammarKind(settings), DEFAULT_FOLDERS.grammar],
			[collectionKind(settings), DEFAULT_FOLDERS.collections],
			[noteKind(settings), DEFAULT_FOLDERS.notes],
		] as const;
		for (const [kind, folder] of cases) expect(okValue(roles.resolve(kind, {}, null))).toBe(folder);
	});

	it("uses custom folder settings in NFC", () => {
		const { roles, settings } = setup({}, { folders: { ...DEFAULT_FOLDERS, vocab: NFD("語彙/ご") } });
		expect(okValue(roles.resolve(vocabKind(settings), {}, null))).toBe("語彙/ご");
	});

	it("places a book below the books folder with the book folder pattern", () => {
		const { roles, settings } = setup();
		const values = { [PROP.bookFamily]: "Genki", [PROP.bookLevel]: "1" };
		expect(okValue(roles.resolve(bookKind(settings), values, null))).toBe(`${DEFAULT_FOLDERS.books}/Genki/1`);
	});

	it("places a chapter in its book's folder and honours a custom pattern", () => {
		const { roles, settings } = setup({}, { bookFolderPattern: "{code}" });
		const ctx = bookContext({ [PROP.bookCode]: "GenSI" });
		expect(okValue(roles.resolve(chapterKind(settings), {}, ctx))).toBe(`${DEFAULT_FOLDERS.books}/GenSI`);
	});

	it("places an exercise below the exercises folder in the book's sub-folder", () => {
		const { roles, settings } = setup();
		const result = roles.resolve(exerciseKind(settings), { [BOOK_FOLDER_FIELD]: "Genki/1" }, null);
		expect(okValue(result)).toBe(`${DEFAULT_FOLDERS.exercises}/Genki/1`);
	});

	it("rejects an invalid role folder setting with path-invalid", () => {
		const { roles, settings } = setup({}, { folders: { ...DEFAULT_FOLDERS, grammar: "a/../b" } });
		const result = roles.resolve(grammarKind(settings), {}, null);
		expect(result).toMatchObject({ ok: false, error: { code: "path-invalid" } });
	});

	it("rejects an invalid book folder pattern for books and exercises", () => {
		const { roles, settings } = setup({}, { bookFolderPattern: "{family}/../x" });
		const values = { [PROP.bookFamily]: "Genki", [PROP.bookLevel]: "1" };
		expect(roles.resolve(bookKind(settings), values, null)).toMatchObject({ ok: false, error: { code: "path-invalid" } });
		expect(roles.resolve(exerciseKind(settings), {}, null)).toMatchObject({ ok: false, error: { code: "path-invalid" } });
	});

	it("rejects an invalid sub-folder from a kind", () => {
		const { roles, settings } = setup();
		const result = roles.resolve(exerciseKind(settings), { [BOOK_FOLDER_FIELD]: "Genki/../../x" }, null);
		expect(result).toMatchObject({ ok: false, error: { code: "path-invalid" } });
	});

	it("reads the templates role from the template folder setting", () => {
		const { roles } = setup({}, { templateFolder: "Tpl" });
		expect(okValue(roles.folderOf("templates"))).toBe("Tpl");
	});
});

describe("validateFolderSetting / validateFolderPattern", () => {
	it.each(["..", ".", "a/../b", "a/./b", "a//b", " /x", "x/ ", "/abs", "\\abs", "C:x", "a\\..\\b"])("rejects %j", (value) => {
		expect(validateFolderSetting("vocab", value)).toMatchObject({ ok: false, error: { code: "path-invalid" } });
	});

	it.each(["a:b", "a?b", "a /b", "CON", "x/CON/y", "a#b", " lead"])("rejects %j, which sanitising would rename", (value) => {
		expect(validateFolderSetting("vocab", value)).toMatchObject({ ok: false, error: { code: "path-invalid" } });
		expect(validateFolderPattern(value)).toMatchObject({ ok: false, error: { code: "path-invalid" } });
		expect(validateFolderPattern(`{family}/${value}`)).toMatchObject({ ok: false, error: { code: "path-invalid" } });
	});

	it("keeps placeholders and the default Japanese folder names valid", () => {
		expect(validateFolderPattern("{family} - {type}/{level}")).toEqual({ ok: true, value: "{family} - {type}/{level}" });
		for (const folder of Object.values(DEFAULT_FOLDERS).filter((f) => f !== "")) {
			expect(validateFolderSetting("vocab", folder)).toEqual({ ok: true, value: folder });
		}
	});

	it("rejects an empty setting for every role but home", () => {
		const roles: FolderRole[] = ["vocab", "kanji", "grammar", "collections", "notes", "books", "exercises", "templates"];
		for (const role of roles) expect(validateFolderSetting(role, "  ").ok).toBe(false);
		expect(validateFolderSetting("home", "")).toEqual({ ok: true, value: "" });
	});

	it("accepts a valid setting, trims trailing slashes and returns NFC", () => {
		expect(validateFolderSetting("vocab", `${NFD("語彙 - ごい")}/`)).toEqual({ ok: true, value: "語彙 - ごい" });
	});

	it("validates book folder pattern segments", () => {
		expect(validateFolderPattern("{family}/{level}").ok).toBe(true);
		for (const bad of ["{family}/..", "/{family}", "{family}//{level}", ""]) {
			expect(validateFolderPattern(bad)).toMatchObject({ ok: false, error: { code: "path-invalid" } });
		}
	});
});

describe("FolderRoles.findFolder (AC-18.5)", () => {
	const folder = DEFAULT_FOLDERS.vocab;
	const spellings = { nfc: (s: string) => s, nfd: NFD, mixed: MIXED } as const;
	const names = Object.keys(spellings) as Array<keyof typeof spellings>;
	const matrix = names.flatMap((disk) => names.map((query) => [disk, query] as const));

	it.each(matrix)("AC-18.5: folder on disk %s is found by a %s path", (disk, query) => {
		setNormalizePathNfc(false);
		const { app, roles } = setup({ [`${spellings[disk](folder)}/x.md`]: "" });
		const found = roles.findFolder(spellings[query](folder));
		expect(found).toBeInstanceOf(TFolder);
		expect(found).toBe(app.vault.getAbstractFileByPath(spellings[disk](folder)));
		expect(roles.folderExists(spellings[query](folder))).toBe(true);
	});

	it("does not match a different name", () => {
		const { roles } = setup({ [`${NFD(folder)}/x.md`]: "" });
		expect(roles.findFolder(`${folder}x`)).toBeNull();
		expect(roles.folderExists(DEFAULT_FOLDERS.kanji)).toBe(false);
	});

	it("returns the root for an empty path and null for a file", () => {
		const { app, roles } = setup({ "a/b.md": "" });
		expect(roles.findFolder("")).toBe(app.vault.getRoot());
		expect(roles.findFolder("a/b.md")).toBeNull();
		expect(roles.findEntry(NFD("a/b.md"))).not.toBeNull();
	});
});

describe("FolderRoles.ensureFolder", () => {
	it("creates missing segments parent to child", async () => {
		const { app, roles } = setup();
		const created = await roles.ensureFolder("a/b/c");
		expect(created.path).toBe("a/b/c");
		expect(app.vault.writeLog.map((w) => w.path)).toEqual(["a", "a/b", "a/b/c"]);
	});

	it("reuses an existing NFD parent instead of creating an NFC twin", async () => {
		setNormalizePathNfc(false);
		const parent = NFD("日本語の柱/語彙 - ごい");
		const { app, roles } = setup({ [`${parent}/x.md`]: "" });
		const created = await roles.ensureFolder("日本語の柱/語彙 - ごい/新");
		expect(created.path).toBe(`${parent}/新`);
		expect(app.vault.writeLog).toEqual([{ op: "createFolder", path: `${parent}/新` }]);
	});

	it("returns an existing folder without writing", async () => {
		const { app, roles } = setup({ "a/x.md": "" });
		expect((await roles.ensureFolder("a")).path).toBe("a");
		expect(app.vault.writeLog).toEqual([]);
	});

	it("tolerates an 'exists' error when the folder is there afterwards", async () => {
		const { app, roles } = setup();
		const vault = app.vault;
		const original = vault.createFolder.bind(vault);
		vault.createFolder = async (path: string) => {
			await original(path);
			throw new Error("Folder already exists.");
		};
		expect((await roles.ensureFolder("a/b")).path).toBe("a/b");
	});

	it("rethrows a creation error when nothing was created", async () => {
		const { app, roles } = setup();
		app.vault.failNext("createFolder", new Error("Folder already exists."));
		await expect(roles.ensureFolder("a")).rejects.toThrow("Folder already exists.");
	});

	it("fails on a segment blocked by a file and creates nothing below it", async () => {
		const { app, roles } = setup({ "a.md": "", "a": "" });
		await expect(roles.ensureFolder("a/b")).rejects.toThrow();
		expect(app.vault.writeLog).toEqual([]);
	});

	it("is usable as the folderExists predicate after creation", async () => {
		const { roles } = setup();
		const exists = roles.folderExists;
		expect(exists("a")).toBe(false);
		await roles.ensureFolder("a");
		expect(exists("a")).toBe(true);
	});

	it("records only the folders it created, parent to child", async () => {
		const { roles } = setup({ "a/x.md": "" });
		const created: CreatedFolders = [];
		await roles.ensureFolder("a/b/c", created);
		expect(created.map((f) => f.path)).toEqual(["a/b", "a/b/c"]);
	});

	it("keeps the folders created before a later segment failed", async () => {
		const { app, roles } = setup();
		const created: CreatedFolders = [];
		app.vault.failNext("createFolder", new Error("disk full"), { skip: 1 });
		await expect(roles.ensureFolder("a/b", created)).rejects.toThrow("disk full");
		expect(created.map((f) => f.path)).toEqual(["a"]);
	});
});

describe("FolderRoles.removeEmptyFolders", () => {
	it("deletes the given folders deepest first while they are empty", async () => {
		const { app, roles } = setup();
		const created: CreatedFolders = [];
		await roles.ensureFolder("a/b", created);
		const left = await roles.removeEmptyFolders(created);
		expect(left).toEqual([]);
		expect(app.vault.getAbstractFileByPath("a")).toBeNull();
		expect(app.vault.writeLog.filter((w) => w.op === "delete").map((w) => w.path)).toEqual(["a/b", "a"]);
	});

	it("keeps and returns a folder that is not empty or cannot be deleted, never throwing", async () => {
		const { app, roles } = setup();
		const created: CreatedFolders = [];
		await roles.ensureFolder("a/b", created);
		await app.vault.create("a/b/keep.md", "");
		const left = await roles.removeEmptyFolders(created);
		expect(left.map((f) => f.path)).toEqual(["a/b", "a"]);

		const other = setup();
		const made: CreatedFolders = [];
		await other.roles.ensureFolder("c", made);
		other.app.vault.failNext("delete");
		expect((await other.roles.removeEmptyFolders(made)).map((f) => f.path)).toEqual(["c"]);
	});
});

describe("FolderRoles rename (AC-20.1)", () => {
	const OLD = DEFAULT_FOLDERS.grammar;
	const NEW = "日本語の柱 - にほんごのはしら (Pillars of Japanese)/文法";

	it("AC-20.1: offers a rename when the old folder exists and the new path is free", () => {
		setNormalizePathNfc(false);
		const { app, roles } = setup({ [`${NFD(OLD)}/て形.md`]: "" });
		const offer = roles.renameOffer("grammar", OLD, NEW);
		expect(offer).toEqual({ role: "grammar", from: app.vault.getAbstractFileByPath(NFD(OLD)), to: NEW });
	});

	it("offers nothing when the old folder is missing", () => {
		const { roles } = setup();
		expect(roles.renameOffer("grammar", OLD, NEW)).toBeNull();
	});

	it("offers nothing when the new path is taken by a folder or a file, in any spelling", () => {
		const { roles } = setup({ [`${OLD}/x.md`]: "", [`${NFD(NEW)}/y.md`]: "" });
		expect(roles.renameOffer("grammar", OLD, NEW)).toBeNull();
		const withFile = setup({ [`${OLD}/x.md`]: "", "Taken": "" });
		expect(withFile.roles.renameOffer("grammar", OLD, "Taken")).toBeNull();
	});

	it("offers nothing for the same folder, a path inside it or an invalid new path", () => {
		const { roles } = setup({ [`${OLD}/x.md`]: "" });
		expect(roles.renameOffer("grammar", OLD, NFD(OLD))).toBeNull();
		expect(roles.renameOffer("grammar", OLD, `${OLD}/sub`)).toBeNull();
		expect(roles.renameOffer("grammar", OLD, "a/../b")).toBeNull();
		expect(roles.renameOffer("grammar", OLD, "")).toBeNull();
	});

	it("AC-20.1: renames with fileManager.renameFile and moves the notes", async () => {
		const { app, roles } = setup({ [`${OLD}/て形.md`]: "body" });
		const offer = roles.renameOffer("grammar", OLD, NEW);
		if (!offer) throw new Error("expected offer");
		expect(await roles.renameFolder(offer)).toEqual({ ok: true });
		expect(app.vault.contentOf(`${NEW}/て形.md`)).toBe("body");
		expect(app.vault.getAbstractFileByPath(OLD)).toBeNull();
		expect(app.vault.writeLog).toContainEqual({ op: "rename", path: OLD, newPath: NEW });
	});

	it("creates a missing parent of the new path first", async () => {
		const { app, roles } = setup({ [`${OLD}/x.md`]: "" });
		const offer = roles.renameOffer("grammar", OLD, "Neu/Grammatik");
		if (!offer) throw new Error("expected offer");
		expect(await roles.renameFolder(offer)).toEqual({ ok: true });
		expect(app.vault.getFolderByPath("Neu/Grammatik")).not.toBeNull();
	});

	it("reports write-failed and leaves the vault unchanged when the rename fails", async () => {
		const { app, roles } = setup({ [`${OLD}/x.md`]: "" });
		const offer = roles.renameOffer("grammar", OLD, NEW);
		if (!offer) throw new Error("expected offer");
		app.vault.failNext("rename");
		expect(await roles.renameFolder(offer)).toMatchObject({ ok: false, error: { code: "write-failed" } });
		expect(app.vault.getFolderByPath(OLD)).not.toBeNull();
		expect(app.vault.writeLog).toEqual([]);
	});

	it("removes the parent folders it created when the rename fails", async () => {
		const { app, roles } = setup({ [`${OLD}/x.md`]: "" });
		const offer = roles.renameOffer("grammar", OLD, "Neu/Tief/Grammatik");
		if (!offer) throw new Error("expected offer");
		app.vault.failNext("rename");
		expect(await roles.renameFolder(offer)).toMatchObject({ ok: false, error: { code: "write-failed" } });
		expect(app.vault.getAbstractFileByPath("Neu")).toBeNull();
		expect(app.vault.writeLog.filter((w) => w.op === "delete").map((w) => w.path)).toEqual(["Neu/Tief", "Neu"]);
		expect(app.vault.getFolderByPath(OLD)).not.toBeNull();
	});

	it("keeps a created parent that is no longer empty", async () => {
		const { app, roles } = setup({ [`${OLD}/x.md`]: "" });
		const offer = roles.renameOffer("grammar", OLD, "Neu/Grammatik");
		if (!offer) throw new Error("expected offer");
		const vault = app.vault;
		const rename = vault.rename.bind(vault);
		vault.rename = async (file, newPath) => {
			vault.seed({ "Neu/other.md": "" });
			vault.failNext("rename");
			await rename(file, newPath);
		};
		expect(await roles.renameFolder(offer)).toMatchObject({ ok: false, error: { code: "write-failed" } });
		expect(vault.getFolderByPath("Neu")).not.toBeNull();
	});

	it("still reports write-failed when removing a created parent fails", async () => {
		const { app, roles } = setup({ [`${OLD}/x.md`]: "" });
		const offer = roles.renameOffer("grammar", OLD, "Neu/Grammatik");
		if (!offer) throw new Error("expected offer");
		app.vault.failNext("rename");
		app.vault.failNext("delete");
		expect(await roles.renameFolder(offer)).toMatchObject({ ok: false, error: { code: "write-failed" } });
		expect(app.vault.getFolderByPath("Neu")).not.toBeNull();
	});

	it("reports path-blocked when the target was taken after the offer", async () => {
		const { app, roles } = setup({ [`${OLD}/x.md`]: "" });
		const offer = roles.renameOffer("grammar", OLD, NEW);
		if (!offer) throw new Error("expected offer");
		app.vault.seed({ [`${NEW}/y.md`]: "" });
		expect(await roles.renameFolder(offer)).toMatchObject({ ok: false, error: { code: "path-blocked" } });
	});
});

describe("FolderRoles.roleOf (folder → role for the context-menu pre-selection)", () => {
	it("returns the role of a role folder and of folders below it", () => {
		const { roles } = setup();
		expect(roles.roleOf(DEFAULT_FOLDERS.vocab)).toBe("vocab");
		expect(roles.roleOf(`${DEFAULT_FOLDERS.books}/Genki/1`)).toBe("books");
		expect(roles.roleOf(`${DEFAULT_FOLDERS.templates}/`)).toBe("templates");
	});

	it("matches an NFD spelling", () => {
		setNormalizePathNfc(false);
		const { roles } = setup();
		expect(roles.roleOf(NFD(`${DEFAULT_FOLDERS.exercises}/Genki`))).toBe("exercises");
	});

	it("prefers the deepest role folder", () => {
		const { roles } = setup({}, { folders: { ...DEFAULT_FOLDERS, vocab: "J", kanji: "J/K" } });
		expect(roles.roleOf("J/K/x")).toBe("kanji");
		expect(roles.roleOf("J/x")).toBe("vocab");
	});

	it("returns null for unrelated folders and shared parents; home only for the root", () => {
		const { roles } = setup();
		expect(roles.roleOf("Elsewhere")).toBeNull();
		expect(roles.roleOf("日本語の柱 - にほんごのはしら (Pillars of Japanese)")).toBeNull();
		expect(roles.roleOf(`${DEFAULT_FOLDERS.vocab}x`)).toBeNull();
		expect(roles.roleOf("")).toBe("home");
		expect(roles.roleOf("/")).toBe("home");
	});
});
