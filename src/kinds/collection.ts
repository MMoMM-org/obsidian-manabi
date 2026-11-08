/**
 * Collection kind (PRD AC-5.2; SDD Data Storage Changes, collection row):
 * `collection_code` is suggested from the title and must match
 * `COLLECTION_CODE_PATTERN` and be unique; both problems show at the field.
 * The suggestion ignores existing codes on purpose, so a taken code is
 * reported instead of silently renamed (mockup "Collection code taken").
 */

import { COLLECTION_CODE_PATTERN, suggestCollectionCode } from "../core/codes";
import { PROP, collectionTag, kindTag } from "../core/schema";
import type { Settings } from "../core/settings";
import { nk } from "../core/text";
import type { DupKey, FieldDef, FormState, IndexReader, NoteSummary, Problem, Value } from "../core/types";
import { nameDuplicate, titleOf } from "./naming";
import { TITLE_FIELD, descriptionField, titleField } from "./shared";
import type { NoteKind } from "./types";

type Values = Record<string, Value | undefined>;

const CODE = PROP.collectionCode;
const PATTERN_HINT = "Use lowercase letters, digits and hyphens.";

function codeOf(v: Values): string {
	const code = v[CODE];
	return typeof code === "string" ? code.trim() : "";
}

function storedCode(note: NoteSummary): string | null {
	const code = note.props[CODE];
	return typeof code === "string" ? code : null;
}

/** The collection already using `code`, compared by `nk` keys. */
function ownerOf(code: string, ix: IndexReader): NoteSummary | undefined {
	const key = nk(code);
	return ix.byKind("collection").find((n) => {
		const stored = storedCode(n);
		return stored !== null && nk(stored) === key;
	});
}

/**
 * Pattern first, then uniqueness. Duplicates count only in create mode and
 * once the index is ready; edit mode checks the pattern only (the note's own
 * code is not a duplicate).
 */
function validateCode(v: Value | undefined, s: FormState, ix: IndexReader): Problem | null {
	const code = String(v);
	if (!COLLECTION_CODE_PATTERN.test(code)) {
		return { code: "collection-code-pattern", message: PATTERN_HINT, severity: "error" };
	}
	const owner = s.mode === "create" && ix.state === "ready" ? ownerOf(code, ix) : undefined;
	if (owner === undefined) return null;
	return {
		code: "collection-code-duplicate",
		message: `The code “${code}” is already used by “${owner.title}”. ${PATTERN_HINT}`,
		severity: "error",
	};
}

function codeField(): FieldDef {
	return {
		id: CODE,
		label: "Code",
		help: "Lowercase letters, digits and hyphens; used in the collection tag.",
		type: "text",
		modes: ["create", "edit"],
		group: "main",
		required: () => true,
		validate: validateCode,
		derive: {
			deps: [TITLE_FIELD],
			sync: (s) => {
				const title = titleOf(s.values);
				return title === "" ? undefined : suggestCollectionCode(title, []);
			},
		},
		out: { property: CODE, placeholder: CODE },
	};
}

function duplicates(v: Values): DupKey[] {
	const code = codeOf(v);
	const byCode: DupKey[] = code === "" ? [] : [{ space: "collectionCode", value: code, kinds: ["collection"] }];
	return [...nameDuplicate(v, "collection"), ...byCode];
}

export function collectionKind(settings: Settings): NoteKind {
	return {
		id: "collection",
		label: "Collection",
		icon: "library",
		fields: [titleField(), codeField(), descriptionField(settings)],
		kindTags: (v, root) => {
			const code = codeOf(v);
			return code === "" ? [kindTag(root, "collection")] : [kindTag(root, "collection"), collectionTag(root, code)];
		},
		folder: { role: "collections" },
		filename: titleOf,
		context: { inherit: true },
		duplicate: duplicates,
	};
}
