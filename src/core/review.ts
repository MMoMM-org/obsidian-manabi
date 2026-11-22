/**
 * Review tag rule (spec 002 SDD Application Data Models, ADR-4): which tags a
 * note carries for Spaced Repetition review, derived from its Manabi tags.
 * Pure: no Obsidian import.
 */

import { nfc, tagKey } from "./text";
import type { KindId } from "./types";

/** Kinds whose notes are reviewed; every other kind gets no review tags (RV-1.3). */
export const REVIEW_KINDS = ["vocab", "kanji", "grammar", "note"] as const satisfies readonly KindId[];

export type ReviewKind = (typeof REVIEW_KINDS)[number];

/**
 * The review root in use: Spaced Repetition's own tag, or Manabi's setting
 * when that collides. `tag: null` (reason `no-root`) means no valid root
 * exists, not even the default: callers write no review tags.
 */
export type ReviewRoot =
	| { tag: string; source: "sr" | "manabi"; reason?: "sr-collides" }
	| { tag: null; source: "manabi"; reason: "no-root" };

export type ReviewTagResult =
	| { ok: true; value: string }
	| { ok: false; reason: "empty" | "whitespace" | "hash" | "slash-edge" | "tag-root" };

/** A tag as written, without one leading `#` and surrounding space, NFC. */
function bareTag(tag: string): string {
	const trimmed = nfc(tag).trim();
	return trimmed.startsWith("#") ? trimmed.slice(1) : trimmed;
}

/** Whether notes of `kind` can carry review tags. */
export function isReviewKind(kind: KindId): kind is ReviewKind {
	return (REVIEW_KINDS as readonly KindId[]).includes(kind);
}

/** Whether `key` is `prefixKey` itself or lies below it (segment boundary). */
function isAtOrUnder(key: string, prefixKey: string): boolean {
	return key === prefixKey || key.startsWith(`${prefixKey}/`);
}

/**
 * Review tags for a note (RV-1.1, RV-1.3, RV-1.4, RV-1.6): the first
 * `<tagRoot>/<kind>[/...]` tag becomes `<root>/<kind>[/...]`, every
 * `<tagRoot>/chapter/<code>` becomes `<root>/chapter/<code>`. Book and foreign
 * tags are ignored. Deduplicated by `tagKey`; kind tag first, chapters in input order.
 */
export function reviewTags(tags: readonly string[], kind: KindId, root: string, tagRoot: string): string[] {
	if (!isReviewKind(kind)) return [];
	const rootSegments = bareTag(tagRoot).split("/").length;
	const kindKey = tagKey(`${tagRoot}/${kind}`);
	const chapterPrefixKey = tagKey(`${tagRoot}/chapter/`);
	const bare = tags.map(bareTag);

	const kindTag = bare.find((t) => isAtOrUnder(tagKey(t), kindKey));
	const chapterTags = bare.filter((t) => {
		const key = tagKey(t);
		return key.startsWith(chapterPrefixKey) && key.length > chapterPrefixKey.length;
	});

	const result: string[] = [];
	const seen = new Set<string>();
	for (const tag of kindTag === undefined ? chapterTags : [kindTag, ...chapterTags]) {
		const review = `${root}/${tag.split("/").slice(rootSegments).join("/")}`;
		const key = tagKey(review);
		if (seen.has(key)) continue;
		seen.add(key);
		result.push(review);
	}
	return result;
}

/** Tags equal to `root` or below `root/` (by `tagKey`), as written. */
export function reviewTagsIn(tags: readonly string[], root: string): string[] {
	const rootKey = tagKey(root);
	return tags.filter((t) => isAtOrUnder(tagKey(t), rootKey));
}

/**
 * A review root typed in settings (RV-2.4). Inner `/` is allowed, an empty
 * segment (leading, trailing or `a//b`) is `slash-edge`; a value equal
 * to `tagRoot` or under `<tagRoot>/` is rejected as `tag-root`, since its review
 * tags would read as Manabi classification tags (ADR-4).
 */
export function validateReviewTag(input: string, tagRoot: string): ReviewTagResult {
	const value = nfc(input);
	if (value === "") return { ok: false, reason: "empty" };
	if (/\s/.test(value)) return { ok: false, reason: "whitespace" };
	if (value.includes("#")) return { ok: false, reason: "hash" };
	if (value.split("/").includes("")) return { ok: false, reason: "slash-edge" };
	if (isAtOrUnder(tagKey(value), tagKey(tagRoot))) return { ok: false, reason: "tag-root" };
	return { ok: true, value };
}
