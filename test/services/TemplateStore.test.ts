/**
 * TemplateStore against the behavioural fake vault (T4.4): resolve with the
 * bundled fallback, render (ADR-5, property rules with code patterns),
 * validation, status / update / .new.md / diff / skip / restore (ADR-8) and
 * the once-per-version update notice.
 */

import { describe, expect, it } from "vitest";
import YAML from "yaml";
import { Notice, TFile, type App } from "../__mocks__/obsidian";
import { makeApp } from "../helpers/makeApp";
import { hashTemplate } from "../../src/core/template/hash";
import { TemplateError } from "../../src/core/template/engine";
import { defaultData, type ManabiData, type Settings } from "../../src/core/settings";
import type { TemplateId, Value } from "../../src/core/types";
import type { Yaml } from "../../src/core/yaml";
import { bookKind } from "../../src/kinds/book";
import { chapterKind } from "../../src/kinds/chapter";
import { collectionKind } from "../../src/kinds/collection";
import { exerciseKind } from "../../src/kinds/exercise";
import { grammarKind } from "../../src/kinds/grammar";
import { kanjiKind } from "../../src/kinds/kanji";
import { noteKind } from "../../src/kinds/note";
import { createRegistry } from "../../src/kinds/registry";
import { vocabKind } from "../../src/kinds/vocab";
import { FolderRoles } from "../../src/services/FolderRoles";
import { TEMPLATE_IDS } from "../../src/services/TemplateCatalogue";
import { TemplatePathError, TemplateRenderError, TemplateStore } from "../../src/services/TemplateStore";

const FOLDER = "Templates";
const VERSION = "1.1.0";
const yamlPort: Yaml = { parse: (text) => YAML.parse(text) as unknown, stringify: (value) => YAML.stringify(value) };
const registry = createRegistry({
	vocab: vocabKind,
	kanji: kanjiKind,
	grammar: grammarKind,
	collection: collectionKind,
	note: noteKind,
	book: bookKind,
	chapter: chapterKind,
	exercise: exerciseKind,
});

interface Setup {
	app: App;
	store: TemplateStore;
	data: ManabiData;
	settings: Settings;
	saves: () => number;
}

function setup(files: Record<string, string> = {}, patch: Partial<Settings> = {}, version = VERSION): Setup {
	const app = makeApp({ files });
	const data = defaultData();
	data.settings = { ...data.settings, folders: { ...data.settings.folders, templates: FOLDER }, ...patch };
	let saveCount = 0;
	const store = new TemplateStore({
		app: app as never,
		folders: new FolderRoles(app as never, () => data.settings),
		kinds: registry,
		settings: () => data.settings,
		manifest: () => data.templates,
		save: async () => {
			saveCount++;
		},
		pluginVersion: version,
		yaml: yamlPort,
	});
	return { app, store, data, settings: data.settings, saves: () => saveCount };
}

function templateFolderPatch(templates: string): Partial<Settings> {
	return { folders: { ...defaultData().settings.folders, templates } };
}

const path = (id: TemplateId, folder = FOLDER): string => `${folder}/${id}.md`;
const kind = (id: Exclude<TemplateId, "home">, settings: Settings) => {
	const k = registry.get(id, settings);
	if (k === null) throw new Error(id);
	return k;
};

function frontmatter(text: string): Record<string, unknown> {
	const m = /^---\n([\s\S]*?)\n?---\n/.exec(text);
	if (m === null) throw new Error(`no frontmatter in ${text}`);
	return (YAML.parse(m[1] ?? "") ?? {}) as Record<string, unknown>;
}

async function catchError(p: Promise<unknown>): Promise<unknown> {
	try {
		await p;
	} catch (e) {
		return e;
	}
	throw new Error("expected a rejection");
}

const notices = (): string[] => Notice._instances.map((n) => n.message);

describe("TemplateStore.resolve", () => {
	it("AC-15.1 uses the vault template when present", async () => {
		const { store } = setup({ [path("vocab")]: "---\n---\nMine" });
		await expect(store.resolve("vocab")).resolves.toMatchObject({ text: "---\n---\nMine", source: "vault" });
		expect(notices()).toEqual([]);
	});

	it("AC-15.1 finds a template whose file name is stored in NFD", async () => {
		const folder = "テンプレート";
		const { store } = setup({ [`${folder}/vocab.md`.normalize("NFD")]: "NFD body" }, templateFolderPatch(folder));
		await expect(store.resolve("vocab")).resolves.toMatchObject({ text: "NFD body", source: "vault" });
	});

	it("AC-15.1 falls back to the bundled default and offers Restore in a notice", async () => {
		const { app, store } = setup();
		const r = await store.resolve("kanji");
		expect(r).toMatchObject({ text: store.bundledText("kanji"), source: "bundled", path: path("kanji") });
		expect(notices()).toEqual([expect.stringContaining("“kanji” is missing")]);
		const button = Notice._instances[0]?.messageEl.querySelector("button");
		expect(button?.textContent).toBe("Restore template");
		button?.click();
		await new Promise((resolve) => setTimeout(resolve, 0));
		expect(app.vault.contentOf(path("kanji"))).toBe(store.bundledText("kanji"));
	});

	it("AC-15.4 uses the bundled default once when asked, without a notice", async () => {
		const { store } = setup({ [path("vocab")]: "broken" });
		await expect(store.resolve("vocab", { useDefault: true })).resolves.toMatchObject({ source: "bundled" });
		expect(notices()).toEqual([]);
	});
});

describe("TemplateStore.render", () => {
	it("renders valid frontmatter through parse and stringify, without the help comment", async () => {
		const { store, settings } = setup();
		const values: Record<string, Value> = { title: "食べる", reading: "たべる", type: "verb", meaning_en: "to eat", description: "to eat" };
		const { text, warnings } = await store.render("vocab", kind("vocab", settings), values, "manabi");
		expect(warnings).toEqual([]);
		expect(text).not.toContain("manabi:help");
		const fm = frontmatter(text);
		expect(fm["tags"]).toEqual(expect.arrayContaining(["manabi/vocab/verb", "linker-include"]));
		expect(fm["reading"]).toBe("たべる");
		expect(fm["aliases"]).toEqual(["たべる"]);
		expect(fm["meaning_en"]).toBe("to eat");
	});

	it("falls back to the default without the Restore notice when notify is false", async () => {
		const { store } = setup();
		const { text } = await store.render("home", null, {}, "manabi", { notify: false });
		expect(text).toContain("manabi-home");
		expect(notices()).toEqual([]);
	});

	it("keeps YAML 1.1 words and numeric titles as strings", async () => {
		const tpl = '---\nname: "{{title}}"\n---\n';
		for (const title of ["no", "null", "~", "1e3", "2024", "off", "1_000"]) {
			const { store, settings } = setup({ [path("note")]: tpl });
			const { text } = await store.render("note", kind("note", settings), { title, description: title }, "manabi");
			const fm = frontmatter(text);
			expect(fm["name"]).toBe(title);
			expect(fm["description"]).toBe(title);
			const fm11 = YAML.parse(/^---\n([\s\S]*?)---\n/.exec(text)?.[1] ?? "", { version: "1.1" }) as Record<string, unknown>;
			expect(fm11["name"]).toBe(title);
		}
	});

	it("injects the system keys passed by the caller", async () => {
		const { store, settings } = setup();
		const { text } = await store.render("kanji", kind("kanji", settings), { title: "食", strokes: "9" }, "manabi", {
			systemKeys: [
				{ key: "strokes", value: 9 },
				{ key: "tags", value: ["manabi/book/gensv1"] },
			],
		});
		const fm = frontmatter(text);
		expect(fm["strokes"]).toBe(9);
		expect(fm["tags"]).toEqual(expect.arrayContaining(["manabi/kanji", "manabi/book/gensv1"]));
	});

	it.each([
		["aliases: x", "aliases"],
		["strokes: abc", "strokes"],
		["jlpt: N6", "jlpt"],
		['book: "Genki"', "book"],
	])("AC-15.4 a template with %j aborts with template-property", async (line, key) => {
		const { app, store, settings } = setup({ [path("chapter")]: `---\n${line}\n---\nBody` });
		const writes = app.vault.writeLog.length;
		const e = await catchError(store.render("chapter", kind("chapter", settings), { title: "Intro" }, "manabi"));
		expect(e).toBeInstanceOf(TemplateError);
		expect(e).toMatchObject({ code: "template-property" });
		expect((e as TemplateError).problems.join(" ")).toContain(key);
		expect(app.vault.writeLog.length).toBe(writes);
	});

	it("AC-15.4 a bad book_code aborts with template-property and writes nothing", async () => {
		const { app, store, settings } = setup();
		const writes = app.vault.writeLog.length;
		const e = await catchError(store.render("book", kind("book", settings), { title: "Genki", book_code: "bad code!" }, "manabi"));
		expect(e).toMatchObject({ code: "template-property", source: "bundled", path: path("book") });
		expect((e as TemplateError).problems).toEqual(['book_code "bad code!" does not match its pattern.']);
		expect(app.vault.writeLog.length).toBe(writes);
	});

	it.each([
		["chapter_code", "GenSV1-1", "exercise"],
		["collection_code", "Time Expressions", "collection"],
	] as const)("AC-15.4 a bad %s aborts with template-property", async (key, value, id) => {
		const { store, settings } = setup();
		const e = await catchError(store.render(id, kind(id, settings), { title: "x", [key]: value }, "manabi"));
		expect((e as TemplateError).problems).toEqual([`${key} ${JSON.stringify(value)} does not match its pattern.`]);
	});

	it("accepts the codes core/codes produces", async () => {
		const { store, settings } = setup();
		const r = await store.render("exercise", kind("exercise", settings), { title: "Drill", book_code: "GenSV1", chapter_code: "GenSV1C01", chapter: "[[GenSV1C01 - Intro]]" }, "manabi");
		expect(frontmatter(r.text)).toMatchObject({ book_code: "GenSV1", chapter_code: "GenSV1C01" });
	});

	it("AC-15.4 invalid YAML aborts with template-yaml and names the vault template for Open template", async () => {
		const { store, settings } = setup({ [path("vocab")]: "---\na: [\n---\n" });
		const e = await catchError(store.render("vocab", kind("vocab", settings), { title: "x" }, "manabi"));
		expect(e).toBeInstanceOf(TemplateRenderError);
		expect(e).toMatchObject({ code: "template-yaml", templateId: "vocab", source: "vault", path: path("vocab") });
	});

	it("AC-15.4 Use default once renders the bundled template although the vault one is broken", async () => {
		const { store, settings } = setup({ [path("vocab")]: "---\na: [\n---\n" });
		const r = await store.render("vocab", kind("vocab", settings), { title: "x" }, "manabi", { useDefault: true });
		expect(frontmatter(r.text)["tags"]).toContain("manabi/vocab/other");
	});

	it("returns unknown placeholders as warnings and leaves them as written", async () => {
		const { store, settings } = setup({ [path("note")]: "---\n---\n{{meaning_fr}}" });
		const r = await store.render("note", kind("note", settings), { title: "x" }, "manabi");
		expect(r.warnings).toEqual(["meaning_fr"]);
		expect(r.text).toContain("{{meaning_fr}}");
	});
});

describe("TemplateStore.validateAll", () => {
	it("AC-15.6 reports every bundled template as OK and writes nothing", async () => {
		const { app, store } = setup();
		const report = await store.validateAll();
		expect(report.entries.map((e) => e.id)).toEqual([...TEMPLATE_IDS]);
		expect(report.entries.filter((e) => !e.ok)).toEqual([]);
		expect(app.vault.writeLog).toEqual([]);
	});

	it("AC-15.6 lists the problems of a broken vault template", async () => {
		const { app, store } = setup({ [path("grammar")]: "---\nstrokes: abc\n---\n{{oops}}", [path("kanji")]: "---\nx: [\n---\n" });
		const report = await store.validateAll();
		const byId = Object.fromEntries(report.entries.map((e) => [e.id, e]));
		expect(byId["grammar"]).toEqual({ id: "grammar", ok: false, problems: ["strokes must be a number."] });
		expect(byId["kanji"]?.ok).toBe(false);
		expect(byId["kanji"]?.problems[0]).toContain("not valid YAML");
		expect(byId["vocab"]?.ok).toBe(true);
		expect(app.vault.writeLog).toEqual([]);
		expect(notices()).toEqual([]);
	});

	it("AC-15.6 reports unknown placeholders", async () => {
		const { store } = setup({ [path("note")]: "---\n---\n{{oops}}" });
		const report = await store.validateAll();
		expect(report.entries.find((e) => e.id === "note")).toEqual({ id: "note", ok: false, problems: ["Unknown placeholder {{oops}} is left as written."] });
	});
});

describe("TemplateStore.status", () => {
	it("AC-15.7 lists default, modified, update and missing", async () => {
		const old = "old default";
		const s = setup({ [path("vocab")]: "", [path("kanji")]: old, [path("grammar")]: "edited" });
		s.app.vault.seed({ [path("vocab")]: s.store.bundledText("vocab") });
		s.data.templates.entries = {
			vocab: { writtenHash: await hashTemplate(s.store.bundledText("vocab")), skippedHashes: [] },
			kanji: { writtenHash: await hashTemplate(old), skippedHashes: [] },
			grammar: { writtenHash: await hashTemplate("written"), skippedHashes: [] },
		};
		const rows = Object.fromEntries((await s.store.status()).map((r) => [r.id, r]));
		expect(rows["vocab"]).toEqual({ id: "vocab", path: path("vocab"), status: "default", newerAvailable: false });
		expect(rows["kanji"]).toMatchObject({ status: "update", newerAvailable: true });
		expect(rows["grammar"]).toMatchObject({ status: "modified", newerAvailable: true });
		expect(rows["book"]).toMatchObject({ status: "missing", newerAvailable: false });
	});

	it("AC-15.7 adopts a file equal to the bundled default without a manifest entry", async () => {
		const s = setup();
		s.app.vault.seed({ [path("note")]: s.store.bundledText("note").replace(/\n/g, "\r\n") });
		const rows = await s.store.status();
		expect(rows.find((r) => r.id === "note")?.status).toBe("default");
		expect(s.data.templates.entries.note).toEqual({ writtenHash: await hashTemplate(s.store.bundledText("note")), skippedHashes: [] });
		expect(s.saves()).toBe(1);
	});

	it("AC-16.1 a book template written before the Collections section is offered the update", async () => {
		const s = setup();
		const previous = s.store.bundledText("book").replace("\n## Collections\n\n```manabi-collection\n```\n", "");
		s.app.vault.seed({ [path("book")]: previous });
		s.data.templates.entries = { book: { writtenHash: await hashTemplate(previous), skippedHashes: [] } };
		const rows = await s.store.status();
		expect(rows.find((r) => r.id === "book")).toMatchObject({ status: "update", newerAvailable: true });
	});

	it("AC-15.7 a template without a manifest entry that differs from the default is modified", async () => {
		const s = setup({ [path("note")]: "mine" });
		const rows = await s.store.status();
		expect(rows.find((r) => r.id === "note")).toMatchObject({ status: "modified", newerAvailable: true });
		expect(s.saves()).toBe(0);
	});
});

async function withUpdate(id: TemplateId = "kanji"): Promise<Setup & { old: string }> {
	const old = "old default\n";
	const s = setup({ [path(id)]: old });
	s.data.templates.entries[id] = { writtenHash: await hashTemplate(old), skippedHashes: ["earlier"] };
	return { ...s, old };
}

describe("TemplateStore.update", () => {
	it("AC-16.2 replaces a provably unchanged template in place", async () => {
		const s = await withUpdate();
		await expect(s.store.update("kanji")).resolves.toEqual({ ok: true });
		expect(s.app.vault.contentOf(path("kanji"))).toBe(s.store.bundledText("kanji"));
		expect(s.app.vault.writeLog).toEqual([{ op: "process", path: path("kanji") }]);
		expect(s.data.templates.entries.kanji).toEqual({ writtenHash: await hashTemplate(s.store.bundledText("kanji")), skippedHashes: ["earlier"] });
		expect(s.saves()).toBe(1);
		expect((await s.store.status()).find((r) => r.id === "kanji")?.status).toBe("default");
	});

	it("AC-16.3 never overwrites a modified template", async () => {
		const s = await withUpdate();
		s.app.vault.seed({ [path("kanji")]: "my edit" });
		await expect(s.store.update("kanji")).resolves.toEqual({ ok: false, reason: "modified" });
		expect(s.app.vault.contentOf(path("kanji"))).toBe("my edit");
		expect(s.app.vault.writeLog).toEqual([]);
	});

	it("re-verifies the hash inside vault.process and aborts when the file changed meanwhile", async () => {
		const s = await withUpdate();
		const vault = s.app.vault;
		const file = vault.getAbstractFileByPath(path("kanji"));
		if (!(file instanceof TFile)) throw new Error("seeded");
		// A concurrent edit lands right after TemplateStore read the file.
		const read = vault.read.bind(vault);
		vault.read = async (f: TFile) => {
			const text = await read(f);
			await vault.modify(file, "edited meanwhile");
			return text;
		};
		await expect(s.store.update("kanji")).resolves.toEqual({ ok: false, reason: "changed-during-update" });
		expect(vault.contentOf(path("kanji"))).toBe("edited meanwhile");
		expect(s.data.templates.entries.kanji?.writtenHash).toBe(await hashTemplate(s.old));
	});

	it("reports a missing template", async () => {
		const { store } = setup();
		await expect(store.update("vocab")).resolves.toEqual({ ok: false, reason: "missing" });
	});

	it("reports a failing write as an error", async () => {
		const s = await withUpdate();
		s.app.vault.failNext("process", new Error("disk full"));
		const r = await s.store.update("kanji");
		expect(r).toMatchObject({ ok: false, error: { code: "write-failed", detail: "disk full" } });
		expect(s.app.vault.contentOf(path("kanji"))).toBe(s.old);
	});
});

describe("TemplateStore.saveNewNext, diff, skip and restore", () => {
	it("AC-16.3 saves the new default next to the edited template", async () => {
		const s = setup({ [path("grammar")]: "my grammar" });
		await expect(s.store.saveNewNext("grammar")).resolves.toEqual({ ok: true, path: `${FOLDER}/grammar.new.md` });
		expect(s.app.vault.contentOf(`${FOLDER}/grammar.new.md`)).toBe(s.store.bundledText("grammar"));
		expect(s.app.vault.contentOf(path("grammar"))).toBe("my grammar");
	});

	it("AC-16.4 a saved new default counts as handling that version: not pending, no update notice", async () => {
		const s = setup({ [path("grammar")]: "my grammar" });
		expect((await s.store.status()).find((r) => r.id === "grammar")).toMatchObject({ status: "modified", newerAvailable: true });
		await s.store.saveNewNext("grammar");
		expect(s.data.templates.entries.grammar?.skippedHashes).toEqual([await hashTemplate(s.store.bundledText("grammar"))]);
		expect((await s.store.status()).find((r) => r.id === "grammar")).toMatchObject({ status: "modified", newerAvailable: false });
		await expect(s.store.notifyUpdatesOnce()).resolves.toBe(false);
		expect(notices()).toEqual([]);
	});

	it("a newer bundled version after a saved new default is offered again", async () => {
		const s = setup({ [path("grammar")]: "my grammar" });
		await s.store.saveNewNext("grammar");
		// The next release ships another default: the recorded hash is then an older one.
		const entry = s.data.templates.entries.grammar;
		if (entry === undefined) throw new Error("no manifest entry");
		entry.skippedHashes = ["hash of the previous default"];
		expect((await s.store.status()).find((r) => r.id === "grammar")).toMatchObject({ status: "modified", newerAvailable: true });
	});

	it.each([
		["a blocked path", { [`${FOLDER}/grammar.new.md`]: "kept" }, "path-blocked"],
		["a failing write", {}, "write-failed"],
	] as const)("a failed save of the new default (%s) records nothing", async (_, extra, code) => {
		const s = setup({ [path("grammar")]: "mine", ...extra });
		if (code === "write-failed") s.app.vault.failNext("create", new Error("disk full"));
		await expect(s.store.saveNewNext("grammar")).resolves.toMatchObject({ ok: false, error: { code } });
		expect(s.data.templates.entries.grammar).toBeUndefined();
		expect(s.saves()).toBe(0);
	});

	it("AC-16.3 never overwrites an existing .new.md", async () => {
		const s = setup({ [path("grammar")]: "mine", [`${FOLDER}/grammar.new.md`]: "kept" });
		const r = await s.store.saveNewNext("grammar");
		expect(r).toMatchObject({ ok: false, error: { code: "path-blocked" } });
		expect(s.app.vault.contentOf(`${FOLDER}/grammar.new.md`)).toBe("kept");
	});

	it("AC-16.3 diffs the vault template against the new default", async () => {
		const s = setup({ [path("note")]: "only mine\n" });
		const lines = await s.store.diff("note");
		expect(lines[0]).toEqual({ op: "del", text: "only mine" });
		expect(lines.filter((l) => l.op === "add").map((l) => l.text).join("\n")).toBe(s.store.bundledText("note").replace(/\n$/, ""));
	});

	it("AC-16.4 a skipped update is not offered again", async () => {
		const s = setup({ [path("grammar")]: "mine" });
		await s.store.skip("grammar");
		expect(s.data.templates.entries.grammar?.skippedHashes).toEqual([await hashTemplate(s.store.bundledText("grammar"))]);
		expect(s.saves()).toBe(1);
		expect((await s.store.status()).find((r) => r.id === "grammar")).toMatchObject({ status: "modified", newerAvailable: false });
		await s.store.skip("grammar");
		expect(s.data.templates.entries.grammar?.skippedHashes).toHaveLength(1);
	});

	it("AC-16.4 skipping an in-place update keeps the written hash", async () => {
		const s = await withUpdate();
		await s.store.skip("kanji");
		expect(s.data.templates.entries.kanji?.writtenHash).toBe(await hashTemplate(s.old));
		expect((await s.store.status()).find((r) => r.id === "kanji")).toMatchObject({ status: "update", newerAvailable: false });
	});

	it("AC-16.5 restores a missing template, creating its folder", async () => {
		const s = setup({}, templateFolderPatch("Support/Templates"));
		await expect(s.store.restore("book")).resolves.toEqual({ ok: true });
		expect(s.app.vault.contentOf("Support/Templates/book.md")).toBe(s.store.bundledText("book"));
		expect(s.data.templates.entries.book).toEqual({ writtenHash: await hashTemplate(s.store.bundledText("book")), skippedHashes: [] });
		expect((await s.store.status()).find((r) => r.id === "book")?.status).toBe("default");
	});

	it("AC-16.5 restores into a template folder stored in NFD", async () => {
		const folder = "テンプレート";
		const s = setup({ [`${folder}/home.md`.normalize("NFD")]: "mine" }, templateFolderPatch(folder));
		await expect(s.store.restore("book")).resolves.toEqual({ ok: true });
		expect(s.app.vault.contentOf(`${folder.normalize("NFD")}/book.md`)).toBe(s.store.bundledText("book"));
	});

	it("AC-16.5 restore never overwrites an existing template", async () => {
		const s = setup({ [path("book")]: "mine" });
		const r = await s.store.restore("book");
		expect(r).toMatchObject({ ok: false, error: { code: "path-blocked" } });
		expect(s.app.vault.contentOf(path("book"))).toBe("mine");
	});
});

describe("TemplateStore.notifyUpdatesOnce", () => {
	it("AC-16.1 shows one notice per plugin version when an update is available", async () => {
		const s = await withUpdate();
		await expect(s.store.notifyUpdatesOnce()).resolves.toBe(true);
		expect(notices()).toEqual(["Manabi 1.1.0 has newer templates. Check for template updates"]);
		expect(s.data.templates.lastNotifiedVersion).toBe(VERSION);
		await expect(s.store.notifyUpdatesOnce()).resolves.toBe(false);
		expect(notices()).toHaveLength(1);
	});

	it("AC-16.1 runs the update check from the notice", async () => {
		const s = await withUpdate();
		let opened = 0;
		s.store.onCheckUpdates = () => {
			opened++;
		};
		await s.store.notifyUpdatesOnce();
		Notice._instances[0]?.messageEl.querySelector("button")?.click();
		expect(opened).toBe(1);
	});

	it("AC-16.1 shows nothing when template notices are off", async () => {
		const s = await withUpdate();
		s.data.settings.templateNotices = false;
		await expect(s.store.notifyUpdatesOnce()).resolves.toBe(false);
		expect(notices()).toEqual([]);
	});

	it("AC-16.1 shows nothing when no update is pending", async () => {
		const s = setup();
		await expect(s.store.notifyUpdatesOnce()).resolves.toBe(false);
		expect(notices()).toEqual([]);
		expect(s.data.templates.lastNotifiedVersion).toBe("");
	});

	it("AC-16.1 notifies again after a plugin update", async () => {
		const s = await withUpdate();
		s.data.templates.lastNotifiedVersion = "1.0.0";
		await expect(s.store.notifyUpdatesOnce()).resolves.toBe(true);
	});
});

describe("TemplateStore with an invalid template folder", () => {
	it.each([
		["resolve", (s: TemplateStore) => s.resolve("vocab")],
		["status", (s: TemplateStore) => s.status()],
		["diff", (s: TemplateStore) => s.diff("vocab")],
	] as const)("%s rejects with the path-invalid error of FolderRoles", async (_name, call) => {
		const { app, store } = setup({}, templateFolderPatch("../outside"));
		const e = await catchError(call(store));
		expect(e).toBeInstanceOf(TemplatePathError);
		expect(e).toMatchObject({ code: "path-invalid", detail: "../outside" });
		expect((e as Error).message).not.toContain("()");
		expect(app.vault.writeLog).toEqual([]);
	});

	it("omits the empty detail from the message", () => {
		const e = new TemplatePathError({ code: "path-invalid", message: "Bad folder." });
		expect(e.message).toBe("Bad folder.");
	});
});

describe("TemplateStore.placeholders", () => {
	it("AC-21.1 lists the placeholders valid for a template", () => {
		const { store } = setup();
		const names = store.placeholders("kanji").map((p) => p.name);
		expect(names).toEqual(expect.arrayContaining(["title", "meaning_en", "reading_rows", "card_line", "strokes"]));
		expect(names).not.toContain("book_code");
		expect(store.placeholders("kanji").every((p) => p.kinds.includes("kanji"))).toBe(true);
	});
});
