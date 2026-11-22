/**
 * System keys a note kind derives from its own values (PRD AC-15.5; SDD
 * Implementation Examples / Frontmatter generation): kind tags, field tags,
 * field properties and contributed aliases. Keys that need the context or the
 * card format (context tags, `computed`, banners, card tag) are added by the
 * caller with `contextSystemKeys`. Also the values and the card line a written
 * note gets, and its review tags (`reviewSystemKeys`). Shared by TemplateStore,
 * NoteCreator, NoteEditor and the demo-vault build.
 */

import { buildCardLine, cardSeparator, type CardSeparators } from "../core/flashcard";
import { isEmptyValue } from "../core/form/store";
import { isReviewKind, reviewTags } from "../core/review";
import { PROP } from "../core/schema";
import type { Settings } from "../core/settings";
import { BASE_PROPERTY_RULES, type SystemKey } from "../core/template/engine";
import { WHOLE_NUMBER, oneLine } from "../core/text";
import type { ContextNote, FieldDef, Value } from "../core/types";
import { inheritedProps, inheritedTags } from "./context";
import { fieldAliases, splitVariants } from "./shared";
import type { NoteKind } from "./types";

/** Forms with one value are written as a scalar, several as a list (SDD Data Storage Changes). */
const SCALAR_WHEN_ONE = "forms_";

/** A field's property value: `multi` text becomes variants (forms: one variant as a scalar); empty → undefined. */
export function propertyValue(field: FieldDef, property: string, v: Value | undefined): Value | undefined {
	if (v === undefined || isEmptyValue(v)) return undefined;
	if (field.type !== "multi") return v;
	const variants = splitVariants(v);
	if (variants.length === 0) return undefined;
	return property.startsWith(SCALAR_WHEN_ONE) && variants.length === 1 ? variants[0] : variants;
}

/** Kind tags, field tags, field properties and contributed aliases; `tags` comes first. */
export function kindSystemKeys(kind: NoteKind, values: Readonly<Record<string, Value>>, root: string): SystemKey[] {
	const tags = [...kind.kindTags(values, root)];
	const keys: SystemKey[] = [];
	for (const field of kind.fields) {
		const v = values[field.id];
		if (field.out?.tag && v !== undefined) tags.push(...field.out.tag(v, root));
		const property = field.out?.property;
		const value = property === undefined ? undefined : propertyValue(field, property, v);
		if (property !== undefined && value !== undefined) keys.push({ key: property, value });
	}
	const aliases = fieldAliases(kind.fields, values);
	if (aliases.length > 0) keys.push({ key: PROP.aliases, value: aliases });
	return [{ key: PROP.tags, value: tags.filter((t) => t !== "") }, ...keys];
}

/** Form text of a number-ruled property (`next_chapter`, `chapter_no`, `strokes`) as a number; anything else unchanged. */
export function typedValue(key: string, v: Value): Value {
	if (BASE_PROPERTY_RULES[key]?.type !== "number" || typeof v !== "string" || !WHOLE_NUMBER.test(v.trim())) return v;
	return Number(v.trim());
}

/** The defined values, with number-ruled form text typed. */
export function definedValues(values: Readonly<Record<string, Value | undefined>>): Record<string, Value> {
	const out: Record<string, Value> = {};
	for (const [key, v] of Object.entries(values)) if (v !== undefined) out[key] = typedValue(key, v);
	return out;
}

/** Whether `key` is one of `autoKeys` (the template catalogue's list); `x*` stands for every key starting with `x`. */
export function isAutoKey(autoKeys: readonly string[], key: string): boolean {
	return autoKeys.some((k) => (k.endsWith("*") ? key.startsWith(k.slice(0, -1)) : k === key));
}

export interface ContextKeyInput {
	computed: Readonly<Record<string, Value>>;
	context: ContextNote | null;
	settings: Settings;
	/** `YYYY-MM-DD`. */
	created: string;
	/** Properties the template catalogue lists for this kind; other computed keys stay placeholders only. */
	autoKeys: readonly string[];
}

/** Context tags, `created`, computed properties and banners: the system keys render cannot derive itself (AC-15.5). */
export function contextSystemKeys(kind: NoteKind, input: ContextKeyInput): SystemKey[] {
	const keys: SystemKey[] = [
		{ key: PROP.tags, value: inheritedTags(kind, input.context, input.settings.tagRoot) },
		{ key: PROP.created, value: input.created },
	];
	for (const [key, value] of Object.entries(input.computed)) if (isAutoKey(input.autoKeys, key)) keys.push({ key, value });
	for (const [key, value] of Object.entries(inheritedProps(kind, input.context, input.settings))) keys.push({ key, value });
	return keys;
}

/**
 * The review `tags` key (spec 002 RV-1.1, RV-1.2, RV-1.3, RV-1.6): derived
 * from the `tags` of `keys` (the kind and context tags a note is written with),
 * while reviews and the kind are on and a review root exists (`rootTag` null:
 * none). The engine merges and deduplicates it.
 */
export function reviewSystemKeys(kind: NoteKind, keys: readonly SystemKey[], settings: Settings, rootTag: string | null): SystemKey[] {
	const { reviews, tagRoot } = settings;
	if (rootTag === null || !reviews.enabled || !isReviewKind(kind.id) || !reviews.kinds[kind.id]) return [];
	const tags = keys.flatMap(({ key, value }) => (key === PROP.tags && Array.isArray(value) ? value : []));
	const review = reviewTags(tags, kind.id, rootTag, tagRoot);
	return review.length === 0 ? [] : [{ key: PROP.tags, value: review }];
}

/**
 * `<front><separator><back>` with the given separators and the direction
 * setting (AC-9.1, AC-9.2); "" without a card, and "" while the back is
 * empty: no card line is written until there is a meaning (AC-9.5).
 */
export function cardLine(kind: NoteKind, values: Readonly<Record<string, Value | undefined>>, settings: Settings, separators: CardSeparators): string {
	const card = kind.flashcard?.(values, settings) ?? null;
	if (card === null || oneLine(card.front) === "" || oneLine(card.back) === "") return "";
	return buildCardLine(card, cardSeparator(settings.flashcards.direction, separators));
}
