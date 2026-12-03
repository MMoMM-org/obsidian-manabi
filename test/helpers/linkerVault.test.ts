import { describe, expect, it } from "vitest";
import type { LinkKind } from "../../src/core/linker/trie";
import { makeLinkerNotes, prng } from "../perf/linkerVault";

/** Owners per key across all generated notes. */
function ownersByKey(notes: ReturnType<typeof makeLinkerNotes>): Map<string, { path: string; kind: LinkKind }[]> {
	const owners = new Map<string, { path: string; kind: LinkKind }[]>();
	for (const note of notes) {
		for (const key of new Set(note.terms.map((term) => term.key))) {
			const list = owners.get(key) ?? [];
			list.push({ path: note.path, kind: note.kind });
			owners.set(key, list);
		}
	}
	return owners;
}

describe("makeLinkerNotes", () => {
	it("keeps the default vault single-kind with five keys per note", () => {
		const notes = makeLinkerNotes(prng(42), { keyCount: 10_000 });
		expect(notes).toHaveLength(2_000);
		expect(notes.every((note) => note.kind === "vocab" && note.terms.length === 5)).toBe(true);
	});

	it("generator with sharedShare 0.1 gives ~10 % keys with 2–3 owners of mixed kinds", () => {
		const notes = makeLinkerNotes(prng(42), { keyCount: 10_000, sharedShare: 0.1 });
		const owners = ownersByKey(notes);
		const shared = [...owners.values()].filter((list) => list.length > 1);

		expect(owners.size).toBe(10_000);
		expect(shared.length / owners.size).toBeGreaterThan(0.09);
		expect(shared.length / owners.size).toBeLessThan(0.11);
		expect(shared.every((list) => list.length <= 3)).toBe(true);
		expect(shared.some((list) => list.length === 2)).toBe(true);
		expect(shared.some((list) => list.length === 3)).toBe(true);
		expect(shared.every((list) => new Set(list.map((owner) => owner.kind)).size === list.length)).toBe(true);
	});
});
