/** Example-sentence form through the form store (PRD Feature 12, AC-7.4, AC-8.1; SDD Directory Map kinds/sentence-form). */

import { describe, expect, it } from "vitest";
import { createFormStore } from "../../src/core/form/store";
import { PROP } from "../../src/core/schema";
import { READING_ICON } from "../../src/core/sentence";
import type { Settings } from "../../src/core/settings";
import type { Ports, Value } from "../../src/core/types";
import {
	INCLUDE_READING_FIELD,
	JAPANESE_FIELD,
	READING_FIELD,
	sentenceForm,
	sentenceOutput,
} from "../../src/kinds/sentence-form";
import { PREVIEW_FIELD } from "../../src/kinds/shared";
import { emptyIndex, manualClock, portsFor, settingsWith, translatingPorts } from "./fixtures";

type Values = Record<string, Value | undefined>;

const german = settingsWith({ languages: { native: "de" }, icons: { native: "🌐" } });
const KANJI_SENTENCE = "毎朝パンを食べます。";
const KANA_SENTENCE = "まいあさ パン を たべます。";

function form(opts: { settings?: Settings; values?: Values; ports?: Ports } = {}) {
	const settings = opts.settings ?? german;
	const clock = manualClock();
	const store = createFormStore({
		mode: "create",
		fields: sentenceForm(settings).fields,
		settings,
		ports: opts.ports ?? portsFor(settings),
		index: emptyIndex,
		values: opts.values,
		schedule: clock.schedule,
	});
	return { store, clock, value: (id: string) => store.state().values[id], field: (id: string) => store.flags(id) };
}

describe("sentence form fields", () => {
	it("AC-12.1 shows Japanese, reading, native, English, romaji and the reading-line choice", () => {
		const spec = sentenceForm(german);
		expect(spec.id).toBe("sentence");
		expect(spec.fields.map((f) => [f.id, f.label])).toEqual([
			[JAPANESE_FIELD, "Japanese"],
			[READING_FIELD, "Reading (optional)"],
			[PROP.meaningNative, "German"],
			[PROP.meaningEn, "English"],
			[PROP.romaji, "Romaji"],
			[INCLUDE_READING_FIELD, "Insert reading line"],
			[PREVIEW_FIELD, "Inserted at the cursor"],
		]);
	});

	it("uses one main group with text inputs, a toggle and a read-only preview", () => {
		const spec = sentenceForm(german);
		expect(spec.fields.map((f) => [f.id, f.type, f.group])).toEqual([
			[JAPANESE_FIELD, "text", "main"],
			[READING_FIELD, "text", "main"],
			[PROP.meaningNative, "text", "main"],
			[PROP.meaningEn, "text", "main"],
			[PROP.romaji, "text", "main"],
			[INCLUDE_READING_FIELD, "toggle", "main"],
			[PREVIEW_FIELD, "readonly", "main"],
		]);
		expect(spec.fields.find((f) => f.id === INCLUDE_READING_FIELD)?.help).toBe(
			"Only available when a reading is entered. Order and icons come from the settings.",
		);
	});

	it("AC-12.1 is pre-filled with the selection and requires the Japanese sentence", () => {
		const { store, field, value } = form({ values: { [JAPANESE_FIELD]: KANJI_SENTENCE } });
		expect(value(JAPANESE_FIELD)).toBe(KANJI_SENTENCE);
		store.set(JAPANESE_FIELD, "");
		expect(field(JAPANESE_FIELD).error?.code).toBe("required");
		expect(store.canSubmit()).toBe(false);
	});

	it("offers the reading only for a sentence with kanji", () => {
		expect(form({ values: { [JAPANESE_FIELD]: KANJI_SENTENCE } }).field(READING_FIELD).visible).toBe(true);
		expect(form({ values: { [JAPANESE_FIELD]: KANA_SENTENCE } }).field(READING_FIELD).visible).toBe(false);
		expect(sentenceForm(german).fields.find((f) => f.id === READING_FIELD)?.help).toBe(
			"The sentence contains kanji, so romaji is generated only from a kana reading.",
		);
	});

	it("applies kana assist to the reading when enabled", () => {
		const settings = settingsWith({ romaji: { kanaAssist: true } });
		const { store, value } = form({ settings, values: { [JAPANESE_FIELD]: KANJI_SENTENCE } });
		store.set(READING_FIELD, "taberu");
		expect(value(READING_FIELD)).toBe("たべる");
	});

	it("AC-8.5 hides a disabled translation field", () => {
		const { field } = form({ settings: settingsWith({ languages: { english: false } }) });
		expect(field(PROP.meaningEn).visible).toBe(false);
		expect(field(PROP.meaningNative).visible).toBe(false);
	});
});

describe("sentence romaji", () => {
	it("AC-12.3 leaves romaji empty without an error for a kanji sentence without reading", () => {
		const { value, field } = form({ values: { [JAPANESE_FIELD]: KANJI_SENTENCE } });
		expect(value(PROP.romaji)).toBeUndefined();
		expect(field(PROP.romaji).error).toBeNull();
	});

	it("AC-7.4 romanises the reading with particles as wa / e / o", () => {
		const { store, value } = form({ values: { [JAPANESE_FIELD]: KANJI_SENTENCE } });
		store.set(READING_FIELD, KANA_SENTENCE);
		expect(value(PROP.romaji)).toBe("maiasa pan o tabemasu.");
		expect(form({ values: { [JAPANESE_FIELD]: "わたし は がくせい です" } }).value(PROP.romaji)).toBe("watashi wa gakusei desu");
	});

	it("ignores a reading left over once the sentence has no kanji", () => {
		const { store, value } = form({ values: { [JAPANESE_FIELD]: KANJI_SENTENCE } });
		store.set(READING_FIELD, "あさ");
		store.set(JAPANESE_FIELD, KANA_SENTENCE);
		expect(value(PROP.romaji)).toBe("maiasa pan o tabemasu.");
	});

	it("romanises a kana-only sentence directly", () => {
		expect(form({ values: { [JAPANESE_FIELD]: KANA_SENTENCE } }).value(PROP.romaji)).toBe("maiasa pan o tabemasu.");
	});

	it("leaves romaji empty without an error when romanising is unsupported", () => {
		const { value, field } = form({ values: { [JAPANESE_FIELD]: "ゝ" } });
		expect(value(PROP.romaji)).toBeUndefined();
		expect(field(PROP.romaji).error).toBeNull();
	});

	it("never replaces a romaji the user typed", () => {
		const { store, value } = form({ values: { [JAPANESE_FIELD]: KANJI_SENTENCE } });
		store.set(PROP.romaji, "mine");
		store.set(READING_FIELD, KANA_SENTENCE);
		expect(value(PROP.romaji)).toBe("mine");
	});
});

describe("sentence translations", () => {
	it("AC-12.1 suggests native and English translations after typing pauses", async () => {
		const ports = translatingPorts(german, {
			en: { [KANJI_SENTENCE]: "I eat bread every morning." },
			de: { [KANJI_SENTENCE]: "Jeden Morgen esse ich Brot." },
		});
		const { clock, value, field } = form({ ports, values: { [JAPANESE_FIELD]: KANJI_SENTENCE } });
		expect(field(PROP.meaningEn).pending).toBe(true);
		clock.advance(400);
		await Promise.resolve();
		await Promise.resolve();
		expect(value(PROP.meaningEn)).toBe("I eat bread every morning.");
		expect(value(PROP.meaningNative)).toBe("Jeden Morgen esse ich Brot.");
		expect(field(PROP.meaningEn).source).toBe("auto");
	});
});

describe("reading line choice", () => {
	it("is offered and ticked only once a reading exists", () => {
		const { store, field, value } = form({ values: { [JAPANESE_FIELD]: KANJI_SENTENCE } });
		expect(field(INCLUDE_READING_FIELD).visible).toBe(false);
		store.set(READING_FIELD, KANA_SENTENCE);
		expect(field(INCLUDE_READING_FIELD).visible).toBe(true);
		expect(value(INCLUDE_READING_FIELD)).toBe(true);
	});
});

describe("sentence output", () => {
	const filled: Values = {
		[JAPANESE_FIELD]: KANJI_SENTENCE,
		[READING_FIELD]: KANA_SENTENCE,
		[PROP.meaningNative]: "Jeden Morgen esse ich Brot.",
		[PROP.meaningEn]: "I eat bread every morning.",
		[PROP.romaji]: "maiasa pan o tabemasu.",
		[INCLUDE_READING_FIELD]: true,
	};

	it("AC-12.2 writes the lines in the configured order with icons, the reading line with あ", () => {
		expect(sentenceOutput(filled, german)).toEqual([
			`🇯🇵 ${KANJI_SENTENCE}`,
			`${READING_ICON} ${KANA_SENTENCE}`,
			"🌐 Jeden Morgen esse ich Brot.",
			"🇬🇧 I eat bread every morning.",
			"🎌 maiasa pan o tabemasu.",
		]);
	});

	it("AC-12.2 leaves out the reading line when unticked and empty parts", () => {
		const lines = sentenceOutput({ ...filled, [INCLUDE_READING_FIELD]: false, [PROP.romaji]: "" }, german);
		expect(lines).toEqual([`🇯🇵 ${KANJI_SENTENCE}`, "🌐 Jeden Morgen esse ich Brot.", "🇬🇧 I eat bread every morning."]);
	});

	it("leaves out a reading line for a kana sentence, whose reading is hidden", () => {
		const lines = sentenceOutput({ ...filled, [JAPANESE_FIELD]: KANA_SENTENCE }, german);
		expect(lines).not.toContain(`${READING_ICON} ${KANA_SENTENCE}`);
	});

	it("previews the lines that will be inserted", () => {
		const { store, field } = form({ values: { [JAPANESE_FIELD]: KANA_SENTENCE } });
		expect(field(PREVIEW_FIELD).visible).toBe(true);
		expect(previewOf(store)).toBe(`🇯🇵 ${KANA_SENTENCE}\n🎌 maiasa pan o tabemasu.`);
	});
});

function previewOf(store: ReturnType<typeof form>["store"]): string {
	const preview = sentenceForm(german).fields.find((f) => f.id === PREVIEW_FIELD);
	return preview?.type === "readonly" ? preview.compute(store.state(), german) : "";
}
