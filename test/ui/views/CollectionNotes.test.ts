/**
 * `manabi-collection` (T5.4): in a collection note its notes, in a book note
 * the book's collections with note counts (mockups/index.html: Book note;
 * Decisions Log: two host modes).
 */

import { afterEach, describe, expect, it } from "vitest";
import { BOOK, book, tagged, vocabIn } from "./fixtures";
import { R, button, links, note, settle, textOf, viewEnv } from "./harness";

const GREETINGS = "Collections/Greetings.md";
const COLL_TAG = `${R}/collection/greetings`;
const greetings = (extra: string[] = []) => tagged("collection", [COLL_TAG, ...extra], { collection_code: "greetings" });

function rows(el: HTMLElement): string[] {
	return [...el.querySelectorAll("li")].map((r) => textOf(r));
}

afterEach(() => {
	document.body.empty();
});

describe("manabi-collection in a collection note", () => {
	it("lists the notes tagged with the collection, sorted by title", async () => {
		const files = {
			[GREETINGS]: greetings(),
			"Vocab/さようなら.md": note([`${R}/vocab/noun`, COLL_TAG], { romaji: "sayounara", meaning_en: "goodbye" }),
			"Grammar/〜です.md": tagged("grammar", [COLL_TAG], { description: "copula" }),
		};
		const env = await viewEnv({ files });
		const block = await env.render("manabi-collection", GREETINGS);
		expect(rows(block.el)).toEqual(["〜です copula", "さようなら sayounara · goodbye"]);
	});

	it("AC-13.5 matches only the exact collection tag", async () => {
		const files = {
			[GREETINGS]: greetings(),
			"Vocab/a.md": note([`${R}/vocab/noun`, COLL_TAG]),
			"Vocab/b.md": note([`${R}/vocab/noun`, `${COLL_TAG}-2`]),
		};
		const env = await viewEnv({ files });
		const block = await env.render("manabi-collection", GREETINGS);
		expect(links(block.el)).toEqual(["a"]);
	});

	it("AC-13.2 an empty collection names the tag to add and offers Add vocab", async () => {
		const env = await viewEnv({ files: { [GREETINGS]: greetings() } });
		const block = await env.render("manabi-collection", GREETINGS);
		expect(textOf(block.el)).toBe(`No notes in this collection yet. Add vocab Add the tag #${COLL_TAG} to a note to list it here.`);
		button(block.el, "Add vocab").click();
		await settle();
		expect(env.forms()[0]?.target()).toEqual({ mode: "create", kind: "vocab", context: null });
	});

	it("re-renders when a note gets the collection tag", async () => {
		const env = await viewEnv({ files: { [GREETINGS]: greetings(), "Vocab/a.md": vocabIn(null) } });
		const block = await env.render("manabi-collection", GREETINGS);
		await env.write("Vocab/a.md", note([`${R}/vocab/noun`, COLL_TAG]));
		expect(links(block.el)).toEqual(["a"]);
	});
});

describe("manabi-collection in a book note", () => {
	it("lists the book's collections with note counts", async () => {
		const files = {
			[BOOK]: book(),
			[GREETINGS]: greetings([`${R}/book/gensv1`]),
			"Collections/Other.md": tagged("collection", [`${R}/collection/other`, `${R}/book/gensv10`], { collection_code: "other" }),
			"Vocab/a.md": note([`${R}/vocab/noun`, COLL_TAG]),
			"Vocab/b.md": note([`${R}/vocab/noun`, COLL_TAG]),
		};
		const env = await viewEnv({ files });
		const block = await env.render("manabi-collection", BOOK);
		expect(rows(block.el)).toEqual(["Greetings 2 notes"]);
		await env.write("Vocab/b.md", note([`${R}/vocab/noun`]));
		expect(rows(block.el)).toEqual(["Greetings 1 note"]);
	});

	it("AC-13.2 no collections shows No collections yet with Add collection for this book", async () => {
		const env = await viewEnv({ files: { [BOOK]: book() } });
		const block = await env.render("manabi-collection", BOOK);
		expect(textOf(block.el)).toBe("No collections yet. Add collection");
		button(block.el, "Add collection").click();
		await settle();
		expect(env.forms()[0]?.target()).toMatchObject({ mode: "create", kind: "collection", context: { kind: "book", bookCode: "GenSV1" } });
	});

	it("states where the view works in other notes", async () => {
		const env = await viewEnv({ files: { "Vocab/a.md": vocabIn(null) } });
		const block = await env.render("manabi-collection", "Vocab/a.md");
		expect(textOf(block.el)).toBe("This view works in collection and book notes.");
	});
});
