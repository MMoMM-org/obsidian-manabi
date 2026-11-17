/**
 * `manabi-actions` (T5.4; mockups/index.html: Chapter note, Book note; PRD AC-13.6).
 */

import { afterEach, describe, expect, it } from "vitest";
import { BOOK, CH1, book, chapter, vocabIn } from "./fixtures";
import { button, buttons, settle, textOf, viewEnv } from "./harness";

afterEach(() => {
	document.body.empty();
});

describe("manabi-actions", () => {
	it("AC-13.6 a book note offers Add chapter, collection, note and vocab in that order", async () => {
		const env = await viewEnv({ files: { [BOOK]: book() } });
		const block = await env.render("manabi-actions", BOOK);
		expect(buttons(block.el)).toEqual(["Add chapter", "Add collection", "Add note", "Add vocab"]);
	});

	it("AC-13.6 a chapter note offers Add vocab, grammar, exercise, collection and note", async () => {
		const env = await viewEnv({ files: { [BOOK]: book(), [CH1]: chapter("GenSV1", 1) } });
		const block = await env.render("manabi-actions", CH1);
		expect(buttons(block.el)).toEqual(["Add vocab", "Add grammar", "Add exercise", "Add collection", "Add note"]);
	});

	it("opens the create form with the book as context, including its other properties", async () => {
		const env = await viewEnv({ files: { [BOOK]: book() } });
		const block = await env.render("manabi-actions", BOOK);
		button(block.el, "Add chapter").click();
		await settle();
		const target = env.forms()[0]?.target();
		expect(target).toMatchObject({
			mode: "create",
			kind: "chapter",
			context: { path: BOOK, kind: "book", bookCode: "GenSV1", title: "Genki Vol 1", props: { banner_img: "genki.png" } },
		});
	});

	it("opens the create form with the chapter as context", async () => {
		const env = await viewEnv({ files: { [BOOK]: book(), [CH1]: chapter("GenSV1", 1) } });
		const block = await env.render("manabi-actions", CH1);
		button(block.el, "Add exercise").click();
		await settle();
		expect(env.forms()[0]?.target()).toMatchObject({
			mode: "create",
			kind: "exercise",
			context: { path: CH1, kind: "chapter", bookCode: "GenSV1", chapterCode: "GenSV1C01", title: "GenSV1C01 - あいさつ" },
		});
	});

	it("other notes say that add buttons belong in book and chapter notes", async () => {
		const env = await viewEnv({ files: { "Vocab/a.md": vocabIn(null) } });
		const block = await env.render("manabi-actions", "Vocab/a.md");
		expect(textOf(block.el)).toBe("Add buttons are shown in book and chapter notes.");
		expect(buttons(block.el)).toEqual([]);
	});

	it("updates when the host becomes a book", async () => {
		const env = await viewEnv({ files: { [BOOK]: "x\n" } });
		const block = await env.render("manabi-actions", BOOK);
		await env.write(BOOK, book());
		expect(buttons(block.el)).toHaveLength(4);
	});
});
