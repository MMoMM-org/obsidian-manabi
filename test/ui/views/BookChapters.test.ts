/**
 * `manabi-chapters` (T5.4; mockups/index.html: Book note, states Normal and No chapters).
 */

import { afterEach, describe, expect, it } from "vitest";
import { BOOK, CH0, CH1, OTHER_BOOK, book, chapter } from "./fixtures";
import { button, links, settle, textOf, viewEnv } from "./harness";

function rows(el: HTMLElement): string[] {
	return [...el.querySelectorAll("li")].map((r) => textOf(r));
}

afterEach(() => {
	document.body.empty();
});

describe("manabi-chapters", () => {
	it("lists the book's chapters ordered by chapter_no", async () => {
		const env = await viewEnv({ files: { [BOOK]: book(), [CH1]: chapter("GenSV1", 1), [CH0]: chapter("GenSV1", 0) } });
		const block = await env.render("manabi-chapters", BOOK);
		expect(rows(block.el)).toEqual(["GenSV1C00 - Introduction chapter 0", "GenSV1C01 - あいさつ chapter 1"]);
		expect(block.el.querySelectorAll("a.internal-link[data-href]")).toHaveLength(2);
	});

	it("AC-13.5 a book code that merely contains this code does not match", async () => {
		const files = { [BOOK]: book(), [OTHER_BOOK]: book("GenSV10"), [CH1]: chapter("GenSV1", 1), "Books/GenSV10C01 - x.md": chapter("GenSV10", 1) };
		const env = await viewEnv({ files });
		const block = await env.render("manabi-chapters", BOOK);
		expect(links(block.el)).toEqual(["GenSV1C01 - あいさつ"]);
	});

	it("AC-13.2 no chapters shows No chapters yet; Add chapter opens the chapter form for this book", async () => {
		const env = await viewEnv({ files: { [BOOK]: book() } });
		const block = await env.render("manabi-chapters", BOOK);
		expect(textOf(block.el)).toBe("No chapters yet. Add chapter");
		expect(button(block.el, "Add chapter").classList.contains("mod-cta")).toBe(true);
		button(block.el, "Add chapter").click();
		await settle();
		const target = env.forms()[0]?.target();
		expect(target).toMatchObject({ mode: "create", kind: "chapter", context: { kind: "book", path: BOOK, bookCode: "GenSV1" } });
	});

	it("re-renders when a chapter of this book is added, not for another book's chapter", async () => {
		const env = await viewEnv({ files: { [BOOK]: book(), [OTHER_BOOK]: book("GenSV10") } });
		const block = await env.render("manabi-chapters", BOOK);
		const before = block.el.firstElementChild;
		await env.write("Books/GenSV10C01 - x.md", chapter("GenSV10", 1));
		expect(block.el.firstElementChild).toBe(before);
		await env.write(CH1, chapter("GenSV1", 1));
		expect(links(block.el)).toEqual(["GenSV1C01 - あいさつ"]);
	});

	it("AC-13.4 a book without a code shows the error in the block", async () => {
		const env = await viewEnv({ files: { [BOOK]: book("GenSV1", { book_code: "" }) } });
		const block = await env.render("manabi-chapters", BOOK);
		expect(textOf(block.el)).toBe("This view could not be shown: the property “book_code” is empty. Edit the note to fix it.");
	});

	it("states that the view needs a book note when the host is not one", async () => {
		const env = await viewEnv({ files: { [CH1]: chapter("GenSV1", 1) } });
		const block = await env.render("manabi-chapters", CH1);
		expect(textOf(block.el)).toBe("This view works in book notes.");
	});
});
