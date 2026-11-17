/**
 * Contributed aliases (PRD Feature 10, AC-10.8; SDD Data Storage Changes).
 * Manabi contributes `reading` (when it differs from the title), `kanji_form`
 * values and all `forms_*` values to `aliases`; hand-written aliases are kept.
 * Values compare and are written as NFC (ADR-3).
 */

import type { Value } from "./types";
import { nfc } from "./text";

/** Trimmed NFC strings of `values` in order (lists flattened), without the title and without duplicates. */
export function contributedAliases(title: string, values: readonly (Value | undefined)[]): string[] {
	const titleKey = nfc(title.trim());
	const candidates = values.flatMap((v) => (typeof v === "string" ? [v] : Array.isArray(v) ? v : []));
	const cleaned = candidates.map((s) => nfc(s.trim())).filter((s) => s !== "" && s !== titleKey);
	return dedupe(cleaned);
}

/** `(current − oldContributed) ∪ newContributed`, NFC-deduplicated; kept entries stay in place, new ones are appended. */
export function mergeAliases(
	current: readonly string[],
	oldContributed: readonly string[],
	newContributed: readonly string[],
): string[] {
	const stale = new Set(oldContributed.map(nfc));
	for (const alias of newContributed) stale.delete(nfc(alias));
	const kept = current.map(nfc).filter((alias) => !stale.has(alias));
	return dedupe([...kept, ...newContributed.map(nfc)]);
}

function dedupe(list: readonly string[]): string[] {
	return [...new Set(list)];
}
