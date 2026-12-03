/**
 * Synthetic link-term vault for the linker perf budgets (test/perf/linker.test.ts).
 * Sanity-checked by test/helpers/linkerVault.test.ts, which `npm test` runs.
 */

import { LINK_KIND_IDS, type LinkTerm, type NoteTerms } from "../../src/core/linker/trie";

export const KEY_COUNT = 100_000;
export const KEYS_PER_NOTE = 5;

/** Deterministic PRNG (mulberry32) so every run measures the same vault. */
export function prng(seed: number): () => number {
	let a = seed;
	return () => {
		a = (a + 0x6d2b79f5) | 0;
		let t = Math.imul(a ^ (a >>> 15), 1 | a);
		t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
		return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
	};
}

/** 2,000 common CJK ideographs plus hiragana: a realistic Japanese key alphabet. */
const ALPHABET = [
	...Array.from({ length: 2000 }, (_, i) => String.fromCharCode(0x4e00 + i * 3)),
	...Array.from({ length: 83 }, (_, i) => String.fromCharCode(0x3041 + i)),
];

export function word(rand: () => number, min: number, max: number): string {
	const length = min + Math.floor(rand() * (max - min + 1));
	let out = "";
	for (let i = 0; i < length; i++) out += ALPHABET[Math.floor(rand() * ALPHABET.length)];
	return out;
}

export interface LinkerVaultOptions {
	/** Distinct keys in the vault (`KEYS_PER_NOTE` per note); default `KEY_COUNT`. */
	keyCount?: number;
	/**
	 * Share of keys owned by 2–3 notes of mixed kinds (0–1); default 0: the
	 * spec 001 vault, all vocab, random key collisions left as they fall.
	 * Above 0 the generated keys are unique first, notes rotate through the
	 * kinds, and each picked key is added as an alias to 1–2 notes of the
	 * other kinds.
	 */
	sharedShare?: number;
}

export function makeLinkerNotes(rand: () => number, options: LinkerVaultOptions = {}): NoteTerms[] {
	const noteCount = Math.floor((options.keyCount ?? KEY_COUNT) / KEYS_PER_NOTE);
	const sharedShare = options.sharedShare ?? 0;
	if (sharedShare <= 0) return makeSingleKindNotes(rand, noteCount);

	const used = new Set<string>();
	const uniqueWord = (prefix: string, min: number, max: number): string => {
		for (;;) {
			const key = prefix + word(rand, min, max);
			if (used.has(key)) continue;
			used.add(key);
			return key;
		}
	};
	const termsByNote = Array.from({ length: noteCount }, (): LinkTerm[] => {
		const title = uniqueWord("", 1, 4);
		const terms: LinkTerm[] = [{ key: title, source: "title" }];
		for (let k = 1; k < KEYS_PER_NOTE; k++) terms.push({ key: uniqueWord(title, 1, 3), source: "alias" });
		return terms;
	});

	// Groups of three consecutive notes hold one note of each kind; extra
	// owners come from one random group, with the kinds the note lacks.
	const kindCount = LINK_KIND_IDS.length;
	const groups = Math.floor(noteCount / kindCount);
	termsByNote.forEach((terms, n) => {
		// Only the note's own keys: aliases added by this pass stay unshared.
		for (let k = 0; k < KEYS_PER_NOTE; k++) {
			if (rand() >= sharedShare) continue;
			const extraOwners = rand() < 0.5 ? 1 : 2;
			const group = kindCount * Math.floor(rand() * groups);
			for (let e = 1; e <= extraOwners; e++) {
				termsByNote[group + ((n + e) % kindCount)]!.push({ key: terms[k]!.key, source: "alias" });
			}
		}
	});
	return termsByNote.map((terms, n) => ({ path: `Vocab/${n}.md`, kind: LINK_KIND_IDS[n % kindCount]!, terms }));
}

function makeSingleKindNotes(rand: () => number, noteCount: number): NoteTerms[] {
	return Array.from({ length: noteCount }, (_, n) => {
		const title = word(rand, 1, 4);
		const terms: LinkTerm[] = [{ key: title, source: "title" }];
		for (let k = 1; k < KEYS_PER_NOTE; k++) terms.push({ key: title + word(rand, 1, 3), source: "alias" });
		return { path: `Vocab/${n}.md`, kind: "vocab", terms };
	});
}
