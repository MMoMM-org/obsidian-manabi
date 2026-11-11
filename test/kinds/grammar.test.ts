/** Grammar kind (PRD AC-5.1; SDD Data Storage Changes, grammar row). */

import { describe, expect, it } from "vitest";
import { createFormStore } from "../../src/core/form/store";
import { JLPT_LEVELS, LINKER_INCLUDE_TAG, PROP, kindTag } from "../../src/core/schema";
import type { Settings } from "../../src/core/settings";
import type { FieldDef, FormMode, Value } from "../../src/core/types";
import { grammarKind } from "../../src/kinds/grammar";
import { TITLE_FIELD } from "../../src/kinds/shared";
import { emptyIndex, manualClock, portsFor, settingsWith } from "./fixtures";

const settings = settingsWith();

function storeOf(s: Settings, opts: { mode?: FormMode; values?: Record<string, Value | undefined> } = {}) {
	const { schedule } = manualClock();
	return createFormStore({
		mode: opts.mode ?? "create",
		fields: grammarKind(s).fields,
		settings: s,
		ports: portsFor(s),
		index: emptyIndex,
		schedule,
		values: opts.values,
	});
}

function fieldOf(id: string): FieldDef {
	const f = grammarKind(settings).fields.find((x) => x.id === id);
	if (!f) throw new Error(`missing field ${id}`);
	return f;
}

describe("grammarKind", () => {
	it("AC-5.1 has title and description in the main group, pattern and JLPT under More, in mockup order", () => {
		const kind = grammarKind(settings);
		expect(kind.fields.map((f) => [f.id, f.group, f.label])).toEqual([
			[TITLE_FIELD, "main", "Title"],
			[PROP.description, "main", "Description"],
			[PROP.pattern, "advanced", "Pattern"],
			[PROP.jlpt, "advanced", "JLPT"],
		]);
	});

	it("AC-5.1 tags the note R/grammar plus linker-include under the configured root", () => {
		expect(grammarKind(settings).kindTags({}, "manabi")).toEqual([kindTag("manabi", "grammar"), LINKER_INCLUDE_TAG]);
		expect(grammarKind(settings).kindTags({}, "jp")).toEqual(["jp/grammar", LINKER_INCLUDE_TAG]);
	});

	it("AC-5.1 requires only the title; pattern and JLPT are optional", () => {
		const store = storeOf(settings);
		expect(store.canSubmit()).toBe(false);
		store.set(TITLE_FIELD, "〜ている");
		expect(store.canSubmit()).toBe(true);
		expect(store.flags(PROP.pattern).required).toBe(false);
		expect(store.flags(PROP.jlpt).required).toBe(false);
	});

	it("AC-5.1 maps pattern and JLPT to their properties, omitted when empty", () => {
		expect(fieldOf(PROP.pattern)).toMatchObject({
			type: "text",
			help: "e.g. Vて + いる",
			out: { property: PROP.pattern, placeholder: PROP.pattern, omitWhenEmpty: true },
		});
		expect(fieldOf(PROP.jlpt).out).toEqual({ property: PROP.jlpt, placeholder: PROP.jlpt, omitWhenEmpty: true });
		expect(fieldOf(PROP.description).out).toMatchObject({ property: PROP.description });
	});

	it("AC-5.1 offers JLPT as a segmented N5…N1 control with no preselected level", () => {
		const jlpt = fieldOf(PROP.jlpt);
		expect(jlpt.type).toBe("segmented");
		if (jlpt.type !== "segmented") return;
		expect(jlpt.options).toEqual(JLPT_LEVELS.map((l) => ({ value: l, label: l })));
		expect(storeOf(settings).state().values[PROP.jlpt]).toBeUndefined();
	});

	it("keeps entered values, all fields shown in create and edit", () => {
		const store = storeOf(settings, { mode: "edit", values: { [TITLE_FIELD]: "〜ている", [PROP.jlpt]: "N4" } });
		store.set(PROP.pattern, "Vて + いる");
		expect(store.state().values).toMatchObject({ [PROP.pattern]: "Vて + いる", [PROP.jlpt]: "N4" });
		for (const f of grammarKind(settings).fields) expect(store.flags(f.id).visible).toBe(true);
	});

	it("does not derive the description from a meaning (grammar has none)", () => {
		const store = storeOf(settingsWith({ languages: { native: "de", preferNativeDescription: true } }));
		expect(fieldOf(PROP.description).derive).toBeUndefined();
		expect(store.state().values[PROP.description]).toBeUndefined();
	});

	it("is saved in the grammar folder as the title, inherits context and has a type-wide name duplicate key", () => {
		const kind = grammarKind(settings);
		expect(kind).toMatchObject({ id: "grammar", label: "Grammar", folder: { role: "grammar" }, context: { inherit: true } });
		expect(kind.icon).not.toBe("");
		expect(kind.filename({ [TITLE_FIELD]: "〜ている" })).toBe("〜ている");
		expect(kind.duplicate({ [TITLE_FIELD]: "〜ている" })).toEqual([{ space: "name", value: "〜ている", kinds: ["grammar"] }]);
		expect(kind.duplicate({ [TITLE_FIELD]: "  " })).toEqual([]);
		expect(kind.filename({})).toBe("");
		expect(kind.context.copyBookProperties).toBeUndefined();
	});

	it("keeps the same field ids for any settings", () => {
		const off = settingsWith({ languages: { english: false }, romaji: { enabled: false } });
		expect(grammarKind(off).fields.map((f) => f.id)).toEqual(grammarKind(settings).fields.map((f) => f.id));
	});
});
