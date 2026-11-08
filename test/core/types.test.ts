/**
 * Shared types (SDD Internal API Changes): `core/types.ts` is the single home
 * of the field, form, index and plan types and never depends on `kinds/`.
 */

import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, expectTypeOf, it } from "vitest";
import type {
	CreatePlan,
	FieldDef,
	FormState,
	IndexChange,
	IndexReader,
	KindId,
	NoteSummary,
	Provenance,
	Value,
} from "../../src/core/types";

const CORE_DIR = path.resolve(__dirname, "../../src/core");

function importsOf(file: string): string[] {
	const source = readFileSync(path.join(CORE_DIR, file), "utf8");
	return [...source.matchAll(/^\s*(?:import|export)[^"']*?from\s+["']([^"']+)["']/gm)].map((m) => m[1] ?? "");
}

describe("core/types.ts", () => {
	it("imports nothing from kinds/ or obsidian", () => {
		const imports = importsOf("types.ts");
		expect(imports.filter((spec) => spec.includes("kinds") || spec.startsWith("obsidian"))).toEqual([]);
	});

	it.each(readdirSync(CORE_DIR).filter((f) => f.endsWith(".ts")))("%s does not import kinds/", (file) => {
		expect(importsOf(file).filter((spec) => spec.includes("kinds"))).toEqual([]);
	});

	it("types a form state with values, provenance and facts", () => {
		const state: FormState = {
			mode: "create",
			values: { title: "食べる", kanji_form: ["食べる"], strokes: 9, flashcard: true },
			source: { title: "user", romaji: "auto" },
			context: null,
			facts: { hasKanji: true },
		};
		expectTypeOf(state.values.title).toEqualTypeOf<Value | undefined>();
		expectTypeOf<Provenance>().toEqualTypeOf<"empty" | "auto" | "user">();
		expect(state.mode).toBe("create");
	});

	it("types field definitions as a discriminated union", () => {
		const field: FieldDef = {
			id: "verb_class",
			label: "Verb class",
			modes: ["create", "edit"],
			group: "main",
			type: "segmented",
			options: [{ value: "godan", label: "Godan (u-verb)" }],
			remember: "lastVocabType",
		};
		expect(field.type).toBe("segmented");
	});

	it("types index summaries, changes and create plans", () => {
		const note: NoteSummary = {
			path: "a.md",
			kind: "vocab",
			title: "a",
			mtime: 0,
			handsoff: false,
			tags: [],
			aliases: [],
			props: {},
		};
		const change: IndexChange = {
			added: [note],
			removed: [],
			changed: [{ old: note, new: note, dirty: new Set(["tags"]) }],
		};
		const plan: CreatePlan = {
			folders: ["a"],
			files: [{ path: "a/b.md", content: "", role: "primary" }],
			patches: [],
			warnings: [],
		};
		expectTypeOf<IndexReader>().toHaveProperty("findByName");
		expectTypeOf<IndexReader>().not.toHaveProperty("subscribe");
		expectTypeOf<NoteSummary["kind"]>().toEqualTypeOf<KindId | null>();
		expect(change.changed[0]?.dirty.has("tags")).toBe(true);
		expect(plan.files[0]?.role).toBe("primary");
	});
});
