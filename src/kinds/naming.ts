/**
 * Title-based filename and name duplicate key, shared by the grammar,
 * collection and own-note kinds (T3.4). Candidate for `shared.ts` once the
 * parallel Phase 3 kind tasks are merged.
 */

import type { DupKey, KindId, Value } from "../core/types";
import { TITLE_FIELD } from "./shared";

type Values = Record<string, Value | undefined>;

/** The trimmed title, "" when missing; the filename of title-named kinds. */
export function titleOf(v: Values): string {
	const title = v[TITLE_FIELD];
	return typeof title === "string" ? title.trim() : "";
}

/** One type-wide name key, none for an empty title. */
export function nameDuplicate(v: Values, kind: KindId): DupKey[] {
	const value = titleOf(v);
	return value === "" ? [] : [{ space: "name", value, kinds: [kind] }];
}
