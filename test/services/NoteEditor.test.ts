/**
 * NoteEditor against the behavioural fake vault (T4.6, SDD ADR-7): open from
 * the metadata cache, save inside one `processFrontMatter` callback with a
 * managed-field baseline diff, `handsoff` checked at open and inside the
 * callback, rename on a title change, card line via `vault.process`, and
 * sentence lines at the cursor. Real kinds, registry and PluginShim.
 */

import { describe, expect, it } from "vitest";
import YAML from "yaml";
import { Editor, TFile, type App } from "../__mocks__/obsidian";
import { makeApp, type MakeAppOptions } from "../helpers/makeApp";
import { settingsWith } from "../kinds/fixtures";
import { createPluginShim } from "../../src/adapters/PluginShim";
import type { Settings } from "../../src/core/settings";
import type { Value } from "../../src/core/types";
import { bookKind } from "../../src/kinds/book";
import { chapterKind } from "../../src/kinds/chapter";
import { kanjiKind } from "../../src/kinds/kanji";
import { noteKind } from "../../src/kinds/note";
import { createRegistry } from "../../src/kinds/registry";
import { sentenceOutput, JAPANESE_FIELD, READING_FIELD, INCLUDE_READING_FIELD } from "../../src/kinds/sentence-form";
import { vocabKind } from "../../src/kinds/vocab";
import { NoteEditor, type OpenedNote, type OpenResult, type SaveResult } from "../../src/services/NoteEditor";

const registry = createRegistry({ vocab: vocabKind, kanji: kanjiKind });
const PATH = "Vocab/食べる.md";
const REVIEW = "<!--SR:!2026-11-20,3,250-->";

const BODY = `
Body text stays.

食べる:=:to eat ${REVIEW}

## Notes
`;

function vocabNote(fm: string, body = BODY): string {
	return `---\n${fm}---\n${body}`;
}

const TABERU_FM = `tags:
  - manabi/vocab/verb
  - linker-include
  - ankikaado
  - mine
aliases:
  - たべる
  - 食べます
  - hand-written
reading: たべる
romaji: taberu
meaning_en: to eat
verb_class: ichidan
forms_masu: 食べます
description: to eat
custom: keep me
`;

interface Setup {
	app: App;
	editor: NoteEditor;
	file: TFile;
}

interface SetupOptions {
	files?: Record<string, string>;
	settings?: Parameters<typeof settingsWith>[0];
	plugins?: MakeAppOptions["plugins"];
}

function setup(opts: SetupOptions = {}): Setup {
	const app = makeApp({ files: opts.files ?? { [PATH]: vocabNote(TABERU_FM) }, plugins: opts.plugins });
	const settings: Settings = settingsWith(opts.settings);
	const editor = new NoteEditor({ app: app as never, kinds: registry, shim: createPluginShim(app as never), settings: () => settings });
	const file = app.vault.getFileByPath(PATH) as TFile;
	return { app, editor, file };
}

function opened(res: OpenResult): OpenedNote {
	if ("readOnly" in res) throw new Error("expected an editable note");
	return res;
}

function fmOf(app: App, path = PATH): Record<string, unknown> {
	const text = app.vault.contentOf(path) ?? "";
	const m = /^---\n([\s\S]*?)\n?---\n/.exec(text);
	return (m ? YAML.parse(m[1] ?? "") : {}) as Record<string, unknown>;
}

function bodyOf(app: App, path = PATH): string {
	return (app.vault.contentOf(path) ?? "").replace(/^---\n[\s\S]*?\n---\n/, "");
}

/** Rewrites the note's frontmatter behind the editor's back (another device, the user). */
async function touch(app: App, fn: (fm: Record<string, unknown>) => void, path = PATH): Promise<void> {
	const file = app.vault.getFileByPath(path) as TFile;
	await app.fileManager.processFrontMatter(file, fn);
}

async function openAndSave(
	s: Setup,
	change: Record<string, Value | undefined>,
	opts: { overwrite?: boolean } = {},
): Promise<SaveResult> {
	const note = opened(await s.editor.open(s.file as never));
	return s.editor.save(note, { ...note.values, ...change }, { overwrite: opts.overwrite ?? false });
}

describe("NoteEditor.open", () => {
	it("open returns current vocab values from the cache, keyed by field id (AC-11.1)", async () => {
		const { editor, file } = setup();
		const note = opened(await editor.open(file as never));
		expect(note.kind).toBe("vocab");
		expect(note.path).toBe(PATH);
		expect(note.values).toMatchObject({
			title: "食べる",
			type: "verb",
			reading: "たべる",
			romaji: "taberu",
			meaning_en: "to eat",
			verb_class: "ichidan",
			forms_masu: "食べます",
			description: "to eat",
		});
		expect(note.values["meaning_native"]).toBeUndefined();
	});

	it("open keeps an existing romaji value while romaji is disabled (AC-7.7)", async () => {
		const { editor, file } = setup({ settings: { romaji: { enabled: false } } });
		const note = opened(await editor.open(file as never));
		expect(note.values["romaji"]).toBe("taberu");
		expect(note.baseline["romaji"]).toBe("taberu");
	});

	it("open reports a handsoff note as read-only and still returns its values (AC-10.9)", async () => {
		const fmTagged = setup({ files: { [PATH]: vocabNote(TABERU_FM.replace("  - mine", "  - handsoff")) } });
		const res = await fmTagged.editor.open(fmTagged.file as never);
		expect(res).toMatchObject({ readOnly: "handsoff", values: { title: "食べる", reading: "たべる" } });

		const inline = setup({ files: { [PATH]: vocabNote(TABERU_FM, `${BODY}\n#handsoff\n`) } });
		expect(await inline.editor.open(inline.file as never)).toMatchObject({ readOnly: "handsoff" });
	});

	it("open records the baseline of managed properties and the card front", async () => {
		const { editor, file } = setup();
		const note = opened(await editor.open(file as never));
		expect(note.cardFront).toBe("食べる");
		// The flashcard tag is not part of the baseline: it follows the card line in the body.
		expect(note.baseline).toMatchObject({ reading: "たべる", meaning_en: "to eat", forms_masu: "食べます", tags: ["manabi/vocab/verb", "linker-include"] });
		expect(note.baseline).not.toHaveProperty("custom");
	});

	it("open joins multi-valued forms with commas", async () => {
		const fm = TABERU_FM.replace("forms_masu: 食べます\n", "forms_masu: 食べます\nforms_te:\n  - 食べて\n  - 食べてる\nkanji_form: 喰べる\n");
		const { editor, file } = setup({ files: { [PATH]: vocabNote(fm) } });
		const note = opened(await editor.open(file as never));
		expect(note.values["forms_te"]).toBe("食べて, 食べてる");
		expect(note.values["kanji_form"]).toBe("喰べる");
		expect(note.values["forms_masu"]).toBe("食べます");
	});

	it("open reads the vocab type from the kind tag, also without linker-include", async () => {
		const fm = TABERU_FM.replace("manabi/vocab/verb", "manabi/vocab/adjective").replace("  - linker-include\n", "");
		const { editor, file } = setup({ files: { [PATH]: vocabNote(fm) } });
		expect(opened(await editor.open(file as never)).values["type"]).toBe("adjective");
	});

	it("open leaves a property-less segmented field empty when no option has tags of its own", async () => {
		const withMode = createRegistry({
			note: (st) => {
				const kind = noteKind(st);
				return { ...kind, fields: [...kind.fields, { id: "mode", label: "Mode", type: "segmented", options: [{ value: "a", label: "A" }, { value: "b", label: "B" }], modes: ["edit"], group: "main" }] };
			},
		});
		const app = makeApp({ files: { "n.md": "---\ntags: [manabi/note]\n---\n" } });
		const editor = new NoteEditor({ app: app as never, kinds: withMode, shim: createPluginShim(app as never), settings: () => settingsWith() });
		const note = opened(await editor.open(app.vault.getFileByPath("n.md") as never));
		expect(note.kind).toBe("note");
		expect(note.values["mode"]).toBeUndefined();
	});

	it("open throws for a note without a cache, a non-Manabi note or an unregistered kind", async () => {
		const s = setup({ files: { [PATH]: vocabNote(TABERU_FM), "plain.md": "---\ntags: [other]\n---\n", "k.md": "---\ntags: [manabi/grammar]\n---\n" } });
		s.app.metadataCache._withhold(PATH);
		await expect(s.editor.open(s.file as never)).rejects.toThrow();
		await expect(s.editor.open(s.app.vault.getFileByPath("plain.md") as TFile as never)).rejects.toThrow();
		await expect(s.editor.open(s.app.vault.getFileByPath("k.md") as TFile as never)).rejects.toThrow();
	});
});

describe("NoteEditor.save — frontmatter", () => {
	it("save changes only managed properties and leaves the body untouched (AC-11.4)", async () => {
		const s = setup();
		const res = await openAndSave(s, { meaning_en: "to eat (food)", forms_te: "食べて" });
		expect(res).toEqual({ ok: true });
		expect(bodyOf(s.app)).toBe(BODY);
		expect(fmOf(s.app)).toMatchObject({ meaning_en: "to eat (food)", forms_te: "食べて", custom: "keep me", reading: "たべる" });
		expect(s.app.vault.writeLog).toEqual([{ op: "process", path: PATH }]);
	});

	it("a save that leaves the card as it was never touches the flashcard line (AC-11.4)", async () => {
		const s = setup();
		await openAndSave(s, { romaji: "tabéru" });
		expect(bodyOf(s.app)).toBe(BODY);
		expect(fmOf(s.app)["romaji"]).toBe("tabéru");
		expect(s.app.vault.writeLog.map((w) => w.op)).toEqual(["process"]);
	});

	it("save removes an emptied omitWhenEmpty property", async () => {
		const s = setup();
		await openAndSave(s, { forms_masu: "", verb_class: undefined });
		const fm = fmOf(s.app);
		expect(fm).not.toHaveProperty("forms_masu");
		expect(fm).not.toHaveProperty("verb_class");
	});

	it("save leaves properties of create-only fields alone", async () => {
		const withOrigin = createRegistry({
			note: (st) => {
				const kind = noteKind(st);
				const origin = { id: "origin", label: "Origin", type: "text" as const, modes: ["create" as const], group: "main" as const, out: { property: "origin", placeholder: "origin" } };
				return { ...kind, fields: [...kind.fields, origin] };
			},
		});
		const app = makeApp({ files: { "n.md": "---\ntags: [manabi/note]\norigin: book\n---\n" } });
		const editor = new NoteEditor({ app: app as never, kinds: withOrigin, shim: createPluginShim(app as never), settings: () => settingsWith() });
		const note = opened(await editor.open(app.vault.getFileByPath("n.md") as never));
		expect(note.baseline).not.toHaveProperty("origin");
		await editor.save(note, { ...note.values, origin: undefined, description: "d" }, { overwrite: false });
		expect(fmOf(app, "n.md")).toMatchObject({ origin: "book", description: "d" });
	});

	it('save writes "" for an emptied description', async () => {
		const s = setup();
		await openAndSave(s, { description: "  " });
		expect(fmOf(s.app)["description"]).toBe("");
	});

	it("save swaps the vocab type tag and keeps other tags", async () => {
		const s = setup();
		await openAndSave(s, { type: "noun" });
		expect(fmOf(s.app)["tags"]).toEqual(["linker-include", "ankikaado", "mine", "manabi/vocab/noun"]);
	});

	it("save adds new contributed aliases and removes stale ones, keeping hand-written aliases (AC-10.8)", async () => {
		const s = setup();
		await openAndSave(s, { forms_masu: "", forms_te: "食べて, 食べてる", kanji_form: "喰べる" });
		expect(fmOf(s.app)["aliases"]).toEqual(["たべる", "hand-written", "喰べる", "食べて", "食べてる"]);
	});

	it("save keeps romaji unchanged while romaji is disabled (AC-7.7)", async () => {
		const s = setup({ settings: { romaji: { enabled: false } } });
		await openAndSave(s, { meaning_en: "to eat up" });
		expect(fmOf(s.app)["romaji"]).toBe("taberu");
	});
});

describe("NoteEditor.save — conflict", () => {
	it("save reports managed fields changed since open as a conflict and writes nothing (AC-11.6)", async () => {
		const s = setup();
		const note = opened(await s.editor.open(s.file as never));
		await touch(s.app, (fm) => {
			fm["meaning_en"] = "to devour";
			fm["forms_te"] = "食べて";
			fm["tags"] = ["manabi/vocab/noun", "linker-include"];
		});
		const before = s.app.vault.contentOf(PATH);
		const res = await s.editor.save(note, { ...note.values, description: "eat" }, { overwrite: false });
		expect(res).toEqual({ ok: false, conflict: ["meaning_en", "forms_te", "tags"] });
		expect(s.app.vault.contentOf(PATH)).toBe(before);
	});

	it("save with overwrite writes the form values over the changed fields (AC-11.6)", async () => {
		const s = setup();
		const note = opened(await s.editor.open(s.file as never));
		await touch(s.app, (fm) => {
			fm["meaning_en"] = "to devour";
		});
		const res = await s.editor.save(note, { ...note.values, description: "eat" }, { overwrite: true });
		expect(res).toEqual({ ok: true });
		expect(fmOf(s.app)).toMatchObject({ meaning_en: "to eat", description: "eat" });
	});

	it("save with overwrite after a type change elsewhere keeps only the form's type tag (AC-11.6)", async () => {
		const s = setup();
		const note = opened(await s.editor.open(s.file as never));
		await touch(s.app, (fm) => {
			fm["tags"] = ["manabi/vocab/noun", "linker-include", "mine"];
		});
		const res = await s.editor.save(note, { ...note.values }, { overwrite: true });
		expect(res).toEqual({ ok: true });
		expect(fmOf(s.app)["tags"]).toEqual(["linker-include", "mine", "manabi/vocab/verb", "ankikaado"]);
	});

	it("reload: opening again returns the changed values as the new baseline (AC-11.6)", async () => {
		const s = setup();
		await s.editor.open(s.file as never);
		await touch(s.app, (fm) => {
			fm["meaning_en"] = "to devour";
		});
		const again = opened(await s.editor.open(s.file as never));
		expect(again.values["meaning_en"]).toBe("to devour");
		expect(await s.editor.save(again, { ...again.values, description: "eat" }, { overwrite: false })).toEqual({ ok: true });
	});

	it("an unchanged save writes nothing (AC-11.4)", async () => {
		const s = setup();
		const res = await openAndSave(s, {});
		expect(res).toEqual({ ok: true });
		expect(s.app.vault.writeLog).toEqual([]);
	});

	it("an unchanged save still reports a conflict and writes nothing (AC-11.6)", async () => {
		const s = setup();
		const note = opened(await s.editor.open(s.file as never));
		await touch(s.app, (fm) => {
			fm["meaning_en"] = "to devour";
		});
		const writes = s.app.vault.writeLog.length;
		const res = await s.editor.save(note, { ...note.values }, { overwrite: false });
		expect(res).toEqual({ ok: false, conflict: ["meaning_en"] });
		expect(s.app.vault.writeLog.slice(writes)).toEqual([]);
	});

	it("an unmanaged property or body change since open is not a conflict", async () => {
		const s = setup();
		const note = opened(await s.editor.open(s.file as never));
		await touch(s.app, (fm) => {
			fm["custom"] = "changed";
			fm["aliases"] = ["たべる", "食べます", "hand-written", "another"];
		});
		await s.app.vault.process(s.file, (t) => `${t}\nappended\n`);
		const res = await s.editor.save(note, { ...note.values, description: "eat" }, { overwrite: false });
		expect(res).toEqual({ ok: true });
		expect(fmOf(s.app)).toMatchObject({ custom: "changed", description: "eat" });
		expect(fmOf(s.app)["aliases"]).toContain("another");
		expect(bodyOf(s.app)).toContain("appended");
	});
});

describe("NoteEditor.save — review tags", () => {
	const REVIEWED_FM = TABERU_FM.replace("  - mine\n", "  - mine\n  - manabi/chapter/gen1c03\n  - fukushuu/vocab/verb\n  - fukushuu/chapter/gen1c03\n");

	function reviewed(fm = REVIEWED_FM, opts: Omit<SetupOptions, "files"> = {}): Setup {
		return setup({ ...opts, files: { [PATH]: vocabNote(fm) } });
	}

	function tagsOf(app: App): string[] {
		return fmOf(app)["tags"] as string[];
	}

	it("RV-5.1 a vocab type change from verb to noun moves the review tag to fukushuu/vocab/noun", async () => {
		const s = reviewed();
		expect(await openAndSave(s, { type: "noun" })).toEqual({ ok: true });
		const tags = tagsOf(s.app);
		expect(tags).toContain("manabi/vocab/noun");
		expect(tags).toContain("fukushuu/vocab/noun");
		expect(tags).not.toContain("fukushuu/vocab/verb");
		expect(tags).toContain("fukushuu/chapter/gen1c03");
	});

	it("RV-5.1 chapter review tags follow the note's chapter tags on save", async () => {
		const fm = REVIEWED_FM.replace("  - manabi/chapter/gen1c03\n", "  - manabi/chapter/gen1c04\n");
		const s = reviewed(fm);
		await openAndSave(s, { description: "eat" });
		const tags = tagsOf(s.app);
		expect(tags).toContain("fukushuu/chapter/gen1c04");
		expect(tags).not.toContain("fukushuu/chapter/gen1c03");
		expect(tags).toContain("fukushuu/vocab/verb");
	});

	it("RV-5.1 a hand-made sub-tag under the review root is replaced on save (ADR-5)", async () => {
		const s = reviewed(REVIEWED_FM.replace("  - fukushuu/chapter/gen1c03\n", "  - fukushuu/hard\n"));
		await openAndSave(s, { description: "eat" });
		const tags = tagsOf(s.app);
		expect(tags).not.toContain("fukushuu/hard");
		expect(tags.filter((t) => t.startsWith("fukushuu/"))).toEqual(["fukushuu/vocab/verb", "fukushuu/chapter/gen1c03"]);
	});

	it("RV-5.1 review tags that already match leave an unchanged save unwritten", async () => {
		const s = reviewed();
		expect(await openAndSave(s, {})).toEqual({ ok: true });
		expect(s.app.vault.writeLog).toEqual([]);
	});

	it("RV-5.1 review tags are re-aligned while reviews are disabled", async () => {
		const s = reviewed(REVIEWED_FM, { settings: { reviews: { enabled: false } } });
		await openAndSave(s, { type: "noun" });
		expect(tagsOf(s.app)).toContain("fukushuu/vocab/noun");
		expect(tagsOf(s.app)).not.toContain("fukushuu/vocab/verb");
	});

	it("RV-5.2 a note without review tags gets none on save", async () => {
		const s = setup({ files: { [PATH]: vocabNote(TABERU_FM.replace("  - mine\n", "  - mine\n  - manabi/chapter/gen1c03\n")) } });
		await openAndSave(s, { type: "noun" });
		expect(tagsOf(s.app).filter((t) => t.startsWith("fukushuu"))).toEqual([]);
	});

	it("RV-5.1 review tags toggled between open and save are not an edit conflict", async () => {
		const s = setup({ files: { [PATH]: vocabNote(TABERU_FM) } });
		const note = opened(await s.editor.open(s.file as never));
		await touch(s.app, (fm) => {
			fm["tags"] = [...(fm["tags"] as string[]), "fukushuu/vocab/verb"];
		});
		const res = await s.editor.save(note, { ...note.values, type: "noun" }, { overwrite: false });
		expect(res).toEqual({ ok: true });
		expect(tagsOf(s.app)).toContain("fukushuu/vocab/noun");
		expect(tagsOf(s.app)).not.toContain("fukushuu/vocab/verb");
	});

	it("RV-5.1 review tags removed between open and save are not an edit conflict and stay removed", async () => {
		const s = reviewed();
		const note = opened(await s.editor.open(s.file as never));
		await touch(s.app, (fm) => {
			fm["tags"] = (fm["tags"] as string[]).filter((t) => !t.startsWith("fukushuu"));
		});
		const res = await s.editor.save(note, { ...note.values, type: "noun" }, { overwrite: false });
		expect(res).toEqual({ ok: true });
		expect(tagsOf(s.app).filter((t) => t.startsWith("fukushuu"))).toEqual([]);
	});

	it("RV-5.1 a handsoff note with review tags is still refused and left unchanged", async () => {
		const s = reviewed();
		const note = opened(await s.editor.open(s.file as never));
		await touch(s.app, (fm) => {
			fm["tags"] = [...(fm["tags"] as string[]), "handsoff"];
		});
		const before = s.app.vault.contentOf(PATH);
		const res = await s.editor.save(note, { ...note.values, type: "noun" }, { overwrite: true });
		expect(res).toMatchObject({ ok: false, error: { code: "handsoff" } });
		expect(s.app.vault.contentOf(PATH)).toBe(before);
	});

	it("RV-5.1 review tags under a Spaced Repetition review root follow edits too", async () => {
		const fm = REVIEWED_FM.replace(/fukushuu\//g, "review/");
		const s = reviewed(fm, { plugins: { spacedRepetition: { tagsToReview: ["#review"] } } });
		await openAndSave(s, { type: "noun" });
		expect(tagsOf(s.app)).toContain("review/vocab/noun");
		expect(tagsOf(s.app)).not.toContain("review/vocab/verb");
	});

	it("RV-5.1 book and chapter notes keep hand-added review tags on save", async () => {
		const bookPath = "Books/Genki 1.md";
		const chapterPath = "Books/Gen1C03 - Shopping.md";
		const files = {
			[bookPath]: `---\ntags:\n  - manabi/book\n  - manabi/book/gen1\n  - fukushuu/x\nbook_code: Gen1\ndescription: a book\n---\nBook body.\n`,
			[chapterPath]: `---\ntags:\n  - manabi/chapter\n  - manabi/book/gen1\n  - manabi/chapter/gen1c03\n  - fukushuu/x\nbook_code: Gen1\nchapter_no: 3\nchapter_code: Gen1C03\ndescription: a chapter\n---\nChapter body.\n`,
		};
		const app = makeApp({ files });
		const settings = settingsWith();
		const kinds = createRegistry({ book: bookKind, chapter: chapterKind });
		const editor = new NoteEditor({ app: app as never, kinds, shim: createPluginShim(app as never), settings: () => settings });
		const saves: Array<[string, Record<string, Value>]> = [
			[bookPath, { description: "edited" }],
			[chapterPath, { description: "edited" }],
		];
		for (const [path, change] of saves) {
			const note = opened(await editor.open(app.vault.getFileByPath(path) as never));
			expect(await editor.save(note, { ...note.values, ...change }, { overwrite: false })).toEqual({ ok: true });
			expect(fmOf(app, path)["description"]).toBe("edited");
			expect(fmOf(app, path)["tags"]).toContain("fukushuu/x");
		}
	});

	it("RV-5.1 without a review root review-like tags are left alone", async () => {
		const fm = TABERU_FM.replace(/manabi\//g, "fukushuu/").replace("  - mine\n", "  - mine\n  - fukushuu/chapter/gen1c03\n  - fukushuu/hard\n");
		const s = setup({ files: { [PATH]: vocabNote(fm) }, settings: { tagRoot: "fukushuu" } });
		expect(await openAndSave(s, {})).toEqual({ ok: true });
		expect(s.app.vault.writeLog).toEqual([]);
		expect(await openAndSave(s, { description: "eat" })).toEqual({ ok: true });
		const tags = tagsOf(s.app);
		expect(tags).toContain("fukushuu/hard");
		expect(tags).toContain("fukushuu/chapter/gen1c03");
		expect(tags).toContain("fukushuu/vocab/verb");
	});
});

describe("NoteEditor.save — handsoff", () => {
	it("save refuses a note given an inline #handsoff after open, before any write (AC-10.9)", async () => {
		const s = setup();
		const note = opened(await s.editor.open(s.file as never));
		await s.app.vault.process(s.file, (t) => `${t}\n#handsoff\n`);
		const writes = s.app.vault.writeLog.length;
		const res = await s.editor.save(note, { ...note.values, title: "喰べる", description: "eat" }, { overwrite: true });
		expect(res).toMatchObject({ ok: false, error: { code: "handsoff" } });
		expect(s.app.vault.writeLog.slice(writes)).toEqual([]);
		expect(s.app.vault.getFileByPath(PATH)).not.toBeNull();
	});

	it("save refuses a note tagged handsoff after open and writes nothing (AC-10.9)", async () => {
		const s = setup();
		const note = opened(await s.editor.open(s.file as never));
		await touch(s.app, (fm) => {
			fm["tags"] = ["manabi/vocab/verb", "linker-include", "HandsOff"];
		});
		const before = s.app.vault.contentOf(PATH);
		const res = await s.editor.save(note, { ...note.values, title: "喰べる", description: "eat" }, { overwrite: true });
		expect(res).toMatchObject({ ok: false, error: { code: "handsoff" } });
		expect(s.app.vault.contentOf(PATH)).toBe(before);
		expect(s.app.vault.getFileByPath("Vocab/喰べる.md")).toBeNull();
	});
});

describe("NoteEditor.save — card line", () => {
	it("card update rewrites the line with cardFormat separators and keeps <!--SR:…--> review data (AC-9.4)", async () => {
		const s = setup();
		const res = await openAndSave(s, { description: "to eat, to have a meal" });
		expect(res).toEqual({ ok: true });
		expect(bodyOf(s.app)).toBe(BODY.replace("食べる:=:to eat", "食べる:=:to eat, to have a meal"));
	});

	it("card update follows Spaced Repetition separators via cardFormat", async () => {
		const files = { [PATH]: vocabNote(TABERU_FM, `\n食べる:::to eat ${REVIEW}\n`) };
		const s = setup({ files, plugins: { spacedRepetition: true } });
		await openAndSave(s, { description: "eat" });
		expect(bodyOf(s.app)).toBe(`\n食べる:::eat ${REVIEW}\n`);
	});

	it("card update finds a line written with the default separators while Spaced Repetition separators are in use", async () => {
		const s = setup({ plugins: { spacedRepetition: true } });
		await openAndSave(s, { description: "eat" });
		expect(bodyOf(s.app)).toContain(`食べる:::eat ${REVIEW}`);
		expect(bodyOf(s.app)).not.toContain(":=:");
	});

	it("AC-11.4 a corrected description updates the card line by itself, without any toggle (Eisen → Essen)", async () => {
		const fm = TABERU_FM.replace("description: to eat", "description: Eisen");
		const s = setup({ files: { [PATH]: vocabNote(fm, `\n## Flashcard\n食べる:=:Eisen ${REVIEW}\n`) } });
		const res = await openAndSave(s, { description: "Essen" });
		expect(res).toEqual({ ok: true });
		expect(bodyOf(s.app)).toBe(`\n## Flashcard\n食べる:=:Essen ${REVIEW}\n`);
	});

	it("AC-9.5 fills the empty back of a card line written before there was a description (the device-test note)", async () => {
		const fm = TABERU_FM.replace("description: to eat\n", "");
		const s = setup({ files: { [PATH]: vocabNote(fm, "\n## Flashcard\n食べる:=:\n\n") } });
		const note = opened(await s.editor.open(s.file as never));
		expect(note.cardFront).toBe("食べる");
		const res = await s.editor.save(note, { ...note.values, description: "Essen" }, { overwrite: false });
		expect(res).toEqual({ ok: true });
		expect(bodyOf(s.app)).toBe("\n## Flashcard\n食べる:=:Essen\n\n");
	});

	it("AC-9.5 adds the card line and the flashcard tag when the note has none and the description is filled in", async () => {
		const fm = TABERU_FM.replace("description: to eat\n", "").replace("  - ankikaado\n", "");
		const s = setup({ files: { [PATH]: vocabNote(fm, "\nNo card here.\n") } });
		const res = await openAndSave(s, { description: "eat" });
		expect(res).toEqual({ ok: true });
		expect(bodyOf(s.app)).toBe("\nNo card here.\n\n## Flashcard\n食べる:=:eat\n");
		expect(fmOf(s.app)["tags"]).toEqual(["manabi/vocab/verb", "linker-include", "mine", "ankikaado"]);
	});

	it("AC-9.5 adds the line below an existing Flashcard heading", async () => {
		const fm = TABERU_FM.replace("description: to eat\n", "");
		const s = setup({ files: { [PATH]: vocabNote(fm, "\n## Flashcard\n\n## Notes\n") } });
		await openAndSave(s, { description: "eat" });
		expect(bodyOf(s.app)).toBe("\n## Flashcard\n食べる:=:eat\n\n## Notes\n");
	});

	it("leaves the card line and the flashcard tag alone when the description is emptied (no card is removed, review data kept)", async () => {
		const s = setup();
		const res = await openAndSave(s, { description: "" });
		expect(res).toEqual({ ok: true });
		expect(bodyOf(s.app)).toBe(BODY);
		expect(fmOf(s.app)["tags"]).toContain("ankikaado");
	});

	describe("the flashcard tag is added whenever the body has the card line, and never removed (Spaced Repetition reads only tagged notes)", () => {
		it("adds the tag when the note has the card line but lost the tag", async () => {
			const s = setup({ files: { [PATH]: vocabNote(TABERU_FM.replace("  - ankikaado\n", "")) } });
			const res = await openAndSave(s, { romaji: "tabéru" });
			expect(res).toEqual({ ok: true });
			expect(fmOf(s.app)["tags"]).toEqual(["manabi/vocab/verb", "linker-include", "mine", "ankikaado"]);
			expect(bodyOf(s.app)).toBe(BODY);
		});

		it("keeps the tag when the note has no card line of Manabi's (the user's own cards in other formats may need it)", async () => {
			const s = setup({ files: { [PATH]: vocabNote(TABERU_FM.replace("description: to eat\n", ""), "\nWhat does 食べる mean?\n?\nto eat\n") } });
			const res = await openAndSave(s, { romaji: "tabéru" });
			expect(res).toEqual({ ok: true });
			expect(fmOf(s.app)["tags"]).toEqual(["manabi/vocab/verb", "linker-include", "ankikaado", "mine"]);
		});

		it("keeps the tag after the card line was rewritten and leaves a consistent unchanged save unwritten", async () => {
			const s = setup();
			await openAndSave(s, { description: "eat" });
			expect(fmOf(s.app)["tags"]).toContain("ankikaado");
			const writes = s.app.vault.writeLog.length;
			expect(await openAndSave(s, {})).toEqual({ ok: true });
			expect(s.app.vault.writeLog.length).toBe(writes);
		});

		it("does not touch the tag while flashcards are off", async () => {
			const s = setup({ settings: { flashcards: { enabled: false } }, files: { [PATH]: vocabNote(TABERU_FM, "\nNo card here.\n") } });
			await openAndSave(s, { romaji: "tabéru" });
			expect(fmOf(s.app)["tags"]).toContain("ankikaado");
		});
	});

	it("a card line for another front maps to card-not-found; properties are saved, no second card", async () => {
		const body = `\n喰う:=:to devour ${REVIEW}\n`;
		const s = setup({ files: { [PATH]: vocabNote(TABERU_FM, body) } });
		const res = await openAndSave(s, { description: "eat" });
		expect(res).toEqual({ ok: false, error: { code: "card-not-found", message: "Properties saved; flashcard line not updated." } });
		expect(bodyOf(s.app)).toBe(body);
		expect(fmOf(s.app)["description"]).toBe("eat");
	});

	it("two matching card lines map to card-ambiguous; no second card is written", async () => {
		const body = `\n食べる:=:to eat\n食べる:::to eat\n`;
		const s = setup({ files: { [PATH]: vocabNote(TABERU_FM, body) } });
		const res = await openAndSave(s, { description: "eat" });
		expect(res).toEqual({ ok: false, error: { code: "card-ambiguous", message: "Properties saved; flashcard line not updated." } });
		expect(bodyOf(s.app)).toBe(body);
	});

	it("card update with flashcards disabled is a no-op", async () => {
		const s = setup({ settings: { flashcards: { enabled: false } } });
		const res = await openAndSave(s, { description: "eat" });
		expect(res).toEqual({ ok: true });
		expect(bodyOf(s.app)).toBe(BODY);
	});
});

describe("NoteEditor.save — title change", () => {
	it("save with a changed title renames the note to the sanitised name in the same folder", async () => {
		const s = setup();
		const res = await openAndSave(s, { title: "喰べる?" });
		expect(res).toEqual({ ok: true });
		expect(s.app.vault.getFileByPath(PATH)).toBeNull();
		expect(s.app.vault.getFileByPath("Vocab/喰べる.md")).not.toBeNull();
		// The card's front is the title as typed (the file name is sanitised): the card line follows it.
		expect(bodyOf(s.app, "Vocab/喰べる.md")).toContain(`喰べる?:=:to eat ${REVIEW}`);
		expect(s.app.vault.writeLog.map((w) => w.op)).toEqual(["process", "rename", "process"]);
	});

	it("save with a changed title follows it in contributed aliases and the card line", async () => {
		const s = setup();
		const res = await openAndSave(s, { title: "たべる", reading: "たべる" });
		expect(res).toEqual({ ok: true });
		const path = "Vocab/たべる.md";
		expect(fmOf(s.app, path)["aliases"]).toEqual(["食べます", "hand-written"]);
		expect(bodyOf(s.app, path)).toContain(`たべる:=:to eat ${REVIEW}`);
		expect(bodyOf(s.app, path)).not.toContain("食べる:=:");
		expect(s.app.vault.writeLog.map((w) => w.op)).toEqual(["process", "rename", "process"]);
	});

	it.each([
		["an exact match", "Vocab/喰べる.md", "喰べる"],
		["an NFD twin", "Vocab/ぎゅう.md".normalize("NFD"), "ぎゅう"],
		["a sibling differing only in case", "Vocab/Taberu.md", "taberu"],
	])("save refuses a new title that collides with %s, writes nothing and returns path-blocked", async (_label, existing, title) => {
		const s = setup({ files: { [PATH]: vocabNote(TABERU_FM), [existing]: "taken" } });
		const before = s.app.vault.contentOf(PATH);
		const res = await openAndSave(s, { title, description: "eat" });
		expect(res).toMatchObject({ ok: false, error: { code: "path-blocked" } });
		expect(s.app.vault.contentOf(PATH)).toBe(before);
		expect(s.app.vault.writeLog).toEqual([]);
		expect(s.app.vault.getFileByPath(PATH)).not.toBeNull();
	});

	it("a rename failure maps to write-failed; properties are saved and the card line is left as it was", async () => {
		const s = setup();
		s.app.vault.failNext("rename");
		const res = await openAndSave(s, { title: "喰べる", description: "eat" });
		expect(res).toMatchObject({ ok: false, error: { code: "write-failed", message: "Properties saved; the note could not be renamed. Flashcard line not updated." } });
		expect(s.app.vault.getFileByPath(PATH)).not.toBeNull();
		expect(fmOf(s.app)["description"]).toBe("eat");
		expect(bodyOf(s.app)).toBe(BODY);
	});

	it("after a failed rename, re-opening and saving with the card ticked renames and updates the card line", async () => {
		const s = setup();
		s.app.vault.failNext("rename");
		await openAndSave(s, { title: "喰べる", description: "eat" });
		const again = opened(await s.editor.open(s.app.vault.getFileByPath(PATH) as never));
		expect(again.cardFront).toBe("食べる");
		const res = await s.editor.save(again, { ...again.values, title: "喰べる" }, { overwrite: false });
		expect(res).toEqual({ ok: true });
		expect(bodyOf(s.app, "Vocab/喰べる.md")).toBe(BODY.replace("食べる:=:to eat", "喰べる:=:eat"));
	});

	it("a rename failure with a missing card line says both", async () => {
		const s = setup({ files: { [PATH]: vocabNote(TABERU_FM, "\nNo card here.\n") } });
		s.app.vault.failNext("rename");
		const res = await openAndSave(s, { title: "喰べる", description: "eat" });
		expect(res).toMatchObject({ ok: false, error: { code: "write-failed", message: "Properties saved; the note could not be renamed. Flashcard line not updated." } });
		expect(bodyOf(s.app)).toBe("\nNo card here.\n");
		expect(fmOf(s.app)["description"]).toBe("eat");
	});

	it("a rename failure without a card change says only that", async () => {
		const s = setup({ settings: { flashcards: { enabled: false } } });
		s.app.vault.failNext("rename");
		const res = await openAndSave(s, { title: "喰べる" });
		expect(res).toMatchObject({ ok: false, error: { code: "write-failed", message: "Properties saved; the note could not be renamed." } });
		expect(bodyOf(s.app)).toBe(BODY);
	});

	it.each([["", "empty"], ["???", "only forbidden characters"]])("save refuses a title that sanitises to nothing (%j, %s): path-invalid, nothing written", async (title) => {
		const s = setup();
		const before = s.app.vault.contentOf(PATH);
		const res = await openAndSave(s, { title, description: "eat" });
		expect(res).toMatchObject({ ok: false, error: { code: "path-invalid" } });
		expect(s.app.vault.contentOf(PATH)).toBe(before);
		expect(s.app.vault.writeLog).toEqual([]);
	});

	it("save of a note that vanished since open maps to write-failed and writes nothing", async () => {
		const s = setup();
		const note = opened(await s.editor.open(s.file as never));
		await s.app.vault.delete(s.file);
		const writes = s.app.vault.writeLog.length;
		const res = await s.editor.save(note, { ...note.values, title: "喰べる", description: "eat" }, { overwrite: false });
		expect(res).toMatchObject({ ok: false, error: { code: "write-failed" } });
		expect(s.app.vault.writeLog.slice(writes)).toEqual([]);
		expect(s.app.vault.getFileByPath("Vocab/喰べる.md")).toBeNull();
	});

	it("a frontmatter write failure maps to write-failed", async () => {
		const s = setup();
		const note = opened(await s.editor.open(s.file as never));
		s.app.vault.failNext("process");
		const res = await s.editor.save(note, { ...note.values, description: "eat" }, { overwrite: false });
		expect(res).toMatchObject({ ok: false, error: { code: "write-failed" } });
	});

	it("save with an unchanged title does not rename", async () => {
		const s = setup();
		await openAndSave(s, { title: " 食べる ", description: "eat" });
		expect(s.app.vault.writeLog.map((w) => w.op)).toEqual(["process", "process"]);
		expect(s.app.vault.getFileByPath(PATH)).not.toBeNull();
	});
});

describe("NoteEditor.insertSentence", () => {
	const settings = settingsWith({ languages: { native: "de" }, icons: { native: "🌐" } });
	const values = { [JAPANESE_FIELD]: "毎朝パンを食べます。", [READING_FIELD]: "まいあさぱんをたべます。", [INCLUDE_READING_FIELD]: true, meaning_native: "Jeden Morgen esse ich Brot.", meaning_en: "I eat bread every morning.", romaji: "maiasa pan o tabemasu." };

	it("insertSentence inserts the sentence lines at the cursor in settings order with icons (AC-12.2)", () => {
		const { editor } = setup();
		const ed = new Editor("before\n\nafter");
		ed.setCursor({ line: 1, ch: 0 });
		editor.insertSentence(ed as never, sentenceOutput(values, settings));
		expect(ed.getValue()).toBe(
			"before\n\n🇯🇵 毎朝パンを食べます。\nあ まいあさぱんをたべます。\n🌐 Jeden Morgen esse ich Brot.\n🇬🇧 I eat bread every morning.\n🎌 maiasa pan o tabemasu.\n\nafter",
		);
	});

	it("insertSentence replaces the selection and keeps the selected text verbatim as the Japanese line (AC-12.2)", () => {
		const { editor } = setup();
		const selected = "毎朝パンを食べます。";
		const ed = new Editor(`x\n${selected}\ny`);
		ed.setSelection({ line: 1, ch: 0 }, { line: 1, ch: selected.length });
		editor.insertSentence(ed as never, sentenceOutput({ ...values, [JAPANESE_FIELD]: ed.getSelection() }, settings));
		const lines = ed.getValue().split("\n");
		expect(lines[2]).toBe(`🇯🇵 ${selected}`);
		expect(lines.filter((l) => l.includes(selected))).toHaveLength(1);
		expect(lines[0]).toBe("x");
		expect(lines[lines.length - 1]).toBe("y");
	});

	it("#28 insertSentence with no selection puts the lines on their own block when the cursor is mid-line", () => {
		const { editor } = setup();
		const ed = new Editor("left right");
		ed.setCursor({ line: 0, ch: 5 });
		editor.insertSentence(ed as never, ["A", "B"]);
		expect(ed.getValue()).toBe("left \n\nA\nB\n\nright");
	});

	it("#28 insertSentence twice at the end of the section leaves one blank line between the sentences", () => {
		const { editor } = setup();
		const ed = new Editor("## Example sentences\n\n## Notes");
		ed.setCursor({ line: 0, ch: 20 });
		editor.insertSentence(ed as never, ["A", "B"]);
		ed.setCursor({ line: 3, ch: 1 });
		editor.insertSentence(ed as never, ["C"]);
		expect(ed.getValue()).toBe("## Example sentences\n\nA\nB\n\nC\n\n## Notes");
	});

	it("insertSentence with no lines leaves the editor unchanged", () => {
		const { editor } = setup();
		const ed = new Editor("text");
		ed.setCursor({ line: 0, ch: 2 });
		editor.insertSentence(ed as never, []);
		expect(ed.getValue()).toBe("text");
	});
});
