/**
 * Field factories shared by the kinds: title, description, meanings and
 * romaji. Each factory takes the Settings and closes over them, because
 * `FieldBase.visible` sees only the FormState. Disabled fields are hidden,
 * never omitted, so a kind keeps the same field ids for any settings.
 */

import { isEmptyValue } from "../core/form/store";
import { PROP } from "../core/schema";
import type { Settings } from "../core/settings";
import type { Derivation, FieldBase, FieldDef } from "../core/types";

export const TITLE_FIELD = "title";

type Group = FieldBase["group"];
const BOTH_MODES: FieldBase["modes"] = ["create", "edit"];
const ENGLISH = "English";

export function titleField(opts: { label?: string; help?: string } = {}): FieldDef {
	return {
		id: TITLE_FIELD,
		label: opts.label ?? "Title",
		help: opts.help,
		type: "text",
		modes: BOTH_MODES,
		group: "main",
		required: () => true,
		out: { placeholder: TITLE_FIELD },
	};
}

/** Display name of the native-language setting: a language code becomes its English name, other text stays. */
export function nativeLanguageName(native: string): string {
	try {
		const name = new Intl.DisplayNames(["en"], { type: "language" }).of(native) ?? native;
		return name.toLowerCase() === native.toLowerCase() ? native : name;
	} catch {
		return native;
	}
}

interface MeaningOptions {
	group?: Group;
	/** Kind label from the language name, e.g. `Meaning (English)`. */
	label?: (language: string) => string;
}

function meaningField(id: string, language: string, shown: boolean, opts: MeaningOptions): FieldDef {
	return {
		id,
		label: opts.label ? opts.label(language) : language,
		type: "text",
		modes: BOTH_MODES,
		group: opts.group ?? "main",
		visible: () => shown,
		out: { property: id, placeholder: id, omitWhenEmpty: true },
	};
}

/** `meaning_en`, hidden when English is disabled (AC-8.5). */
export function meaningEnField(settings: Settings, opts: MeaningOptions = {}): FieldDef {
	return meaningField(PROP.meaningEn, ENGLISH, settings.languages.english, opts);
}

/** `meaning_native`, hidden when no native language is set (AC-8.5). */
export function meaningNativeField(settings: Settings, opts: MeaningOptions = {}): FieldDef {
	const native = settings.languages.native;
	return meaningField(PROP.meaningNative, nativeLanguageName(native), native !== "", opts);
}

/** PRD Rule 3: native meaning if preferred or English disabled, else English; null when neither is on. */
export function descriptionSourceField(settings: Settings): string | null {
	const { english, native, preferNativeDescription } = settings.languages;
	const hasNative = native !== "";
	if (hasNative && (preferNativeDescription || !english)) return PROP.meaningNative;
	return english ? PROP.meaningEn : null;
}

function copyOf(id: string): Derivation {
	return { deps: [id], sync: (s) => (isEmptyValue(s.values[id]) ? undefined : s.values[id]) };
}

/** `description`; with `fromMeaning` it is derived from the preferred meaning until the user types. */
export function descriptionField(settings: Settings, opts: { group?: Group; fromMeaning?: boolean } = {}): FieldDef {
	const sourceId = opts.fromMeaning === true ? descriptionSourceField(settings) : null;
	return {
		id: PROP.description,
		label: "Description",
		type: "text",
		modes: BOTH_MODES,
		group: opts.group ?? "main",
		...(sourceId === null ? {} : { derive: copyOf(sourceId) }),
		out: { property: PROP.description, placeholder: PROP.description },
	};
}

/**
 * `romaji`, hidden and never derived while romaji is disabled (AC-7.6); an
 * existing value stays visible in edit mode (AC-7.7).
 */
export function romajiField(settings: Settings, opts: { group?: Group; derive?: Derivation } = {}): FieldDef {
	const enabled = settings.romaji.enabled;
	return {
		id: PROP.romaji,
		label: "Romaji",
		type: "text",
		modes: BOTH_MODES,
		group: opts.group ?? "main",
		visible: (s) => enabled || (s.mode === "edit" && !isEmptyValue(s.values[PROP.romaji])),
		...(enabled && opts.derive ? { derive: opts.derive } : {}),
		out: { property: PROP.romaji, placeholder: PROP.romaji, omitWhenEmpty: true },
	};
}
