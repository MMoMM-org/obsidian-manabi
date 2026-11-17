/**
 * Form actions behind the view buttons (T5.4): the host note becomes the
 * locked book or chapter context of T5.1's create form.
 */

import { afterEach, describe, expect, it } from "vitest";
import { BOOK, CH1, book, chapter, vocabIn } from "./fixtures";
import { note, viewEnv } from "./harness";
import { contextOf } from "../../../src/ui/views/formActions";

afterEach(() => {
	document.body.empty();
});

describe("contextOf", () => {
	it("builds a book context with the full frontmatter as props", async () => {
		const env = await viewEnv({ files: { [BOOK]: book() } });
		const ctx = contextOf(env.app as never, env.index, BOOK);
		expect(ctx).toMatchObject({ path: BOOK, kind: "book", bookCode: "GenSV1", title: "Genki Vol 1", tags: ["manabi/book", "manabi/book/gensv1"] });
		expect(ctx?.props).toMatchObject({ book_code: "GenSV1", banner_img: "genki.png" });
		expect(ctx?.chapterCode).toBeUndefined();
	});

	it("builds a chapter context with book and chapter codes", async () => {
		const env = await viewEnv({ files: { [CH1]: chapter("GenSV1", 1) } });
		expect(contextOf(env.app as never, env.index, CH1)).toMatchObject({ kind: "chapter", bookCode: "GenSV1", chapterCode: "GenSV1C01" });
	});

	it("is null for other kinds, unknown paths and books without a code", async () => {
		const files = { "Vocab/a.md": vocabIn(null), "Books/x.md": note(["manabi/book"], { book_code: "" }) };
		const env = await viewEnv({ files });
		expect(contextOf(env.app as never, env.index, "Vocab/a.md")).toBeNull();
		expect(contextOf(env.app as never, env.index, "missing.md")).toBeNull();
		expect(contextOf(env.app as never, env.index, "Books/x.md")).toBeNull();
	});
});
