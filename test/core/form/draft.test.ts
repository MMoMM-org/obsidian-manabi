/** Draft restore validation (ADR-9: version, kind and target). */

import { describe, expect, it } from "vitest";
import { parseDraft } from "../../../src/core/form/draft";
import type { FormDraft } from "../../../src/core/types";

const valid: FormDraft = {
	v: 1,
	specId: "vocab",
	mode: "create",
	context: { bookPath: "Books/G.md" },
	values: { title: "食べる", kanji: ["食"], strokes: 9, card: true },
	source: { title: "user", kanji: "auto" },
};

describe("parseDraft", () => {
	it("accepts a matching v1 draft, also after JSON round-trip", () => {
		expect(parseDraft(JSON.parse(JSON.stringify(valid)), { specId: "vocab", mode: "create" })).toEqual(valid);
	});

	it("matches the target path of edit drafts", () => {
		const draft: FormDraft = { ...valid, mode: "edit", targetPath: "V/x.md" };
		expect(parseDraft(draft, { specId: "vocab", mode: "edit", targetPath: "V/x.md" })).toEqual(draft);
		expect(parseDraft(draft, { specId: "vocab", mode: "edit", targetPath: "V/y.md" })).toBeNull();
		expect(parseDraft(draft, { specId: "vocab", mode: "edit" })).toBeNull();
	});

	it.each<[string, unknown]>([
		["null", null],
		["a string", "draft"],
		["an array", []],
		["a newer version", { ...valid, v: 2 }],
		["another kind", { ...valid, specId: "kanji" }],
		["another mode", { ...valid, mode: "edit" }],
		["an unexpected target", { ...valid, targetPath: "V/x.md" }],
		["missing values", { ...valid, values: undefined }],
		["a bad provenance", { ...valid, source: { a: "magic" } }],
		["missing source", { ...valid, source: undefined }],
		["a bad value", { ...valid, values: { a: { nested: true } } }],
		["a null value", { ...valid, values: { a: null } }],
		["a bad list value", { ...valid, values: { a: [1] } }],
		["a bad context", { ...valid, context: null }],
		["a bad book path", { ...valid, context: { bookPath: 1 } }],
		["a bad chapter path", { ...valid, context: { chapterPath: false } }],
	])("rejects %s", (_, raw) => {
		expect(parseDraft(raw, { specId: "vocab", mode: "create" })).toBeNull();
	});
});
