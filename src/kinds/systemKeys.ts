/**
 * System keys a note kind derives from its own values (PRD AC-15.5; SDD
 * Implementation Examples / Frontmatter generation): kind tags, field tags,
 * field properties and contributed aliases. Keys that need the context or the
 * card format (context tags, `computed`, banners, card tag) are added by the
 * caller. Shared by TemplateStore and NoteCreator.
 */

import { isEmptyValue } from "../core/form/store";
import { PROP } from "../core/schema";
import type { SystemKey } from "../core/template/engine";
import type { FieldDef, Value } from "../core/types";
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
