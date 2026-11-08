/**
 * Grammar kind (PRD AC-5.1; SDD Data Storage Changes, grammar row): title and
 * description, optional `pattern` and `jlpt` under More; tagged `R/grammar`
 * and `linker-include` (AC-10.7). Field order follows the mockup.
 */

import { JLPT_LEVELS, LINKER_INCLUDE_TAG, PROP, kindTag } from "../core/schema";
import type { Settings } from "../core/settings";
import type { FieldBase, FieldDef } from "../core/types";
import { nameDuplicate, titleOf } from "./naming";
import { descriptionField, titleField } from "./shared";
import type { NoteKind } from "./types";

const BOTH_MODES: FieldBase["modes"] = ["create", "edit"];

function patternField(): FieldDef {
	return {
		id: PROP.pattern,
		label: "Pattern",
		help: "e.g. Vて + いる",
		type: "text",
		modes: BOTH_MODES,
		group: "advanced",
		out: { property: PROP.pattern, placeholder: PROP.pattern, omitWhenEmpty: true },
	};
}

function jlptField(): FieldDef {
	return {
		id: PROP.jlpt,
		label: "JLPT",
		type: "segmented",
		options: JLPT_LEVELS.map((level) => ({ value: level, label: level })),
		modes: BOTH_MODES,
		group: "advanced",
		out: { property: PROP.jlpt, placeholder: PROP.jlpt, omitWhenEmpty: true },
	};
}

export function grammarKind(settings: Settings): NoteKind {
	return {
		id: "grammar",
		label: "Grammar",
		icon: "spell-check",
		fields: [titleField(), descriptionField(settings), patternField(), jlptField()],
		kindTags: (_v, root) => [kindTag(root, "grammar"), LINKER_INCLUDE_TAG],
		folder: { role: "grammar" },
		filename: titleOf,
		context: { inherit: true },
		duplicate: (v) => nameDuplicate(v, "grammar"),
	};
}
