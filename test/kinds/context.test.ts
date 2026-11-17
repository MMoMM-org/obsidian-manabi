/** Context inheritance: tags, pre-fill and banner copy (PRD AC-2.7, AC-6.7). */

import { describe, expect, it } from "vitest";
import { PROP, bookTag, chapterTag } from "../../src/core/schema";
import { bannerCopy, contextPrefill, contextTags, inheritedProps, inheritedTags } from "../../src/kinds/context";
import type { NoteKind } from "../../src/kinds/types";
import { bookContext, chapterContext, settingsWith } from "./fixtures";

const R = "manabi";
const settings = settingsWith();

describe("contextTags", () => {
	it("AC-2.7 a book context adds R/book/<code> only", () => {
		expect(contextTags(bookContext(), R)).toEqual([bookTag(R, "GenSV1")]);
	});

	it("AC-2.7 a chapter context adds R/book/<code> and R/chapter/<code>, lowercased", () => {
		expect(contextTags(chapterContext(), R)).toEqual(["manabi/book/gensv1", "manabi/chapter/gensv1c01"]);
		expect(contextTags(chapterContext(), R)).toEqual([bookTag(R, "GenSV1"), chapterTag(R, "GenSV1C01")]);
	});

	it("uses the configured root", () => {
		expect(contextTags(bookContext(), "jp")).toEqual(["jp/book/gensv1"]);
	});

	it("adds nothing without a context", () => {
		expect(contextTags(null, R)).toEqual([]);
	});

	it("adds no chapter tag for an empty chapter code", () => {
		expect(contextTags(chapterContext({ chapterCode: "" }), R)).toEqual([bookTag(R, "GenSV1")]);
	});
});

describe("inheritedTags", () => {
	it("AC-2.7 adds the context tags when the kind inherits", () => {
		expect(inheritedTags({ context: { inherit: true } }, chapterContext(), R)).toEqual([bookTag(R, "GenSV1"), chapterTag(R, "GenSV1C01")]);
	});

	it("adds nothing when the kind does not inherit", () => {
		expect(inheritedTags({ context: { inherit: false } }, chapterContext(), R)).toEqual([]);
	});
});

describe("contextPrefill", () => {
	it("AC-2.7 pre-fills book and chapter codes as entered", () => {
		expect(contextPrefill(chapterContext())).toEqual({ [PROP.bookCode]: "GenSV1", [PROP.chapterCode]: "GenSV1C01" });
	});

	it("pre-fills only the book code from a book context", () => {
		expect(contextPrefill(bookContext())).toStrictEqual({ [PROP.bookCode]: "GenSV1" });
	});

	it("pre-fills nothing without a context", () => {
		expect(contextPrefill(null)).toEqual({});
	});
});

describe("bannerCopy", () => {
	it("AC-6.7 copies every property matching a banner prefix", () => {
		const props = {
			banner: "![[cover.png]]",
			banner_y: 0.4,
			"banner-lock": true,
			icon: "📘",
			icon_color: ["red", "blue"],
			book_code: "GenSV1",
			description: "Textbook",
			my_banner: "x",
		};
		expect(bannerCopy(props, ["banner", "icon"])).toEqual({
			banner: "![[cover.png]]",
			banner_y: 0.4,
			"banner-lock": true,
			icon: "📘",
			icon_color: ["red", "blue"],
		});
	});

	it("follows the configured prefixes", () => {
		expect(bannerCopy({ banner: "a", cover: "b", cover_x: 1 }, ["cover"])).toEqual({ cover: "b", cover_x: 1 });
	});

	it("is case-sensitive on property names", () => {
		expect(bannerCopy({ Banner: "a" }, ["banner"])).toEqual({});
	});

	it("copies nothing for no or empty prefixes", () => {
		expect(bannerCopy({ banner: "a" }, [])).toEqual({});
		expect(bannerCopy({ banner: "a", other: "b" }, [""])).toEqual({});
	});

	it("skips values that are not note property values", () => {
		const props = { banner: null, banner_obj: { a: 1 }, banner_mixed: ["a", 1], banner_ok: "x", banner_empty: [] };
		expect(bannerCopy(props, ["banner"])).toStrictEqual({ banner_ok: "x", banner_empty: [] });
	});

	it("copies a list without sharing it with the source", () => {
		const list = ["a"];
		const out = bannerCopy({ banner: list }, ["banner"]);
		expect(out.banner).toEqual(["a"]);
		expect(out.banner).not.toBe(list);
	});
});

describe("inheritedProps", () => {
	const props = { banner: "![[cover.png]]", book_code: "GenSV1" };
	const kind = (copyBookProperties?: boolean): Pick<NoteKind, "context"> => ({ context: { inherit: true, copyBookProperties } });

	it("AC-6.7 copies the context's banner properties when the kind copies banners", () => {
		expect(inheritedProps(kind(true), bookContext({ props }), settings)).toEqual({ banner: "![[cover.png]]" });
	});

	it("uses the copyBookProperties setting", () => {
		const s = settingsWith({ copyBookProperties: ["book"] });
		expect(inheritedProps(kind(true), bookContext({ props }), s)).toEqual({ book_code: "GenSV1" });
	});

	it("copies nothing when the kind does not copy banners", () => {
		expect(inheritedProps(kind(false), bookContext({ props }), settings)).toEqual({});
		expect(inheritedProps(kind(), bookContext({ props }), settings)).toEqual({});
	});

	it("copies nothing without a context", () => {
		expect(inheritedProps(kind(true), null, settings)).toEqual({});
	});
});
