/**
 * Findings of the T7.5 device test on the Mac, reproduced in the fake with
 * the test/Manabi-Test settings and notes: Japanese folder names, book
 * folder pattern `{family}/{level}`, copied book properties banner and
 * icon, the book Genki (GK1, no family or level) and its chapters.
 */

import { afterEach, describe, expect, it } from "vitest";
import YAML from "yaml";
import { formEnv, settle, type FormEnv } from "../../helpers/formView";
import type { FormHarness } from "../../helpers/formHarness";

afterEach(() => {
	document.body.empty();
});

const FOLDERS = {
	vocab: "日本語の柱 - にほんごのはしら (Pillars of Japanese)/語彙 - ごい (Vocabulary)",
	kanji: "日本語の柱 - にほんごのはしら (Pillars of Japanese)/漢字 - かんじ (Kanji)",
	grammar: "日本語の柱 - にほんごのはしら (Pillars of Japanese)/文法 - ぶんぽう (Grammar)",
	collections: "日本語の柱 - にほんごのはしら (Pillars of Japanese)/語彙集 - ごいしゅう (Collections)",
	notes: "個人学習 - こじんがくしゅう (Personal Learning)/ノート - (Notes)",
	books: "学習資料 - がくしゅうしりょう (Learning Materials)/本 - ほん (Books)",
	exercises: "学習資料 - がくしゅうしりょう (Learning Materials)/練習 - れんしゅう (Exercises)",
	templates: "サポート - (Support)/テンプレート - (Templates)",
	home: "",
};
const SETTINGS = { folders: FOLDERS, bookFolderPattern: "{family}/{level}", copyBookProperties: ["banner", "icon"] };

const note = (props: Record<string, unknown>, body = ""): string => `---\n${YAML.stringify(props)}---\n${body}`;

/** The book and chapters of test/Manabi-Test as seeded (chapter codes in the vault's shape `code`). */
function genki(chapterCode: (n: number) => string): Record<string, string> {
	const files: Record<string, string> = {
		"Books/Genki/Genki.md": note({ tags: ["manabi/book", "manabi/book/gk1"], book_code: "GK1", book_name: "Genki", book_type: "study", next_chapter: 2 }),
	};
	for (const n of [1, 2, 3]) {
		const code = chapterCode(n);
		files[`Books/Genki/Chapter ${n}.md`] = note({ tags: ["manabi/chapter", "manabi/book/gk1", `manabi/chapter/${code.toLowerCase()}`], aliases: [], book_code: "GK1", chapter_code: code, chapter_no: n, book: "[[Genki]]" });
	}
	return files;
}

function choose(h: FormHarness, label: string, value: string): void {
	const select = h.getByLabel(label) as HTMLSelectElement;
	select.value = value;
	select.dispatchEvent(new Event("change", { bubbles: true }));
}

function createButton(h: FormHarness): HTMLButtonElement {
	const b = h.queryAll<HTMLButtonElement>(".mnb-form-actions button").find((el) => el.textContent?.startsWith("Create"));
	if (!b) throw new Error("no Create button");
	return b;
}

async function exerciseForm(env: FormEnv, chapter: string) {
	const view = await env.open({ mode: "create", kind: "exercise", context: null });
	if (!view) throw new Error("no form");
	const h = env.h(view);
	choose(h, "Book", "GK1");
	await settle();
	choose(h, "Chapter", chapter);
	await settle();
	h.type(h.getByLabel("Title") as HTMLInputElement, "Übung 1");
	await settle();
	return h;
}

const exerciseFiles = (env: FormEnv): string[] =>
	env.app.vault
		.getAllLoadedFiles()
		.map((f) => f.path)
		.filter((p) => p.startsWith(FOLDERS.exercises) && p.endsWith(".md"));

const vaultCode = (n: number): string => `GK1-${String(n).padStart(2, "0")}`;
const productCode = (n: number): string => `GK1C${String(n).padStart(2, "0")}`;

function exerciseFrontmatter(env: FormEnv): Record<string, unknown> {
	const [path] = exerciseFiles(env);
	const text = path === undefined ? "" : (env.app.vault.contentOf(path) ?? "");
	const m = /^---\n([\s\S]*?)\n?---\n/.exec(text);
	return (m ? YAML.parse(m[1] ?? "") : {}) as Record<string, unknown>;
}

describe("T7.5 finding 1: New exercise in the device-test vault", () => {
	it("creates the exercise for a chapter whose code has the shape Manabi writes (GK1C01), with empty family and level", async () => {
		const env = await formEnv({ files: genki(productCode), settings: SETTINGS });
		const h = await exerciseForm(env, "GK1C01");
		createButton(h).click();
		await settle(8);
		expect(h.queryAll(".mnb-banner.mod-error")).toEqual([]);
		expect(exerciseFiles(env)).toEqual([`${FOLDERS.exercises}/GK1C01 - Übung 1.md`]);
		expect(exerciseFrontmatter(env)).toMatchObject({ book_code: "GK1", chapter_code: "GK1C01", chapter: "[[Chapter 1]]" });
	});

	it("names the chapter's invalid code at the Chapter field (the seeded vault had GK1-01) instead of a template error", async () => {
		const env = await formEnv({ files: genki(vaultCode), settings: SETTINGS });
		const h = await exerciseForm(env, "GK1-01");
		expect(h.query('[data-field="chapter_code"] .mnb-error')?.textContent).toBe("The chapter code GK1-01 of Chapter 1 is not valid (like GK1C01); correct chapter_code in the chapter note.");
		expect(createButton(h).disabled).toBe(true);
		createButton(h).click();
		await settle(8);
		expect(h.queryAll(".mnb-banner").map((b) => b.textContent)).toEqual([]);
		expect(exerciseFiles(env)).toEqual([]);
	});
});

describe("T7.5 finding 1: Use default once when the default template fails too", () => {
	it("says the default template failed too and offers no second Use default once", async () => {
		const env = await formEnv({ files: { "Templates/vocab.md": "---\njlpt: N9\n---\n" } });
		const view = (await env.open({ mode: "create", kind: "vocab", context: null }))!;
		const h = env.h(view);
		h.type(h.getByLabel("Word") as HTMLInputElement, "ねこ");
		await settle();
		// The default fails too: the bundled vocab template is replaced for this test by one with the same bad property.
		const store = env.templates as unknown as { bundledText: (id: string) => string };
		const bundled = store.bundledText.bind(store);
		store.bundledText = (id: string) => (id === "vocab" ? "---\njlpt: N9\n---\n" : bundled(id));
		createButton(h).click();
		await settle(8);
		const first = h.query(".mnb-banner.mod-error");
		expect(first?.textContent).toContain('jlpt must be one of N5, N4, N3, N2, N1.');
		const useDefault = [...(first?.querySelectorAll("button") ?? [])].find((b) => b.textContent === "Use default once");
		useDefault?.click();
		await settle(8);
		const second = h.query(".mnb-banner.mod-error");
		expect(second?.querySelector("p")?.textContent).toBe("The default template failed too: The template would produce invalid properties. jlpt must be one of N5, N4, N3, N2, N1. No note was created.");
		expect([...(second?.querySelectorAll("button") ?? [])].map((b) => b.textContent)).toEqual([]);
	});
});

describe("T7.5 finding 3: flashcard of a word created without a meaning", () => {
	const LANG = { languages: { english: true, native: "de", preferNativeDescription: true } } as const;

	it("AC-9.5 creates 食べる without a card line while there is no meaning, and the edit form adds it once the meaning is entered", async () => {
		const env = await formEnv({ settings: LANG });
		const view = (await env.open({ mode: "create", kind: "vocab", context: null }))!;
		const h = env.h(view);
		h.type(h.getByLabel("Word") as HTMLInputElement, "食べる");
		h.type(h.getByLabel("Reading") as HTMLInputElement, "たべる");
		env.clock.advance(400);
		await settle();
		expect(h.query('[data-field="card_preview"]')?.textContent).toContain("No flashcard line until there is a description");
		createButton(h).click();
		await settle(8);
		const path = "Vocab/食べる.md";
		expect(env.app.vault.contentOf(path)).not.toContain(":=:");

		const edit = (await env.open({ mode: "edit", path }))!;
		await settle();
		const e = env.h(edit);
		e.type(e.getByLabel("German") as HTMLInputElement, "Essen");
		await settle();
		const save = e.queryAll<HTMLButtonElement>(".mnb-form-actions button").find((b) => b.textContent?.startsWith("Save"));
		save?.click();
		await settle(8);
		const text = env.app.vault.contentOf(path) ?? "";
		expect(text).toContain("## Flashcard\n食べる:=:Essen\n");
		expect(text).toMatch(/tags:[\s\S]*- ankikaado/);
	});
});
