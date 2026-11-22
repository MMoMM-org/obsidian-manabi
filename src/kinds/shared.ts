/**
 * Field factories shared by the kinds: title, description, meanings and
 * romaji. Each factory takes the Settings and closes over them, because
 * `FieldBase.visible` sees only the FormState. Disabled fields are hidden,
 * never omitted, so a kind keeps the same field ids for any settings.
 * Also the one romaji derivation, the alias contribution of `multi` fields
 * and the title-based filename and name duplicate key.
 */

import { contributedAliases } from "../core/aliases";
import { isEmptyValue } from "../core/form/store";
import { toRomaji } from "../core/romaji";
import { PROP } from "../core/schema";
import type { Settings } from "../core/settings";
import type { Derivation, DupKey, FieldBase, FieldDef, FormState, KindId, Value } from "../core/types";
import type { Values } from "./types";

export const TITLE_FIELD = "title";
/** The read-only "Saved as" / "Inserted at the cursor" preview of a form. */
export const PREVIEW_FIELD = "preview";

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
	// ICU names the empty code "root" (Node 20).
	if (native === "") return "";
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
	/** E.g. a translation suggestion; dropped while the field is hidden. */
	derive?: Derivation;
}

function meaningField(id: string, language: string, shown: boolean, opts: MeaningOptions): FieldDef {
	return {
		id,
		label: opts.label ? opts.label(language) : language,
		type: "text",
		modes: BOTH_MODES,
		group: opts.group ?? "main",
		visible: () => shown,
		...(shown && opts.derive ? { derive: opts.derive } : {}),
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

/** A copy of field `id`; in edit mode it keeps following when the stored copy still equals the source (AC-11.7). */
function copyOf(id: string): Derivation {
	return { deps: [id], sync: (s) => (isEmptyValue(s.values[id]) ? undefined : s.values[id]), followInEdit: true };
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

function firstText(s: FormState, from: readonly string[]): string | undefined {
	for (const id of from) {
		const v = s.values[id];
		if (typeof v === "string" && v.trim() !== "") return v;
	}
	return undefined;
}

/**
 * Romaji from the first non-blank source field, in order (PRD Rule 1). Any
 * `{ ok: false }` result (kanji, empty, unsupported) leaves romaji empty
 * without an error. `sentence` writes the particles は / へ / を as wa / e / o.
 */
export function romajiDerivation(opts: { from: readonly string[]; sentence?: boolean }): Derivation {
	return {
		deps: [...opts.from],
		sync: (s, settings) => {
			const text = firstText(s, opts.from);
			if (text === undefined) return undefined;
			const result = toRomaji(text, { style: settings.romaji.style, sentence: opts.sentence === true });
			return result.ok ? result.value : undefined;
		},
	};
}

const VARIANT_SEPARATOR = /[,、，]/;

/** Variants of a `multi` value: text split at commas (also 、 and ，), trimmed, blanks dropped. */
export function splitVariants(v: Value | undefined): string[] {
	const parts = typeof v === "string" ? [v] : Array.isArray(v) ? v : [];
	return parts
		.flatMap((p) => p.split(VARIANT_SEPARATOR))
		.map((p) => p.trim())
		.filter((p) => p !== "");
}

/** Contributed aliases of the fields whose Output has `alias` (ADR-11); `multi` values count per variant. */
export function fieldAliases(fields: readonly FieldDef[], values: Values): string[] {
	const title = values[TITLE_FIELD];
	const sources = fields
		.filter((f) => f.out?.alias === true)
		.map((f) => (f.type === "multi" ? splitVariants(values[f.id]) : values[f.id]));
	return contributedAliases(typeof title === "string" ? title : "", sources);
}

/** A string value trimmed, "" for anything else. */
export function textValue(v: unknown): string {
	return typeof v === "string" ? v.trim() : "";
}

/**
 * The title of a `<code> - <title>` file name (chapter, exercise; #18); the
 * whole name when it lacks that prefix, e.g. after a rename by hand.
 */
export function titleAfterCode(basename: string, code: string): string {
	const prefix = `${code} - `;
	return code !== "" && basename.startsWith(prefix) ? basename.slice(prefix.length) : basename;
}

/** The trimmed title, "" when missing; the filename of title-named kinds. */
export function titleOf(v: Values): string {
	return textValue(v[TITLE_FIELD]);
}

/** One type-wide name key for `name` (trimmed), none when blank. */
export function nameKey(name: string, kind: KindId): DupKey[] {
	const value = name.trim();
	return value === "" ? [] : [{ space: "name", value, kinds: [kind] }];
}

/** The name key of title-named kinds. */
export function nameDuplicate(v: Values, kind: KindId): DupKey[] {
	return nameKey(titleOf(v), kind);
}

/** SDD runtime flow: translation suggestions wait for typing to pause. */
export const TRANSLATION_DEBOUNCE_MS = 400;

/**
 * Thrown by a translation derivation when Translate is missing or answers
 * with a failure, so the form store flags the field `failed` and the form
 * shows "Translation unavailable, enter manually." (AC-8.3).
 */
export class TranslationUnavailable extends Error {
	constructor(readonly reason: "missing" | "timeout" | "error") {
		super(`Translation unavailable (${reason})`);
	}
}

/** Target language code, "" while that language or its translation is off. */
export function translationTarget(to: "english" | "native", settings: Settings): string {
	const { languages, translate } = settings;
	if (to === "english") return languages.english && translate.english ? "en" : "";
	return translate.native ? languages.native : "";
}

/**
 * Translate suggestion for the English or native field from `from` (AC-8.1).
 * Asks only while that language and its translation setting are on; any
 * failure (missing, timeout, error) rejects with `TranslationUnavailable`,
 * which leaves the field empty and flags it failed (AC-8.3).
 */
export function translationDerivation(opts: { from: string; to: "english" | "native" }): Derivation {
	return {
		deps: [opts.from],
		debounceMs: TRANSLATION_DEBOUNCE_MS,
		async: async (s, ports) => {
			const source = s.values[opts.from];
			if (typeof source !== "string" || source.trim() === "") return undefined;
			const target = translationTarget(opts.to, ports.settings);
			if (target === "") return undefined;
			if (!ports.translate.isAvailable()) throw new TranslationUnavailable("missing");
			const result = await ports.translate.translate(source.trim(), target);
			if (!result.ok) throw new TranslationUnavailable(result.reason);
			return result.value;
		},
	};
}
