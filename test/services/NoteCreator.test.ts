/**
 * NoteCreator against the behavioural fake vault (T4.5, SDD Complex Logic
 * "NoteCreator.create", ADR-6): plan → live preflight → folders, companions,
 * primary → frontmatter patches, with compensating rollback. Real kinds,
 * FolderRoles, TemplateStore and index store; faults come from `failNext`.
 */

import { describe, expect, it } from "vitest";
import YAML from "yaml";
import { setNormalizePathNfc, type App } from "../__mocks__/obsidian";
import { makeApp, type MakeAppOptions } from "../helpers/makeApp";
import { GENKI, chapterNote, contextOf, tracedIndex } from "../kinds/bookIndex";
import { chapterContext, settingsWith } from "../kinds/fixtures";
import { createPluginShim } from "../../src/adapters/PluginShim";
import { HANDSOFF_TAG, LINKER_INCLUDE_TAG, PROP } from "../../src/core/schema";
import type { Settings } from "../../src/core/settings";
import type { ContextNote, IndexReader, KindRequest, Value } from "../../src/core/types";
import type { Yaml } from "../../src/core/yaml";
import { bookKind } from "../../src/kinds/book";
import { chapterKind } from "../../src/kinds/chapter";
import { collectionKind } from "../../src/kinds/collection";
import { exerciseKind } from "../../src/kinds/exercise";
import { grammarKind } from "../../src/kinds/grammar";
import { kanjiCompanionRequest, kanjiKind, type MeaningSuggestion } from "../../src/kinds/kanji";
import { noteKind } from "../../src/kinds/note";
import { createRegistry, type KindRegistry } from "../../src/kinds/registry";
import { FLASHCARD_FIELD, vocabKind, VOCAB_TYPE_FIELD } from "../../src/kinds/vocab";
import { FolderRoles } from "../../src/services/FolderRoles";
import { NoteCreator, type CreateOptions, type CreateResult } from "../../src/services/NoteCreator";
import { TemplateRenderError, TemplateStore } from "../../src/services/TemplateStore";
import { defaultData } from "../../src/core/settings";

const NFD = (s: string): string => s.normalize("NFD");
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

const FOLDERS = { vocab: "Pillars/Vocab", kanji: "Pillars/Kanji", grammar: "Pillars/Grammar", books: "Books" };
const DEFAULTS: CreateOptions = { allowDuplicate: false, useDefaultTemplateOnce: false };
const TODAY = new Date(2026, 10, 11, 23, 30);

interface Setup {
	app: App;
	creator: NoteCreator;
	settings: Settings;
}

interface SetupOptions {
	files?: Record<string, string>;
	settings?: Parameters<typeof settingsWith>[0];
	plugins?: MakeAppOptions["plugins"];
	index?: IndexReader;
	kinds?: KindRegistry;
}

function setup(opts: SetupOptions = {}): Setup {
	const app = makeApp({ files: opts.files, plugins: opts.plugins });
	const settings = settingsWith({ ...opts.settings, folders: { ...defaultData().settings.folders, templates: "Templates", ...FOLDERS, ...opts.settings?.folders } });
	const folders = new FolderRoles(app as never, () => settings);
	const data = defaultData();
	const templates = new TemplateStore({
		app: app as never,
		folders,
		kinds: registry,
		settings: () => settings,
		manifest: () => data.templates,
		save: async () => {},
		pluginVersion: "1.0.0",
		yaml: yamlPort,
	});
	const creator = new NoteCreator({
		app: app as never,
		folders,
		templates,
		kinds: opts.kinds ?? registry,
		index: opts.index ?? tracedIndex(),
		shim: createPluginShim(app as never),
		settings: () => settings,
		now: () => TODAY,
	});
	return { app, creator, settings };
}

function kanji(char: string, context: ContextNote | null = null, meanings: MeaningSuggestion = {}): KindRequest {
	return kanjiCompanionRequest(char, context, meanings);
}

function vocab(values: Record<string, Value | undefined>, companions: KindRequest[] = [], context: ContextNote | null = null): KindRequest {
	return {
		kind: "vocab",
		values: { [VOCAB_TYPE_FIELD]: "verb", [FLASHCARD_FIELD]: true, ...values },
		context,
		companions,
	};
}

const TABERU = { title: "食べる", reading: "たべる", meaning_en: "to eat", description: "to eat" };

function okFiles(res: CreateResult): string[] {
	if (!res.ok) throw new Error(`expected ok, got ${res.stage}: ${res.error.message}`);
	return res.files.map((f) => f.path);
}

function frontmatter(app: App, path: string): Record<string, unknown> {
	const text = app.vault.contentOf(path);
	if (text === undefined) throw new Error(`no file ${path}`);
	const m = /^---\n([\s\S]*?)\n?---\n/.exec(text);
	return (m ? YAML.parse(m[1] ?? "") : {}) as Record<string, unknown>;
}

function body(app: App, path: string): string {
	return (app.vault.contentOf(path) ?? "").replace(/^---\n[\s\S]*?\n---\n/, "");
}

function snapshot(app: App): string[] {
	return app.vault
		.getAllLoadedFiles()
		.map((f) => f.path)
		.sort();
}

describe("NoteCreator happy path", () => {
	it("AC-2.9 places each note in its role folder and creates missing folders before the companion and primary files", async () => {
		const { app, creator } = setup();
		const res = await creator.create(vocab(TABERU, [kanji("食")]), DEFAULTS);
		expect(okFiles(res)).toEqual(["Pillars/Vocab/食べる.md", "Pillars/Kanji/食.md"]);
		expect(app.vault.writeLog).toEqual([
			{ op: "createFolder", path: "Pillars" },
			{ op: "createFolder", path: "Pillars/Kanji" },
			{ op: "createFolder", path: "Pillars/Vocab" },
			{ op: "create", path: "Pillars/Kanji/食.md" },
			{ op: "create", path: "Pillars/Vocab/食べる.md" },
		]);
	});

	it("reuses an existing folder in its on-disk (NFD) spelling and writes no NFC twin", async () => {
		setNormalizePathNfc(false);
		const disk = NFD("語彙 - ごい");
		const { app, creator } = setup({ files: { [`${disk}/x.md`]: "" }, settings: { folders: { ...FOLDERS, vocab: "語彙 - ごい" } } });
		const res = await creator.create(vocab(TABERU), DEFAULTS);
		expect(okFiles(res)).toEqual([`${disk}/食べる.md`]);
		expect(app.vault.writeLog).toEqual([{ op: "create", path: `${disk}/食べる.md` }]);
	});

	it("returns the primary first and every created companion in write order", async () => {
		const { creator } = setup();
		const res = await creator.create(vocab({ ...TABERU, title: "食物", reading: "しょくもつ" }, [kanji("食"), kanji("物")]), DEFAULTS);
		expect(okFiles(res)).toEqual(["Pillars/Vocab/食物.md", "Pillars/Kanji/食.md", "Pillars/Kanji/物.md"]);
	});
});

describe("NoteCreator preflight and duplicates", () => {
	it.each([
		["exact", "Pillars/Vocab/食べる.md", TABERU],
		["NFD twin", `Pillars/Vocab/${NFD("たべる")}.md`, { title: "たべる", meaning_en: "to eat" }],
		["case-only", "Pillars/Vocab/taberu.md", { title: "Taberu", meaning_en: "to eat" }],
	])("aborts in preflight on a path collision (%s) before the first write", async (_name, existing, values) => {
		const { app, creator } = setup({ files: { [existing]: "old" } });
		const res = await creator.create(vocab(values, [kanji("食")]), DEFAULTS);
		expect(res).toMatchObject({ ok: false, stage: "preflight", error: { code: "path-blocked" }, leftovers: [] });
		expect(app.vault.writeLog).toEqual([]);
		expect(app.vault.contentOf(existing)).toBe("old");
	});

	it("aborts in preflight when a companion path collides, even with Create anyway", async () => {
		const { app, creator } = setup({ files: { "Pillars/Kanji/食.md": "old" } });
		const res = await creator.create(vocab(TABERU, [kanji("食")]), { ...DEFAULTS, allowDuplicate: true });
		expect(res).toMatchObject({ ok: false, stage: "preflight", error: { code: "path-blocked" } });
		expect(app.vault.writeLog).toEqual([]);
	});

	it("aborts in preflight when a file blocks a folder of the plan", async () => {
		const { app, creator } = setup({ files: { "Pillars/Vocab": "" } });
		const res = await creator.create(vocab(TABERU), DEFAULTS);
		expect(res).toMatchObject({ ok: false, stage: "preflight", error: { code: "path-blocked" } });
		expect(app.vault.writeLog).toEqual([]);
	});

	it("AC-2.6 Create anyway saves the primary with suffix ` 2`, then ` 3` when ` 2` is taken", async () => {
		const first = setup({ files: { "Pillars/Vocab/食べる.md": "old" } });
		expect(okFiles(await first.creator.create(vocab(TABERU), { ...DEFAULTS, allowDuplicate: true }))).toEqual(["Pillars/Vocab/食べる 2.md"]);
		expect(frontmatter(first.app, "Pillars/Vocab/食べる 2.md")[PROP.reading]).toBe("たべる");

		const second = setup({ files: { "Pillars/Vocab/食べる.md": "", "Pillars/Vocab/食べる 2.md": "" } });
		expect(okFiles(await second.creator.create(vocab(TABERU), { ...DEFAULTS, allowDuplicate: true }))).toEqual(["Pillars/Vocab/食べる 3.md"]);
	});

	it("Create anyway keeps the plain name when the path is free", async () => {
		const { creator } = setup();
		expect(okFiles(await creator.create(vocab(TABERU), { ...DEFAULTS, allowDuplicate: true }))).toEqual(["Pillars/Vocab/食べる.md"]);
	});

	it("reports path-invalid for an invalid folder setting and writes nothing", async () => {
		const { app, creator } = setup({ settings: { folders: { ...FOLDERS, vocab: "a:b" } } });
		const res = await creator.create(vocab(TABERU), DEFAULTS);
		expect(res).toMatchObject({ ok: false, stage: "preflight", error: { code: "path-invalid" }, leftovers: [] });
		expect(app.vault.writeLog).toEqual([]);
	});

	it("reports path-invalid when nothing is left of the name after sanitising", async () => {
		const { app, creator } = setup();
		const res = await creator.create({ kind: "grammar", values: { title: "///" }, context: null, companions: [] }, DEFAULTS);
		expect(res).toMatchObject({ ok: false, stage: "preflight", error: { code: "path-invalid" } });
		expect(app.vault.writeLog).toEqual([]);
	});
});

describe("NoteCreator rollback (ADR-6)", () => {
	it("AC-2.8 a failed write rolls back the plan and leaves the vault unchanged", async () => {
		const { app, creator } = setup();
		const before = snapshot(app);
		app.vault.failNext("create", new Error("disk full"), { skip: 1 });
		const res = await creator.create(vocab(TABERU, [kanji("食")]), DEFAULTS);
		expect(res).toMatchObject({ ok: false, stage: "write", error: { code: "write-failed" }, leftovers: [] });
		expect(snapshot(app)).toEqual(before);
		expect(app.vault.trashed).toEqual(["Pillars/Kanji/食.md"]);
	});

	const EIGHT = "日本語能力試験";
	const POSITIONS: Array<["createFolder" | "create", number]> = [
		...[0, 1, 2].map((n): ["createFolder", number] => ["createFolder", n]),
		...[0, 1, 2, 3, 4, 5, 6, 7].map((n): ["create", number] => ["create", n]),
	];

	it.each(POSITIONS)("AC-2.8 a fault at %s #%i of an 8-file plan leaves no artefacts", async (op, skip) => {
		const { app, creator } = setup();
		const before = snapshot(app);
		app.vault.failNext(op, new Error("disk full"), { skip });
		const companions = [...EIGHT].map((k) => kanji(k));
		const res = await creator.create(vocab({ title: EIGHT, reading: "にほんごのうりょくしけん" }, companions), DEFAULTS);
		expect(res).toMatchObject({ ok: false, stage: "write", error: { code: "write-failed" }, leftovers: [] });
		expect(snapshot(app)).toEqual(before);
	});

	it("an 8-file plan without faults creates all eight notes", async () => {
		const { creator } = setup();
		const res = await creator.create(vocab({ title: EIGHT, reading: "にほんごのうりょくしけん" }, [...EIGHT].map((k) => kanji(k))), DEFAULTS);
		expect(okFiles(res)).toHaveLength(8);
	});

	it("reports leftovers and rollback-partial when trashing fails during rollback", async () => {
		const { app, creator } = setup();
		app.vault.failNext("create", new Error("disk full"), { skip: 1 });
		app.vault.failNext("trash", new Error("trash locked"));
		const res = await creator.create(vocab(TABERU, [kanji("食")]), DEFAULTS);
		expect(res).toMatchObject({ ok: false, stage: "write", error: { code: "rollback-partial" } });
		if (res.ok) return;
		expect(res.leftovers).toEqual(["Pillars/Kanji/食.md", "Pillars/Kanji", "Pillars"]);
		expect(app.vault.getAbstractFileByPath("Pillars/Vocab")).toBeNull();
	});

	it("never touches pre-existing files or folders during rollback", async () => {
		const seeded = { "Pillars/Vocab/old.md": "old", "Pillars/Kanji/日.md": "sun" };
		const { app, creator } = setup({ files: seeded });
		app.vault.failNext("create", new Error("disk full"), { skip: 1 });
		const res = await creator.create(vocab(TABERU, [kanji("食")]), DEFAULTS);
		expect(res).toMatchObject({ ok: false, stage: "write", leftovers: [] });
		for (const [path, content] of Object.entries(seeded)) expect(app.vault.contentOf(path)).toBe(content);
		const removed = app.vault.writeLog.filter((w) => w.op === "trash" || w.op === "delete").map((w) => w.path);
		expect(removed).toEqual(["Pillars/Kanji/食.md"]);
	});
});

describe("NoteCreator templates", () => {
	it("a template that cannot be read fails at stage template and writes nothing", async () => {
		const { app, creator } = setup({ files: { "Templates/vocab.md": "---\ntags: []\n---\n" } });
		app.vault.failNext("read", new Error("EACCES"));
		const res = await creator.create(vocab(TABERU, [kanji("食")]), DEFAULTS);
		expect(res).toMatchObject({ ok: false, stage: "template", error: { code: "template-yaml", detail: "EACCES" }, leftovers: [] });
		expect(app.vault.writeLog).toEqual([]);
	});

	it("a throwing kind callback fails at stage template and writes nothing", async () => {
		const throwing = createRegistry({
			vocab: (s) => ({ ...vocabKind(s), computed: () => { throw new Error("kind bug"); } }),
			kanji: kanjiKind,
		});
		const { app, creator } = setup({ kinds: throwing });
		const res = await creator.create(vocab(TABERU, [kanji("食")]), DEFAULTS);
		expect(res).toMatchObject({ ok: false, stage: "template", error: { code: "template-yaml", detail: "kind bug" }, leftovers: [] });
		expect(app.vault.writeLog).toEqual([]);
	});

	it("throws for a kind that is not registered (caller bug)", async () => {
		const { creator } = setup({ kinds: createRegistry({ vocab: vocabKind }) });
		await expect(creator.create(vocab(TABERU, [kanji("食")]), DEFAULTS)).rejects.toThrow("No kind registered for kanji");
	});

	it("a broken primary template writes nothing and names the template", async () => {
		const { app, creator } = setup({ files: { "Templates/vocab.md": "---\ntags: [\n---\nBody\n" } });
		const res = await creator.create(vocab(TABERU, [kanji("食")]), DEFAULTS);
		expect(res).toMatchObject({ ok: false, stage: "template", error: { code: "template-yaml" }, leftovers: [] });
		if (res.ok) return;
		expect(res.error).toBeInstanceOf(TemplateRenderError);
		expect(res.error).toMatchObject({ templateId: "vocab", path: "Templates/vocab.md", source: "vault" });
		expect(app.vault.writeLog).toEqual([]);
	});

	it("a companion template breaking a property rule writes nothing", async () => {
		const { app, creator } = setup({ files: { "Templates/kanji.md": "---\nstrokes: many\n---\n" } });
		const res = await creator.create(vocab(TABERU, [kanji("食")]), DEFAULTS);
		expect(res).toMatchObject({ ok: false, stage: "template", error: { code: "template-property", templateId: "kanji" } });
		expect(app.vault.writeLog).toEqual([]);
	});

	it("useDefaultTemplateOnce renders every note of the plan with the bundled default", async () => {
		const broken = "---\ntags: [\n---\n";
		const { creator } = setup({ files: { "Templates/vocab.md": broken, "Templates/kanji.md": broken } });
		const res = await creator.create(vocab(TABERU, [kanji("食")]), { ...DEFAULTS, useDefaultTemplateOnce: true });
		expect(okFiles(res)).toHaveLength(2);
	});

	it("AC-15.3 returns unknown-placeholder warnings and creates the note with the placeholder left as written", async () => {
		const { app, creator } = setup({ files: { "Templates/vocab.md": "---\ntags: []\n---\n{{mystery}}\n" } });
		const res = await creator.create(vocab(TABERU), DEFAULTS);
		expect(okFiles(res)).toEqual(["Pillars/Vocab/食べる.md"]);
		if (!res.ok) return;
		expect(res.warnings).toHaveLength(1);
		expect(res.warnings[0]).toContain("{{mystery}}");
		expect(res.warnings[0]).toContain("vocab");
		expect(body(app, "Pillars/Vocab/食べる.md")).toContain("{{mystery}}");
	});

	it("AC-15.5 adds kind tag, linker-include, card tag, context tags, created and aliases when the template removed them", async () => {
		const { app, creator } = setup({ files: { "Templates/vocab.md": "---\nmine: x\n---\nBody\n" } });
		const res = await creator.create(vocab(TABERU, [], chapterContext()), DEFAULTS);
		expect(okFiles(res)).toEqual(["Pillars/Vocab/食べる.md"]);
		const fm = frontmatter(app, "Pillars/Vocab/食べる.md");
		expect(fm[PROP.tags]).toEqual(
			expect.arrayContaining(["manabi/vocab/verb", LINKER_INCLUDE_TAG, "ankikaado", "manabi/book/gensv1", "manabi/chapter/gensv1c01"]),
		);
		expect(fm).toMatchObject({ mine: "x", created: "2026-11-11", reading: "たべる", aliases: ["たべる"] });
	});

	it("AC-15.5 adds the chapter codes and number when the chapter template removed them", async () => {
		const ix = tracedIndex();
		const ctx = contextOf(ix.bookByCode("GenSV1") ?? fail());
		const { app, creator } = setup({ files: { [GENKI.path]: bookText(), "Templates/chapter.md": "---\n---\nBody\n" }, index: ix });
		const res = await creator.create(chapterRequest(ctx), DEFAULTS);
		const [path] = okFiles(res);
		expect(frontmatter(app, path ?? "")).toMatchObject({
			[PROP.bookCode]: "GenSV1",
			[PROP.chapterCode]: "GenSV1C01",
			[PROP.chapterNo]: 1,
			[PROP.book]: "[[Genki Vol 1]]",
			created: "2026-11-11",
		});
	});

	it("fills `created` as the local ISO date, written unquoted", async () => {
		const { app, creator } = setup();
		await creator.create(vocab(TABERU), DEFAULTS);
		expect(app.vault.contentOf("Pillars/Vocab/食べる.md")).toMatch(/^created: 2026-11-11$/m);
	});
});

describe("NoteCreator kanji companions", () => {
	it("AC-4.4 creates ticked kanji companions without dialogs with the meanings from the request and lists them", async () => {
		const { app, creator } = setup();
		const res = await creator.create(vocab(TABERU, [kanji("食", null, { en: "eat, food" })]), DEFAULTS);
		expect(okFiles(res)).toEqual(["Pillars/Vocab/食べる.md", "Pillars/Kanji/食.md"]);
		const fm = frontmatter(app, "Pillars/Kanji/食.md");
		expect(fm).toMatchObject({ [PROP.meaningEn]: "eat, food", [PROP.description]: "eat, food" });
		expect(fm[PROP.tags]).toEqual(expect.arrayContaining(["manabi/kanji", LINKER_INCLUDE_TAG, "ankikaado"]));
		expect(body(app, "Pillars/Kanji/食.md")).toContain("食:=:eat, food");
	});

	it("creates companions with empty meanings when the request has none", async () => {
		const { app, creator } = setup();
		const res = await creator.create(vocab(TABERU, [kanji("食")]), DEFAULTS);
		expect(okFiles(res)).toContain("Pillars/Kanji/食.md");
		const fm = frontmatter(app, "Pillars/Kanji/食.md");
		expect(fm[PROP.meaningEn]).toBeUndefined();
		expect(fm[PROP.description]).toBeUndefined();
		expect(body(app, "Pillars/Kanji/食.md")).not.toContain("## Flashcard");
	});

	it("keeps a companion description that is already in the request", async () => {
		const { app, creator } = setup();
		const companion = kanji("食", null, { en: "eat" });
		companion.values[PROP.description] = "to eat; food";
		await creator.create(vocab(TABERU, [companion]), DEFAULTS);
		expect(frontmatter(app, "Pillars/Kanji/食.md")[PROP.description]).toBe("to eat; food");
	});

	it("adds the chapter context tags to the primary and its kanji companions", async () => {
		const { app, creator } = setup();
		const ctx = chapterContext();
		await creator.create(vocab(TABERU, [kanji("食", ctx)], ctx), DEFAULTS);
		for (const path of ["Pillars/Vocab/食べる.md", "Pillars/Kanji/食.md"]) {
			expect(frontmatter(app, path)[PROP.tags]).toEqual(expect.arrayContaining(["manabi/book/gensv1", "manabi/chapter/gensv1c01"]));
		}
	});
});

function fail(): never {
	throw new Error("missing fixture");
}

function bookText(tags: string[] = ["manabi/book", "manabi/book/GenSV1"]): string {
	return `---\ntags:\n${tags.map((t) => `  - ${t}`).join("\n")}\nbook_code: GenSV1\nbook_family: Genki\nbook_level: Vol 1\nnext_chapter: 1\n---\nBook body\n`;
}

function chapterRequest(ctx: ContextNote, no: Value = "1"): KindRequest {
	return { kind: "chapter", values: { title: "あいさつ", [PROP.bookCode]: ctx.bookCode, [PROP.chapterNo]: no }, context: ctx, companions: [] };
}

describe("NoteCreator chapters and the book patch", () => {
	const CHAPTER = "Books/Genki/Vol 1/GenSV1C01 - あいさつ.md";

	function chapterSetup(files: Record<string, string> = { [GENKI.path]: bookText() }): Setup & { ctx: ContextNote } {
		const ix = tracedIndex();
		const ctx = contextOf(ix.bookByCode("GenSV1") ?? fail());
		return { ...setup({ files, index: ix }), ctx };
	}

	it("AC-6.4 patches the book's next_chapter to highest existing + 1 as a number", async () => {
		const { app, creator, ctx } = chapterSetup();
		const res = await creator.create(chapterRequest(ctx), DEFAULTS);
		expect(okFiles(res)).toEqual([CHAPTER]);
		expect(frontmatter(app, GENKI.path)[PROP.nextChapter]).toBe(2);
		expect(body(app, GENKI.path)).toBe("Book body\n");
		expect(app.vault.writeLog.filter((w) => w.op === "process").map((w) => w.path)).toEqual([GENKI.path]);
	});

	it("AC-6.4 with chapters 0, 1, 2 and 4 present, creating 3 sets next_chapter to 5", async () => {
		const ix = tracedIndex([1, 2, 4].map((n) => chapterNote("GenSV1", n, `GenSV1C0${n}`, `Lesson ${n}`)));
		const ctx = contextOf(ix.bookByCode("GenSV1") ?? fail());
		const { app, creator } = setup({ files: { [GENKI.path]: bookText() }, index: ix });
		const res = await creator.create(chapterRequest(ctx, "3"), DEFAULTS);
		expect(okFiles(res)).toEqual(["Books/Genki/Vol 1/GenSV1C03 - あいさつ.md"]);
		expect(frontmatter(app, GENKI.path)[PROP.nextChapter]).toBe(5);
	});

	it("skips the next_chapter patch when the book turned handsoff after the form opened", async () => {
		const text = bookText(["manabi/book", HANDSOFF_TAG]);
		const { app, creator, ctx } = chapterSetup({ [GENKI.path]: text });
		const res = await creator.create(chapterRequest(ctx), DEFAULTS);
		expect(okFiles(res)).toEqual([CHAPTER]);
		if (res.ok) expect(res.warnings).toEqual([]);
		expect(app.vault.contentOf(GENKI.path)).toBe(text);
	});

	it("skips the next_chapter patch when the book has vanished", async () => {
		const { app, creator, ctx } = chapterSetup({});
		const res = await creator.create(chapterRequest(ctx), DEFAULTS);
		expect(okFiles(res)).toEqual([CHAPTER]);
		expect(app.vault.writeLog.some((w) => w.op === "process")).toBe(false);
	});

	it("a failing frontmatter patch keeps the created notes and returns a warning", async () => {
		const { app, creator, ctx } = chapterSetup();
		app.vault.failNext("process", new Error("locked"));
		const res = await creator.create(chapterRequest(ctx), DEFAULTS);
		expect(okFiles(res)).toEqual([CHAPTER]);
		if (!res.ok) return;
		expect(res.warnings).toHaveLength(1);
		expect(res.warnings[0]).toContain(GENKI.path);
		expect(app.vault.contentOf(CHAPTER)).toBeDefined();
		expect(frontmatter(app, GENKI.path)[PROP.nextChapter]).toBe(1);
	});

	it("copies banner properties from the book into a chapter and writes chapter_no as a number", async () => {
		const { app, creator, ctx } = chapterSetup();
		const withBanner = { ...ctx, props: { ...ctx.props, banner: "genki.png", icon: "📘" } };
		await creator.create(chapterRequest(withBanner), DEFAULTS);
		expect(frontmatter(app, CHAPTER)).toMatchObject({ banner: "genki.png", icon: "📘", [PROP.chapterNo]: 1 });
	});

	it("writes a book's next_chapter as a number when the form supplies text", async () => {
		const { app, creator } = setup();
		const values = { title: "Genki Vol 2", [PROP.bookType]: "study", [PROP.bookFamily]: "Genki", [PROP.bookLevel]: "Vol 2", [PROP.bookCode]: "GenSV2", [PROP.nextChapter]: "1" };
		const res = await creator.create({ kind: "book", values, context: null, companions: [] }, DEFAULTS);
		expect(okFiles(res)).toEqual(["Books/Genki/Vol 2/Genki Vol 2.md"]);
		expect(frontmatter(app, "Books/Genki/Vol 2/Genki Vol 2.md")[PROP.nextChapter]).toBe(1);
	});
});

describe("NoteCreator linker and flashcards", () => {
	it("AC-10.7 vocab, kanji and grammar notes carry the linker-include tag", async () => {
		const { app, creator } = setup();
		await creator.create(vocab(TABERU, [kanji("食")]), DEFAULTS);
		await creator.create({ kind: "grammar", values: { title: "〜ている" }, context: null, companions: [] }, DEFAULTS);
		for (const path of ["Pillars/Vocab/食べる.md", "Pillars/Kanji/食.md", "Pillars/Grammar/〜ている.md"]) {
			expect(frontmatter(app, path)[PROP.tags]).toContain(LINKER_INCLUDE_TAG);
		}
	});

	it.each([
		["both", "食べる:=:to eat"],
		["one", "食べる:::to eat"],
	] as const)("AC-9.1 writes exactly one card line (%s way) with Manabi's separators and tag while SR is not followed", async (direction, line) => {
		const { app, creator } = setup({ settings: { flashcards: { direction, followSr: false } }, plugins: { spacedRepetition: true } });
		await creator.create(vocab(TABERU), DEFAULTS);
		const lines = body(app, "Pillars/Vocab/食べる.md").split("\n");
		expect(lines.filter((l) => l.includes(":::") || l.includes(":=:") || l.includes("::"))).toEqual([line]);
		expect(frontmatter(app, "Pillars/Vocab/食べる.md")[PROP.tags]).toContain("ankikaado");
	});

	it("AC-9.1 uses Spaced Repetition's separators and tag when followSr is on", async () => {
		const { app, creator } = setup({ plugins: { spacedRepetition: true } });
		await creator.create(vocab(TABERU, [kanji("食", null, { en: "eat" })]), DEFAULTS);
		expect(body(app, "Pillars/Vocab/食べる.md")).toContain("\n食べる:::to eat\n");
		expect(body(app, "Pillars/Kanji/食.md")).toContain("\n食:::eat\n");
		for (const path of ["Pillars/Vocab/食べる.md", "Pillars/Kanji/食.md"]) {
			const tags = frontmatter(app, path)[PROP.tags];
			expect(tags).toContain("flashcards");
			expect(tags).not.toContain("ankikaado");
		}
	});

	it("AC-9.5 writes no card line and no card tag while the description is empty (no junk card)", async () => {
		const { app, creator } = setup();
		await creator.create(vocab({ title: "食べる", reading: "たべる", [FLASHCARD_FIELD]: true }), DEFAULTS);
		expect(body(app, "Pillars/Vocab/食べる.md")).not.toContain("## Flashcard");
		expect(body(app, "Pillars/Vocab/食べる.md")).not.toContain(":=:");
		expect(frontmatter(app, "Pillars/Vocab/食べる.md")[PROP.tags]).not.toContain("ankikaado");
	});

	it.each([
		["flashcards are disabled", { flashcards: { enabled: false } }, true],
		["the card is unticked", {}, false],
	] as const)("writes no card line or card tag when %s", async (_name, settings, ticked) => {
		const { app, creator } = setup({ settings });
		await creator.create(vocab({ ...TABERU, [FLASHCARD_FIELD]: ticked }), DEFAULTS);
		expect(body(app, "Pillars/Vocab/食べる.md")).not.toContain("## Flashcard");
		expect(body(app, "Pillars/Vocab/食べる.md")).not.toContain(":=:");
		expect(frontmatter(app, "Pillars/Vocab/食べる.md")[PROP.tags]).not.toContain("ankikaado");
	});
});

describe("NoteCreator romaji", () => {
	it("AC-7.8 generates no romaji while romaji is disabled and never fills it in after it is enabled again", async () => {
		const { app, creator, settings } = setup({ settings: { romaji: { enabled: false } } });
		await creator.create(vocab(TABERU), DEFAULTS);
		const first = app.vault.contentOf("Pillars/Vocab/食べる.md");
		expect(frontmatter(app, "Pillars/Vocab/食べる.md")[PROP.romaji]).toBeUndefined();

		settings.romaji.enabled = true;
		await creator.create(vocab({ title: "飲む", reading: "のむ", description: "to drink" }), DEFAULTS);
		expect(app.vault.contentOf("Pillars/Vocab/食べる.md")).toBe(first);
		expect(frontmatter(app, "Pillars/Vocab/飲む.md")[PROP.romaji]).toBeUndefined();
	});
});

describe("NoteCreator review tags (spec 002)", () => {
	const ctx = chapterContext();
	const NOUN = { ...TABERU, [VOCAB_TYPE_FIELD]: "noun" };
	const tagsOf = (app: App, path: string): unknown => frontmatter(app, path)[PROP.tags];

	it("RV-1.1 RV-1.6 vocab from a chapter context gets the kind and chapter review tags", async () => {
		const { app, creator } = setup();
		await creator.create(vocab(NOUN, [], ctx), DEFAULTS);
		const tags = tagsOf(app, "Pillars/Vocab/食べる.md");
		expect(tags).toEqual(expect.arrayContaining(["fukushuu/vocab/noun", "fukushuu/chapter/gensv1c01"]));
		expect(tags).not.toContain("fukushuu/book/gensv1");
	});

	it("RV-1.1 grammar, kanji companions and personal notes with a sub-tag get review tags", async () => {
		const { app, creator } = setup();
		await creator.create(vocab(TABERU, [kanji("食", ctx)], ctx), DEFAULTS);
		await creator.create({ kind: "grammar", values: { title: "〜ている" }, context: null, companions: [] }, DEFAULTS);
		const note = await creator.create({ kind: "note", values: { title: "敬語", subtag: "keigo" }, context: null, companions: [] }, DEFAULTS);
		expect(tagsOf(app, "Pillars/Kanji/食.md")).toEqual(expect.arrayContaining(["fukushuu/kanji", "fukushuu/chapter/gensv1c01"]));
		expect(tagsOf(app, "Pillars/Grammar/〜ている.md")).toContain("fukushuu/grammar");
		const [notePath] = okFiles(note);
		expect(tagsOf(app, notePath ?? "")).toContain("fukushuu/note/keigo");
	});

	it.each([
		["reviews are disabled", { reviews: { ...defaultData().settings.reviews, enabled: false } }],
		["the kind is switched off", { reviews: { ...defaultData().settings.reviews, kinds: { ...defaultData().settings.reviews.kinds, vocab: false } } }],
	])("RV-1.2 writes no review tags when %s", async (_name, settings) => {
		const { app, creator } = setup({ settings });
		await creator.create(vocab(NOUN, [kanji("食", ctx)], ctx), DEFAULTS);
		const vocabTags = tagsOf(app, "Pillars/Vocab/食べる.md") as string[];
		expect(vocabTags.filter((t) => t.startsWith("fukushuu"))).toEqual([]);
		const kanjiTags = tagsOf(app, "Pillars/Kanji/食.md") as string[];
		expect(kanjiTags.some((t) => t.startsWith("fukushuu"))).toBe(settings.reviews.enabled);
	});

	it("RV-1.3 chapter, book, collection and exercise notes get no review tags", async () => {
		const ix = tracedIndex();
		const book = contextOf(ix.bookByCode("GenSV1") ?? fail());
		const { app, creator } = setup({ files: { [GENKI.path]: bookText() }, index: ix });
		const bookValues = { title: "Genki Vol 2", [PROP.bookType]: "study", [PROP.bookFamily]: "Genki", [PROP.bookLevel]: "Vol 2", [PROP.bookCode]: "GenSV2", [PROP.nextChapter]: "1" };
		const exerciseValues = { title: "Drill", [PROP.bookCode]: "GenSV1", [PROP.chapterCode]: "GenSV1C01" };
		const results = [
			await creator.create(chapterRequest(book), DEFAULTS),
			await creator.create({ kind: "book", values: bookValues, context: null, companions: [] }, DEFAULTS),
			await creator.create({ kind: "collection", values: { title: "Food" }, context: null, companions: [] }, DEFAULTS),
			await creator.create({ kind: "exercise", values: exerciseValues, context: ctx, companions: [] }, DEFAULTS),
		];
		for (const res of results) {
			const [path] = okFiles(res);
			const tags = (tagsOf(app, path ?? "") ?? []) as string[];
			expect(tags.filter((t) => t.startsWith("fukushuu"))).toEqual([]);
		}
	});

	it("RV-1.5 writes review tags under Manabi's root without Spaced Repetition", async () => {
		const { app, creator } = setup({ settings: { flashcards: { followSr: true } } });
		await creator.create(vocab(NOUN), DEFAULTS);
		expect(tagsOf(app, "Pillars/Vocab/食べる.md")).toContain("fukushuu/vocab/noun");
	});

	it("RV-1.5 uses Spaced Repetition's review root while SR is followed", async () => {
		const { app, creator } = setup({ plugins: { spacedRepetition: { tagsToReview: ["#lernen/jp"] } } });
		await creator.create(vocab(NOUN, [], ctx), DEFAULTS);
		const tags = tagsOf(app, "Pillars/Vocab/食べる.md") as string[];
		expect(tags).toEqual(expect.arrayContaining(["lernen/jp/vocab/noun", "lernen/jp/chapter/gensv1c01"]));
		expect(tags.some((t) => t.startsWith("fukushuu"))).toBe(false);
	});

	it("writes no review tags when no valid review root exists", async () => {
		const { app, creator } = setup({ settings: { tagRoot: "fukushuu", reviews: { ...defaultData().settings.reviews, tag: "fukushuu/x" } } });
		await creator.create({ kind: "grammar", values: { title: "〜ている" }, context: null, companions: [] }, DEFAULTS);
		expect(tagsOf(app, "Pillars/Grammar/〜ている.md")).toEqual(["fukushuu/grammar", LINKER_INCLUDE_TAG]);
	});

	it("does not duplicate a review tag the template already has", async () => {
		const { app, creator } = setup({ files: { "Templates/grammar.md": "---\ntags:\n  - fukushuu/grammar\n---\nBody\n" } });
		await creator.create({ kind: "grammar", values: { title: "〜ている" }, context: null, companions: [] }, DEFAULTS);
		const tags = tagsOf(app, "Pillars/Grammar/〜ている.md") as string[];
		expect(tags.filter((t) => t === "fukushuu/grammar")).toHaveLength(1);
	});

	it("RV-2.5 changing review settings leaves existing notes untouched", async () => {
		const existing = { "Pillars/Vocab/飲む.md": "---\ntags:\n  - manabi/vocab/verb\n---\nold\n" };
		const { app, creator, settings } = setup({ files: existing });
		settings.reviews.tag = "wiederholen";
		settings.reviews.kinds = { ...settings.reviews.kinds, kanji: false };
		await creator.create(vocab(NOUN), DEFAULTS);
		expect(app.vault.writeLog.map((w) => w.path)).toEqual(["Pillars/Vocab/食べる.md"]);
		expect(app.vault.contentOf("Pillars/Vocab/飲む.md")).toBe(existing["Pillars/Vocab/飲む.md"]);
		expect(tagsOf(app, "Pillars/Vocab/食べる.md")).toContain("wiederholen/vocab/noun");
	});
});
