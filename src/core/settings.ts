/**
 * `data.json` shape, defaults and `migrate()` (SDD "Data Storage Changes").
 */

import { LINK_KIND_IDS, type LinkKind } from "./linker/trie";
import type { ReviewKind } from "./review";
import { DEFAULT_TAG_ROOT, KIND_IDS, VOCAB_TYPES } from "./schema";
import { nfc } from "./text";
import type { TemplateId, VocabType } from "./types";

export type FolderRole =
	| "vocab"
	| "kanji"
	| "grammar"
	| "collections"
	| "notes"
	| "books"
	| "exercises"
	| "templates"
	| "home";

export type SentencePart = "ja" | "reading" | "native" | "en" | "romaji";

/** `color`: `#rrggbb` chosen by the user, `null` = theme default. */
export interface WordTypeColour {
	enabled: boolean;
	color: string | null;
}

/** Word type colours of auto-links (spec 006); `enabled` is the master switch. */
export interface WordTypeSettings {
	enabled: boolean;
	verb: WordTypeColour;
	noun: WordTypeColour;
	adjective: WordTypeColour;
	adverb: WordTypeColour;
}

export interface Settings {
	tagRoot: string;
	/** `native: ""` = none. */
	languages: { english: boolean; native: string; preferNativeDescription: boolean };
	romaji: { enabled: boolean; style: "doubled" | "macron"; kanaAssist: boolean };
	translate: { english: boolean; native: boolean };
	/** `followSr`: separators and tag from Spaced Repetition while it is enabled (AC-9.2). */
	flashcards: { enabled: boolean; direction: "both" | "one"; tag: string; followSr: boolean };
	/**
	 * `enabled: null` = auto. `kindOrder`: rank of the kinds when one text has
	 * several targets, always a permutation of `LINK_KIND_IDS`.
	 */
	linker: {
		enabled: boolean | null;
		excludedFolders: string[];
		kindOrder: LinkKind[];
		numberedTargets: boolean;
		wordTypes: WordTypeSettings;
	};
	/** NFC. */
	folders: Record<FolderRole, string>;
	bookFolderPattern: string;
	openAfterCreate: "tab" | "split" | "none";
	/** Text, emoji or a one-line image embed. */
	icons: { enabled: boolean; ja: string; romaji: string; english: string; native: string };
	sentenceOrder: SentencePart[];
	templateNotices: boolean;
	ribbon: boolean;
	copyBookProperties: string[];
	/**
	 * `enabled`: master switch for review tags; `tag`: review root while Spaced
	 * Repetition is not followed (or its tag collides); `kinds`: which note kinds get the review tag.
	 */
	reviews: { enabled: boolean; tag: string; kinds: Record<ReviewKind, boolean> };
}

export interface TemplateManifest {
	/** Plugin version of the last update notice. */
	lastNotifiedVersion: string;
	/** Only templates Manabi has written have an entry. */
	entries: Partial<Record<TemplateId, { writtenHash: string; skippedHashes: string[] }>>;
}

export interface ManabiData {
	schemaVersion: 1;
	settings: Settings;
	initState: "never" | "dismissed" | "done";
	templates: TemplateManifest;
	ui: { lastVocabType: VocabType };
}

export const SCHEMA_VERSION = 1;

const PILLARS = "日本語の柱 - にほんごのはしら (Pillars of Japanese)";
const PERSONAL = "個人学習 - こじんがくしゅう (Personal Learning)";
const MATERIALS = "学習資料 - がくしゅうしりょう (Learning Materials)";
const SUPPORT = "サポート - (Support)";

/** Japanese folder names of the source vault, NFC; `home` = vault root. */
export const DEFAULT_FOLDERS: Readonly<Record<FolderRole, string>> = Object.freeze({
	vocab: nfc(`${PILLARS}/語彙 - ごい (Vocabulary)`),
	kanji: nfc(`${PILLARS}/漢字 - かんじ (Kanji)`),
	grammar: nfc(`${PILLARS}/文法 - ぶんぽう (Grammar)`),
	collections: nfc(`${PILLARS}/語彙集 - ごいしゅう (Collections)`),
	notes: nfc(`${PERSONAL}/ノート - (Notes)`),
	books: nfc(`${MATERIALS}/本 - ほん (Books)`),
	exercises: nfc(`${MATERIALS}/練習 - れんしゅう (Exercises)`),
	templates: nfc(`${SUPPORT}/テンプレート - (Templates)`),
	home: "",
});

const ROMAJI_STYLES = ["doubled", "macron"] as const;
const CARD_DIRECTIONS = ["both", "one"] as const;
const OPEN_MODES = ["tab", "split", "none"] as const;
const INIT_STATES = ["never", "dismissed", "done"] as const;
const SENTENCE_PARTS = ["ja", "reading", "native", "en", "romaji"] as const satisfies readonly SentencePart[];
const TEMPLATE_IDS: readonly TemplateId[] = [...KIND_IDS, "home"];

/** A fresh, fully populated `data.json`. */
export function defaultData(): ManabiData {
	return {
		schemaVersion: SCHEMA_VERSION,
		settings: {
			tagRoot: DEFAULT_TAG_ROOT,
			languages: { english: true, native: "", preferNativeDescription: false },
			romaji: { enabled: true, style: "doubled", kanaAssist: false },
			translate: { english: true, native: true },
			flashcards: { enabled: true, direction: "both", tag: "ankikaado", followSr: true },
			linker: {
				enabled: null,
				excludedFolders: [],
				kindOrder: [...LINK_KIND_IDS],
				numberedTargets: false,
				wordTypes: {
					enabled: true,
					verb: { enabled: true, color: null },
					noun: { enabled: true, color: null },
					adjective: { enabled: true, color: null },
					adverb: { enabled: true, color: null },
				},
			},
			folders: { ...DEFAULT_FOLDERS },
			bookFolderPattern: "{family}/{level}",
			openAfterCreate: "tab",
			icons: { enabled: true, ja: "🇯🇵", romaji: "🎌", english: "🇬🇧", native: "" },
			sentenceOrder: [...SENTENCE_PARTS],
			templateNotices: true,
			ribbon: true,
			copyBookProperties: ["banner", "icon"],
			reviews: { enabled: true, tag: "fukushuu", kinds: { vocab: true, kanji: true, grammar: true, note: true } },
		},
		initState: "never",
		templates: { lastNotifiedVersion: "", entries: {} },
		ui: { lastVocabType: "noun" },
	};
}

export type MigrateResult =
	| { newerVersion: false; data: ManabiData }
	| { newerVersion: true; data: unknown };

/**
 * Brings stored data to the current schema: merges defaults per section and
 * keeps only known keys whose values have the right shape. Version 1 is the
 * first schema, so there are no upgrade steps yet. Data from a newer schema
 * is returned untouched with `newerVersion` set.
 */
export function migrate(raw: unknown): MigrateResult {
	if (isRecord(raw) && typeof raw["schemaVersion"] === "number" && raw["schemaVersion"] > SCHEMA_VERSION) {
		return { newerVersion: true, data: raw };
	}
	return { newerVersion: false, data: readData(raw) };
}

/**
 * Known settings of any stored `settings` object, read with the migrate rules
 * (defaults per key, unknown keys dropped). Used to show data of a newer
 * schema read-only and to check a single changed value.
 */
export function readStoredSettings(raw: unknown): Settings {
	return readSettings(withLegacyTemplateFolder(raw), defaultData().settings);
}

type Read<T> = (value: unknown, fallback: T) => T;
type Readers<T> = { [K in keyof T]?: Read<T[K]> };

function readData(raw: unknown): ManabiData {
	return readSection(raw, defaultData(), {
		schemaVersion: () => SCHEMA_VERSION,
		settings: (value, fallback) => readSettings(withLegacyTemplateFolder(value), fallback),
		initState: oneOf(INIT_STATES),
		templates: section({ entries: readEntries }),
		ui: section({ lastVocabType: oneOf(VOCAB_TYPES) }),
	});
}

/**
 * Pre-release data kept the template folder twice (`templateFolder` and
 * `folders.templates`); `templateFolder` was the one read, so it wins.
 * Returns a copy, the raw data is never changed.
 */
function withLegacyTemplateFolder(raw: unknown): unknown {
	if (!isRecord(raw) || !isString(raw["templateFolder"])) return raw;
	const folders = isRecord(raw["folders"]) ? raw["folders"] : {};
	return { ...raw, folders: { ...folders, templates: raw["templateFolder"] } };
}

function readSettings(raw: unknown, defaults: Settings): Settings {
	return readSection(raw, defaults, {
		languages: section(),
		romaji: section({ style: oneOf(ROMAJI_STYLES) }),
		translate: section(),
		flashcards: section({ direction: oneOf(CARD_DIRECTIONS) }),
		linker: section({
			enabled: (value, fallback) => (value === null || typeof value === "boolean" ? value : fallback),
			kindOrder: permutationOf(LINK_KIND_IDS),
			wordTypes: section({
				verb: section({ color: hexOrNull }),
				noun: section({ color: hexOrNull }),
				adjective: section({ color: hexOrNull }),
				adverb: section({ color: hexOrNull }),
			}),
		}),
		folders: (value, fallback) => mapValues(readSection(value, fallback, {}), nfc),
		openAfterCreate: oneOf(OPEN_MODES),
		icons: section(),
		sentenceOrder: listOf((item): item is SentencePart => (SENTENCE_PARTS as readonly unknown[]).includes(item)),
		reviews: section({ kinds: section() }),
	});
}

function readEntries(raw: unknown): TemplateManifest["entries"] {
	const entries: TemplateManifest["entries"] = {};
	if (!isRecord(raw)) return entries;
	for (const id of TEMPLATE_IDS) {
		const entry = raw[id];
		if (isRecord(entry) && isString(entry["writtenHash"]) && isStringList(entry["skippedHashes"])) {
			entries[id] = { writtenHash: entry["writtenHash"], skippedHashes: [...entry["skippedHashes"]] };
		}
	}
	return entries;
}

/**
 * Takes each key of `defaults` from `raw` through its reader (otherwise: same
 * primitive type, or a string list); keys `defaults` lacks are dropped.
 */
function readSection<T extends object>(raw: unknown, defaults: T, readers: Readers<T>): T {
	const source = isRecord(raw) ? raw : {};
	const out = { ...defaults };
	for (const key of Object.keys(defaults) as Array<keyof T & string>) {
		const read: Read<T[typeof key]> = readers[key] ?? readPlain;
		out[key] = read(source[key], defaults[key]);
	}
	return out;
}

function section<T extends object>(readers: Readers<NoInfer<T>> = {}): Read<T> {
	return (value, fallback) => readSection(value, fallback, readers);
}

// migrate checks types only; value validation (empty tagRoot, absolute folders) happens in the consuming layer.
function readPlain<T>(value: unknown, fallback: T): T {
	if (Array.isArray(fallback)) return (isStringList(value) ? [...value] : fallback) as T;
	return typeof value === typeof fallback ? (value as T) : fallback;
}

function oneOf<T extends string>(allowed: readonly T[]): Read<T> {
	return (value, fallback) => ((allowed as readonly unknown[]).includes(value) ? (value as T) : fallback);
}

function listOf<T>(isItem: (item: unknown) => item is T): Read<T[]> {
	return (value, fallback) => (Array.isArray(value) && value.every(isItem) ? [...value] : fallback);
}

const HEX_COLOUR = /^#[0-9a-f]{6}$/i;

/** A `#rrggbb` colour, anything else reads as `null` (theme default). */
function hexOrNull(value: unknown): string | null {
	return isString(value) && HEX_COLOUR.test(value) ? value : null;
}

/** A list holding every allowed value exactly once, in any order. */
function permutationOf<T>(allowed: readonly T[]): Read<T[]> {
	const read = listOf((item): item is T => (allowed as readonly unknown[]).includes(item));
	return (value, fallback) => {
		const list = read(value, fallback);
		return list.length === allowed.length && new Set(list).size === allowed.length ? list : fallback;
	};
}

function mapValues<K extends string>(record: Record<K, string>, map: (s: string) => string): Record<K, string> {
	const out = { ...record };
	for (const key of Object.keys(out) as K[]) out[key] = map(out[key]);
	return out;
}

function isString(value: unknown): value is string {
	return typeof value === "string";
}

function isStringList(value: unknown): value is string[] {
	return Array.isArray(value) && value.every(isString);
}

function isRecord(value: unknown): value is Record<string, unknown> {
	return typeof value === "object" && value !== null && !Array.isArray(value);
}
