/**
 * `manabi-chapter-notes` (T5.4; mockups/index.html: Chapter note, states
 * Normal, Empty, Missing note and Index loading).
 */

import { afterEach, describe, expect, it } from "vitest";
import { BOOK, CH1, book, chapter, tagged, vocabIn } from "./fixtures";
import { R, button, links, note, settle, textOf, viewEnv } from "./harness";

const CHAPTER_TAG = `${R}/chapter/gensv1c01`;

/** Group headings and their links. */
function groups(el: HTMLElement): Array<[string, string[]]> {
	return [...el.querySelectorAll(".mnb-view-group")].map((g) => [
		textOf(g.querySelector(".mnb-view-group-heading") as HTMLElement),
		[...g.querySelectorAll("li")].map((li) => textOf(li)),
	]);
}

function missing(el: HTMLElement): string[] {
	return [...el.querySelectorAll(".mnb-view-missing")].map((m) => textOf(m as HTMLElement));
}

afterEach(() => {
	document.body.empty();
});

describe("manabi-chapter-notes", () => {
	it("groups the notes tagged with the chapter by kind, with counts and details", async () => {
		const files = {
			[BOOK]: book(),
			[CH1]: chapter("GenSV1", 1),
			"Vocab/こんにちは.md": vocabIn("GenSV1C01", { romaji: "konnichiwa", meaning_en: "hello" }),
			"Vocab/食べる.md": vocabIn("GenSV1C01", { romaji: "taberu", meaning_en: "to eat", meaning_native: "essen" }, "verb"),
			"Grammar/〜です.md": tagged("grammar", [CHAPTER_TAG], { description: "copula" }),
			"Collections/Greetings.md": tagged("collection", [CHAPTER_TAG, `${R}/collection/greetings`], { collection_code: "greetings", description: "goodbye" }),
			"Notes/untagged kind.md": `---\ntags: [${CHAPTER_TAG}]\n---\n`,
		};
		const env = await viewEnv({ files });
		const block = await env.render("manabi-chapter-notes", CH1);
		expect(groups(block.el)).toEqual([
			["Vocab (2)", ["こんにちは konnichiwa · hello", "食べる taberu · essen"]],
			["Grammar (1)", ["〜です copula"]],
			["Collections (1)", ["Greetings goodbye"]],
		]);
	});

	it("AC-13.5 matches only the exact chapter tag", async () => {
		const files = {
			[BOOK]: book(),
			[CH1]: chapter("GenSV1", 1),
			"Vocab/a.md": vocabIn("GenSV1C01"),
			"Vocab/b.md": vocabIn("GenSV1C010"),
			"Vocab/c.md": note([`${R}/vocab/noun`, `${CHAPTER_TAG}/part`]),
		};
		const env = await viewEnv({ files });
		const block = await env.render("manabi-chapter-notes", CH1);
		expect(links(block.el)).toEqual(["a"]);
	});

	it("AC-13.2 an empty chapter shows No notes in this chapter yet with Add vocab and Add grammar", async () => {
		const env = await viewEnv({ files: { [BOOK]: book(), [CH1]: chapter("GenSV1", 1) } });
		const block = await env.render("manabi-chapter-notes", CH1);
		expect(textOf(block.el)).toBe("No notes in this chapter yet. Add vocab Add grammar");
		button(block.el, "Add grammar").click();
		await settle();
		expect(env.forms()[0]?.target()).toMatchObject({ mode: "create", kind: "grammar", context: { kind: "chapter", bookCode: "GenSV1", chapterCode: "GenSV1C01" } });
	});

	it("AC-13.3 names a note linked from the chapter that no longer exists and still lists the rest", async () => {
		const files = {
			[BOOK]: book(),
			[CH1]: chapter("GenSV1", 1, [], "See [[Particles]] and [[Vocab/a|a]].\n"),
			"Vocab/a.md": vocabIn("GenSV1C01"),
		};
		const env = await viewEnv({ files });
		const block = await env.render("manabi-chapter-notes", CH1);
		expect(links(block.el)).toEqual(["a"]);
		expect(missing(block.el)).toEqual(["Missing: “Particles” is linked from this chapter but no longer exists."]);
	});

	it("AC-13.3 updates the missing note when it is created or deleted", async () => {
		const files = { [BOOK]: book(), [CH1]: chapter("GenSV1", 1, [], "See [[Particles]].\n"), "Notes/Particles.md": "x\n" };
		const env = await viewEnv({ files });
		const block = await env.render("manabi-chapter-notes", CH1);
		expect(missing(block.el)).toEqual([]);
		await env.remove("Notes/Particles.md");
		expect(missing(block.el)).toHaveLength(1);
		await env.write("Notes/Particles.md", "back\n");
		expect(missing(block.el)).toEqual([]);
	});

	it("AC-13.3 a link added to the chapter body re-renders the block", async () => {
		const env = await viewEnv({ files: { [BOOK]: book(), [CH1]: chapter("GenSV1", 1) } });
		const block = await env.render("manabi-chapter-notes", CH1);
		await env.write(CH1, chapter("GenSV1", 1, [], "[[Gone]]\n"));
		expect(missing(block.el)).toEqual(["Missing: “Gone” is linked from this chapter but no longer exists."]);
	});

	it("AC-13.3 names a missing book and still lists the chapter's notes", async () => {
		const env = await viewEnv({ files: { [CH1]: chapter("GenSV1", 1), "Vocab/a.md": vocabIn("GenSV1C01") } });
		const block = await env.render("manabi-chapter-notes", CH1);
		expect(missing(block.el)).toEqual(["Missing: book “GenSV1”"]);
		expect(links(block.el)).toEqual(["a"]);
		await env.write(BOOK, book());
		expect(missing(block.el)).toEqual([]);
	});

	it("excludes the chapter note itself and re-renders when a note gets the chapter tag", async () => {
		const env = await viewEnv({ files: { [BOOK]: book(), [CH1]: chapter("GenSV1", 1), "Vocab/a.md": vocabIn(null) } });
		const block = await env.render("manabi-chapter-notes", CH1);
		expect(links(block.el)).toEqual([]);
		await env.write("Vocab/a.md", vocabIn("GenSV1C01"));
		expect(links(block.el)).toEqual(["a"]);
	});

	it("shows Loading index… while the index builds", async () => {
		const env = await viewEnv({ files: { [BOOK]: book(), [CH1]: chapter("GenSV1", 1) }, indexReady: false });
		const block = await env.render("manabi-chapter-notes", CH1);
		expect(textOf(block.el)).toBe("Loading index…");
	});

	it("AC-13.5 a note tagged with a longer chapter code does not re-render the block", async () => {
		const env = await viewEnv({ files: { [BOOK]: book(), [CH1]: chapter("GenSV1", 1), "Vocab/a.md": vocabIn("GenSV1C01") } });
		const block = await env.render("manabi-chapter-notes", CH1);
		const before = block.el.firstElementChild;
		await env.write("Vocab/b.md", vocabIn("GenSV1C010"));
		expect(block.el.firstElementChild).toBe(before);
	});

	it("a body edit that keeps the links does not re-render; a link change does", async () => {
		const env = await viewEnv({ files: { [BOOK]: book(), [CH1]: chapter("GenSV1", 1, [], "See [[Particles]].\n") } });
		const block = await env.render("manabi-chapter-notes", CH1);
		const before = block.el.firstElementChild;
		await env.write(CH1, chapter("GenSV1", 1, [], "See [[Particles]] and more text.\n"));
		expect(block.el.firstElementChild).toBe(before);
		await env.write(CH1, chapter("GenSV1", 1, [], "See [[Particles]] and [[Verbs]].\n"));
		expect(missing(block.el)).toHaveLength(2);
	});
});
