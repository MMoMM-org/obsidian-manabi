/**
 * Word type rules for link colours (spec 006, SDD Internal API Changes,
 * ADR-5): which word type a link's targets agree on, and whether it is
 * coloured. Pure; no Obsidian imports.
 */

import { VOCAB_TYPES, vocabTag } from "../schema";
import { tagKey } from "../text";
import type { VocabType } from "../types";
import type { LinkTarget } from "./trie";

/** The vocab types that carry a colour: every type except "other". */
export type WordType = Exclude<VocabType, "other">;

export const WORD_TYPES: readonly WordType[] = ["verb", "noun", "adjective", "adverb"];

interface WordTypeStyle {
	readonly enabled: boolean;
	readonly color: string | null;
}

/** Word type display settings (mirrors `Settings.linker.wordTypes`, read-only). */
export type WordTypeDisplay = { readonly enabled: boolean } & { readonly [T in WordType]: WordTypeStyle };

/** A link target with its word type: the vocab type for vocab, null for kanji and grammar. */
export interface TypedTarget extends LinkTarget {
	readonly wordType: VocabType | null;
}

/**
 * The vocab type of exactly one `<root>/vocab/<type>` tag, key-matched like
 * `vocabTypeOf`; null when there is none or several different ones (ADR-5).
 */
export function strictVocabType(tags: readonly string[], root: string): VocabType | null {
	const keys = new Set(tags.map(tagKey));
	const [first = null, ...rest] = VOCAB_TYPES.filter((type) => keys.has(tagKey(vocabTag(root, type))));
	return rest.length === 0 ? first : null;
}

/** Attach word types; the resolver is asked for vocab targets only. */
export function typedTargets(
	targets: readonly LinkTarget[],
	wordTypeOf: (path: string) => VocabType | null,
): TypedTarget[] {
	return targets.map((target) => ({ ...target, wordType: target.kind === "vocab" ? wordTypeOf(target.path) : null }));
}

/** Same master switch, and the same switch and colour for every word type. */
export function sameWordTypeDisplay(a: WordTypeDisplay, b: WordTypeDisplay): boolean {
	return a.enabled === b.enabled && WORD_TYPES.every((type) => a[type].enabled === b[type].enabled && a[type].color === b[type].color);
}

export function isColourable(type: VocabType | null): type is WordType {
	return type !== null && type !== "other";
}

/**
 * The one colourable type all typed targets share (PRD rules 1–4): targets
 * without a colourable type are ignored; none or a disagreement → null.
 */
export function agreedWordType(targets: readonly TypedTarget[]): WordType | null {
	let agreed: WordType | null = null;
	for (const { wordType } of targets) {
		if (!isColourable(wordType)) continue;
		if (agreed === null) agreed = wordType;
		else if (agreed !== wordType) return null;
	}
	return agreed;
}

/** The agreed type when colours and that type are on; disabled types still take part in agreeing. */
export function colouredWordType(targets: readonly TypedTarget[], display: WordTypeDisplay): WordType | null {
	if (!display.enabled) return null;
	const type = agreedWordType(targets);
	return type !== null && display[type].enabled ? type : null;
}
