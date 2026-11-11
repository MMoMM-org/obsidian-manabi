/**
 * Context inheritance (PRD AC-2.7, AC-6.7; SDD "Data Storage Changes"): a note
 * created from a book or chapter gets the context tags and pre-filled codes;
 * chapters and exercises copy the context's banner properties.
 */

import { PROP, bookTag, chapterTag } from "../core/schema";
import type { Settings } from "../core/settings";
import type { ContextNote, Value } from "../core/types";
import type { NoteKind } from "./types";

/** `R/book/<code>`, plus `R/chapter/<code>` for a chapter context. */
export function contextTags(ctx: ContextNote | null, root: string): string[] {
	if (ctx === null) return [];
	const tags = [bookTag(root, ctx.bookCode)];
	if (ctx.chapterCode) tags.push(chapterTag(root, ctx.chapterCode));
	return tags;
}

export function inheritedTags(kind: Pick<NoteKind, "context">, ctx: ContextNote | null, root: string): string[] {
	return kind.context.inherit ? contextTags(ctx, root) : [];
}

/** Codes of the locked context, as entered; the form keeps only keys it has fields for. */
export function contextPrefill(ctx: ContextNote | null): Record<string, Value> {
	if (ctx === null) return {};
	const values: Record<string, Value> = { [PROP.bookCode]: ctx.bookCode };
	if (ctx.chapterCode) values[PROP.chapterCode] = ctx.chapterCode;
	return values;
}

function asValue(v: unknown): Value | undefined {
	if (typeof v === "string" || typeof v === "number" || typeof v === "boolean") return v;
	if (Array.isArray(v) && v.every((x) => typeof x === "string")) return [...v];
	return undefined;
}

/** Every property whose name starts with one of `prefixes` (case-sensitive; empty prefixes ignored). */
export function bannerCopy(props: Readonly<Record<string, unknown>>, prefixes: readonly string[]): Record<string, Value> {
	const usable = prefixes.filter((p) => p !== "");
	const out: Record<string, Value> = {};
	for (const [key, raw] of Object.entries(props)) {
		if (!usable.some((p) => key.startsWith(p))) continue;
		const value = asValue(raw);
		if (value !== undefined) out[key] = value;
	}
	return out;
}

/** Banner properties copied from the context when the kind asks for it. */
export function inheritedProps(
	kind: Pick<NoteKind, "context">,
	ctx: ContextNote | null,
	settings: Pick<Settings, "copyBookProperties">,
): Record<string, Value> {
	if (ctx === null || kind.context.copyBookProperties !== true) return {};
	return bannerCopy(ctx.props, settings.copyBookProperties);
}
