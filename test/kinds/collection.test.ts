/** Collection kind (PRD AC-5.2; SDD Data Storage Changes, collection row). */

import { describe, expect, it } from "vitest";
import { createFormStore } from "../../src/core/form/store";
import { PROP, collectionTag, kindTag } from "../../src/core/schema";
import type { FormMode, IndexReader, KindId, NoteSummary, Value } from "../../src/core/types";
import { collectionKind } from "../../src/kinds/collection";
import { TITLE_FIELD } from "../../src/kinds/shared";
import { emptyIndex, manualClock, portsFor, settingsWith } from "./fixtures";

const settings = settingsWith();
const CODE = PROP.collectionCode;

function summary(title: string, props: Record<string, unknown>, kind: KindId = "collection"): NoteSummary {
	return { path: `C/${title}.md`, kind, title, mtime: 0, handsoff: false, tags: [], aliases: [], props };
}

function indexOf(notes: NoteSummary[], state: IndexReader["state"] = "ready"): IndexReader {
	return { ...emptyIndex, state, byKind: (k) => notes.filter((n) => n.kind === k) };
}

const withTime = indexOf([summary("Time", { [CODE]: "time" }), summary("Food", { [CODE]: "Food-1" })]);

function storeOf(opts: { mode?: FormMode; index?: IndexReader; values?: Record<string, Value | undefined> } = {}) {
	const { schedule } = manualClock();
	return createFormStore({
		mode: opts.mode ?? "create",
		fields: collectionKind(settings).fields,
		settings,
		ports: portsFor(settings),
		index: opts.index ?? indexOf([]),
		schedule,
		values: opts.values,
	});
}

describe("collectionKind", () => {
	it("AC-5.2 has title, code and description in the main group, in mockup order", () => {
		expect(collectionKind(settings).fields.map((f) => [f.id, f.group, f.label])).toEqual([
			[TITLE_FIELD, "main", "Title"],
			[CODE, "main", "Code"],
			[PROP.description, "main", "Description"],
		]);
	});

	it("AC-5.2 suggests the code from the title as an automatic value", () => {
		const store = storeOf();
		store.set(TITLE_FIELD, "Time expressions");
		expect(store.state().values[CODE]).toBe("time-expressions");
		expect(store.flags(CODE).source).toBe("auto");
		store.set(TITLE_FIELD, "Café Menü");
		expect(store.state().values[CODE]).toBe("cafe-menu");
	});

	it("AC-5.2 leaves the code empty while the title is empty, and required", () => {
		const store = storeOf();
		expect(store.state().values[CODE]).toBeUndefined();
		expect(store.flags(CODE).required).toBe(true);
		store.set(TITLE_FIELD, "Food");
		store.set(TITLE_FIELD, "  ");
		expect(store.state().values[CODE]).toBeUndefined();
	});

	it("AC-5.2 never replaces a typed code", () => {
		const store = storeOf();
		store.set(CODE, "mine");
		store.set(TITLE_FIELD, "Time expressions");
		expect(store.state().values[CODE]).toBe("mine");
	});

	it.each([["Time"], ["time expressions"], ["zeit_wörter"], ["時間"]])(
		"AC-5.2 rejects code %j that is not lowercase letters, digits and hyphens",
		(code) => {
			const store = storeOf();
			store.set(TITLE_FIELD, "Time");
			store.set(CODE, code);
			expect(store.errors()[CODE]).toEqual({
				code: "collection-code-pattern",
				message: "Use lowercase letters, digits and hyphens.",
				severity: "error",
			});
			expect(store.canSubmit()).toBe(false);
		},
	);

	it.each([["time-1"], ["n5"], ["a-b-c"], ["-"]])("AC-5.2 accepts code %j", (code) => {
		const store = storeOf({ index: withTime });
		store.set(TITLE_FIELD, "Anything");
		store.set(CODE, code);
		expect(store.errors()[CODE]).toBeUndefined();
		expect(store.canSubmit()).toBe(true);
	});

	it("AC-5.2 shows a duplicate code at the field, naming the collection that uses it", () => {
		const store = storeOf({ index: withTime });
		store.set(TITLE_FIELD, "Time");
		expect(store.state().values[CODE]).toBe("time");
		expect(store.errors()[CODE]).toEqual({
			code: "collection-code-duplicate",
			message: "The code “time” is already used by “Time”. Use lowercase letters, digits and hyphens.",
			severity: "error",
		});
		expect(store.canSubmit()).toBe(false);
	});

	it("AC-5.2 compares codes case-insensitively against stored codes kept as entered", () => {
		const store = storeOf({ index: withTime });
		store.set(TITLE_FIELD, "x");
		store.set(CODE, "food-1");
		expect(store.errors()[CODE]?.message).toContain("“Food”");
	});

	it("ignores codes of other kinds and notes without a string code", () => {
		const ix = indexOf([summary("Time", { [CODE]: "time" }, "grammar"), summary("Odd", { [CODE]: 7 }), summary("None", {})]);
		const store = storeOf({ index: ix });
		store.set(TITLE_FIELD, "Time");
		store.set(CODE, "7");
		expect(store.errors()[CODE]).toBeUndefined();
		store.set(CODE, "time");
		expect(store.errors()[CODE]).toBeUndefined();
	});

	it("reports no duplicate while the index is still building", () => {
		const store = storeOf({ index: indexOf([summary("Time", { [CODE]: "time" })], "building") });
		store.set(TITLE_FIELD, "Time");
		expect(store.errors()[CODE]).toBeUndefined();
	});

	it("checks only the pattern in edit mode, where the note's own code is not a duplicate", () => {
		const store = storeOf({ mode: "edit", index: withTime, values: { [TITLE_FIELD]: "Time", [CODE]: "time" } });
		expect(store.errors()[CODE]).toBeUndefined();
		store.set(CODE, "Time");
		expect(store.errors()[CODE]?.code).toBe("collection-code-pattern");
	});

	it("AC-5.2 tags R/collection and its own R/collection/<code>, lowercased", () => {
		const kind = collectionKind(settings);
		expect(kind.kindTags({ [CODE]: "time" }, "manabi")).toEqual([kindTag("manabi", "collection"), collectionTag("manabi", "time")]);
		expect(kind.kindTags({ [CODE]: "Time" }, "jp")).toEqual(["jp/collection", "jp/collection/time"]);
		expect(kind.kindTags({ [CODE]: " " }, "manabi")).toEqual(["manabi/collection"]);
		expect(kind.kindTags({}, "manabi")).toEqual(["manabi/collection"]);
	});

	it("maps the code to collection_code", () => {
		const field = collectionKind(settings).fields.find((f) => f.id === CODE);
		expect(field?.out).toEqual({ property: CODE, placeholder: CODE });
		expect(field?.type).toBe("text");
		expect(field?.help).toBe("Lowercase letters, digits and hyphens; used in the collection tag.");
	});

	it("is saved in the collections folder, inherits context and has name and code duplicate keys", () => {
		const kind = collectionKind(settings);
		expect(kind).toMatchObject({ id: "collection", label: "Collection", folder: { role: "collections" }, context: { inherit: true } });
		expect(kind.icon).not.toBe("");
		expect(kind.filename({ [TITLE_FIELD]: "Time expressions" })).toBe("Time expressions");
		expect(kind.filename({})).toBe("");
		expect(kind.duplicate({ [TITLE_FIELD]: "Time", [CODE]: "time" })).toEqual([
			{ space: "name", value: "Time", kinds: ["collection"] },
			{ space: "collectionCode", value: "time", kinds: ["collection"] },
		]);
		expect(kind.duplicate({})).toEqual([]);
	});
});
