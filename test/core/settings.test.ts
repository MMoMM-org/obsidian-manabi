/** `data.json` defaults and `migrate()` (SDD Data Storage Changes). */

import { describe, expect, it } from "vitest";
import {
	DEFAULT_FOLDERS,
	SCHEMA_VERSION,
	defaultData,
	migrate,
	readStoredSettings,
	type FolderRole,
	type ManabiData,
} from "../../src/core/settings";

function migrated(raw: unknown): ManabiData {
	const result = migrate(raw);
	if (result.newerVersion) throw new Error("expected a current-version result");
	return result.data;
}

describe("defaultData", () => {
	it("AC-17.1 contains every setting of the SDD with its default", () => {
		expect(defaultData()).toEqual({
			schemaVersion: 1,
			settings: {
				tagRoot: "manabi",
				languages: { english: true, native: "", preferNativeDescription: false },
				romaji: { enabled: true, style: "doubled", kanaAssist: false },
				translate: { english: true, native: true },
				flashcards: { enabled: true, direction: "both", tag: "ankikaado", followSr: true },
				linker: {
					enabled: null,
					excludedFolders: [],
					kindOrder: ["vocab", "grammar", "kanji"],
					numberedTargets: false,
					wordTypes: {
						enabled: true,
						verb: { enabled: true, color: null },
						noun: { enabled: true, color: null },
						adjective: { enabled: true, color: null },
						adverb: { enabled: true, color: null },
					},
				},
				folders: DEFAULT_FOLDERS,
				bookFolderPattern: "{family}/{level}",
				openAfterCreate: "tab",
				icons: { enabled: true, ja: "🇯🇵", romaji: "🎌", english: "🇬🇧", native: "" },
				sentenceOrder: ["ja", "reading", "native", "en", "romaji"],
				templateNotices: true,
				ribbon: true,
				copyBookProperties: ["banner", "icon"],
				reviews: { enabled: true, tag: "fukushuu", kinds: { vocab: true, kanji: true, grammar: true, note: true } },
			},
			initState: "never",
			templates: { lastNotifiedVersion: "", entries: {} },
			ui: { lastVocabType: "noun" },
		});
	});

	it("uses schema version 1", () => {
		expect(SCHEMA_VERSION).toBe(1);
	});

	it("defaults the tag root to manabi and kana assist to off", () => {
		const { settings } = defaultData();
		expect(settings.tagRoot).toBe("manabi");
		expect(settings.romaji.kanaAssist).toBe(false);
	});

	it.each<[FolderRole, string]>([
		["vocab", "日本語の柱 - にほんごのはしら (Pillars of Japanese)/語彙 - ごい (Vocabulary)"],
		["kanji", "日本語の柱 - にほんごのはしら (Pillars of Japanese)/漢字 - かんじ (Kanji)"],
		["grammar", "日本語の柱 - にほんごのはしら (Pillars of Japanese)/文法 - ぶんぽう (Grammar)"],
		["collections", "日本語の柱 - にほんごのはしら (Pillars of Japanese)/語彙集 - ごいしゅう (Collections)"],
		["notes", "個人学習 - こじんがくしゅう (Personal Learning)/ノート - (Notes)"],
		["books", "学習資料 - がくしゅうしりょう (Learning Materials)/本 - ほん (Books)"],
		["exercises", "学習資料 - がくしゅうしりょう (Learning Materials)/練習 - れんしゅう (Exercises)"],
		["templates", "サポート - (Support)/テンプレート - (Templates)"],
	])("AC-17.4 default folder for %s is the Japanese name, NFC", (role, expected) => {
		const folder = defaultData().settings.folders[role];
		expect(folder).toBe(expected.normalize("NFC"));
		expect(folder).toBe(folder.normalize("NFC"));
	});

	it("puts the home role at the vault root", () => {
		expect(defaultData().settings.folders.home).toBe("");
	});

	it("returns a fresh copy on every call", () => {
		const first = defaultData();
		first.settings.linker.excludedFolders.push("x");
		first.settings.folders.vocab = "changed";
		expect(defaultData().settings.linker.excludedFolders).toEqual([]);
		expect(defaultData().settings.folders.vocab).toBe(DEFAULT_FOLDERS.vocab);
	});
});

describe("migrate", () => {
	it.each([undefined, null, {}, "garbage", 42, []])("turns %j into the defaults", (raw) => {
		expect(migrate(raw)).toEqual({ newerVersion: false, data: defaultData() });
	});

	it("keeps nested defaults next to partial nested data", () => {
		const data = migrated({
			schemaVersion: 1,
			settings: { romaji: { style: "macron" }, folders: { vocab: "Japanese/Vocab" } },
		});
		expect(data.settings.romaji).toEqual({ enabled: true, style: "macron", kanaAssist: false });
		expect(data.settings.folders).toEqual({ ...DEFAULT_FOLDERS, vocab: "Japanese/Vocab" });
		expect(data.settings.tagRoot).toBe("manabi");
	});

	it("keeps every stored value of the right shape", () => {
		const stored: ManabiData = {
			schemaVersion: 1,
			settings: {
				tagRoot: "nihongo",
				languages: { english: false, native: "de", preferNativeDescription: true },
				romaji: { enabled: false, style: "macron", kanaAssist: true },
				translate: { english: false, native: false },
				flashcards: { enabled: false, direction: "one", tag: "cards", followSr: false },
				linker: {
					enabled: false,
					excludedFolders: ["Inbox"],
					kindOrder: ["kanji", "vocab", "grammar"],
					numberedTargets: true,
					wordTypes: {
						enabled: false,
						verb: { enabled: false, color: "#AA3300" },
						noun: { enabled: true, color: "#00ff7f" },
						adjective: { enabled: false, color: null },
						adverb: { enabled: true, color: null },
					},
				},
				folders: { ...DEFAULT_FOLDERS, home: "Home" },
				bookFolderPattern: "{family}",
				openAfterCreate: "split",
				icons: { enabled: false, ja: "J", romaji: "R", english: "E", native: "N" },
				sentenceOrder: ["en", "ja"],
				templateNotices: false,
				ribbon: false,
				copyBookProperties: ["banner"],
				reviews: { enabled: false, tag: "review", kinds: { vocab: false, kanji: true, grammar: false, note: true } },
			},
			initState: "done",
			templates: {
				lastNotifiedVersion: "1.2.0",
				entries: { vocab: { writtenHash: "abc", skippedHashes: ["def"] } },
			},
			ui: { lastVocabType: "verb" },
		};
		expect(migrated(structuredClone(stored))).toEqual(stored);
	});

	it.each([true, false, null])("keeps linker.enabled = %j", (enabled) => {
		expect(migrated({ settings: { linker: { enabled } } }).settings.linker.enabled).toBe(enabled);
	});

	// Spec 005 (linker ambiguous targets) AC-4.3 / PRD F4.3: kind order and numbered targets.
	describe("linker kind order and numbered targets", () => {
		const DEFAULT_ORDER = ["vocab", "grammar", "kanji"];

		it("defaults to vocab, grammar, kanji and no numbered targets", () => {
			const { linker } = defaultData().settings;
			expect(linker.kindOrder).toEqual(DEFAULT_ORDER);
			expect(linker.numberedTargets).toBe(false);
		});

		it("keeps enabled and excluded folders of data saved without the new keys and adds the defaults", () => {
			const data = migrated({ schemaVersion: 1, settings: { linker: { enabled: true, excludedFolders: ["Inbox"] } } });
			expect(data.schemaVersion).toBe(1);
			expect(data.settings.linker).toEqual({
				enabled: true,
				excludedFolders: ["Inbox"],
				kindOrder: DEFAULT_ORDER,
				numberedTargets: false,
				wordTypes: defaultData().settings.linker.wordTypes,
			});
		});

		it.each([["kanji", "grammar", "vocab"], ["grammar", "vocab", "kanji"]])("keeps the valid permutation %j", (...order) => {
			expect(migrated({ settings: { linker: { kindOrder: order } } }).settings.linker.kindOrder).toEqual(order);
		});

		it.each([
			["a missing kind", ["vocab", "grammar"]],
			["a duplicate kind", ["vocab", "vocab", "kanji"]],
			["an unknown kind", ["vocab", "grammar", "note"]],
			["an extra kind", ["vocab", "grammar", "kanji", "note"]],
			["an empty list", []],
			["a non-array", "vocab"],
			["a non-string item", ["vocab", "grammar", 3]],
		])("falls back to the default kind order for %s", (_label, kindOrder) => {
			expect(migrated({ settings: { linker: { kindOrder } } }).settings.linker.kindOrder).toEqual(DEFAULT_ORDER);
		});

		it.each(["yes", 1, null])("falls back to no numbered targets for %j", (numberedTargets) => {
			expect(migrated({ settings: { linker: { numberedTargets } } }).settings.linker.numberedTargets).toBe(false);
		});

		it("does not share the stored kind order with the raw data", () => {
			const kindOrder = ["kanji", "grammar", "vocab"];
			const data = migrated({ settings: { linker: { kindOrder } } });
			kindOrder.reverse();
			expect(data.settings.linker.kindOrder).toEqual(["kanji", "grammar", "vocab"]);
		});
	});

	// Spec 006 (word type colours) AC-3.1 / SDD Data Storage Changes.
	describe("linker word types", () => {
		const DEFAULT_WORD_TYPES = {
			enabled: true,
			verb: { enabled: true, color: null },
			noun: { enabled: true, color: null },
			adjective: { enabled: true, color: null },
			adverb: { enabled: true, color: null },
		};

		function wordTypesOf(wordTypes: unknown): ManabiData["settings"]["linker"]["wordTypes"] {
			return migrated({ settings: { linker: { wordTypes } } }).settings.linker.wordTypes;
		}

		// SDD AC-3.1 (spec 006).
		it("is on by default with all four word types on and theme colours", () => {
			expect(defaultData().settings.linker.wordTypes).toEqual(DEFAULT_WORD_TYPES);
		});

		it("reads data saved without word types as the defaults and keeps the other linker fields", () => {
			const data = migrated({
				settings: { linker: { enabled: false, excludedFolders: ["Inbox"], kindOrder: ["kanji", "vocab", "grammar"], numberedTargets: true } },
			});
			expect(data.settings.linker).toEqual({
				enabled: false,
				excludedFolders: ["Inbox"],
				kindOrder: ["kanji", "vocab", "grammar"],
				numberedTargets: true,
				wordTypes: DEFAULT_WORD_TYPES,
			});
		});

		it("merges partial word types per field", () => {
			expect(wordTypesOf({ enabled: false, noun: { color: "#112233" }, adverb: { enabled: false } })).toEqual({
				...DEFAULT_WORD_TYPES,
				enabled: false,
				noun: { enabled: true, color: "#112233" },
				adverb: { enabled: false, color: null },
			});
		});

		it.each(["yes", 1, null])("falls back to the default for a non-boolean enabled %j", (enabled) => {
			const wordTypes = wordTypesOf({ enabled, verb: { enabled } });
			expect(wordTypes.enabled).toBe(true);
			expect(wordTypes.verb.enabled).toBe(true);
		});

		it.each(["#AA3300", "#aa3300", "#09fF9a"])("keeps the colour %j", (color) => {
			expect(wordTypesOf({ adjective: { color } }).adjective.color).toBe(color);
		});

		it.each(["red", "#abc", "#AA33001", "AA3300", "#GG3300", "", 0xaa3300, true, {}])(
			"reads the invalid colour %j as the theme colour",
			(color) => {
				expect(wordTypesOf({ verb: { enabled: false, color } }).verb).toEqual({ enabled: false, color: null });
			},
		);

		it.each(["on", 1, [], null])("reads a non-record word types section %j as the defaults", (wordTypes) => {
			expect(wordTypesOf(wordTypes)).toEqual(DEFAULT_WORD_TYPES);
		});

		it("ignores unknown keys", () => {
			const wordTypes = wordTypesOf({ other: { enabled: false, color: "#000000" }, verb: { enabled: false, size: 3 }, extra: 1 });
			expect(wordTypes).toEqual({ ...DEFAULT_WORD_TYPES, verb: { enabled: false, color: null } });
		});
	});

	it("drops unknown keys at every level", () => {
		const data = migrated({
			schemaVersion: 1,
			exampleSetting: "default",
			settings: { unknown: 1, romaji: { enabled: false, extra: true }, folders: { attic: "A" } },
			ui: { lastVocabType: "verb", panelWidth: 3 },
			templates: { entries: { bogus: { writtenHash: "x", skippedHashes: [] } } },
		});
		expect(data).not.toHaveProperty("exampleSetting");
		expect(data.settings).not.toHaveProperty("unknown");
		expect(data.settings.romaji).not.toHaveProperty("extra");
		expect(data.settings.folders).not.toHaveProperty("attic");
		expect(data.ui).toEqual({ lastVocabType: "verb" });
		expect(data.templates.entries).toEqual({});
	});

	it.each([
		["a wrong primitive type", { settings: { tagRoot: 5 } }, (d: ManabiData) => d.settings.tagRoot, "manabi"],
		["a value outside an enum", { settings: { romaji: { style: "kunrei" } } }, (d: ManabiData) => d.settings.romaji.style, "doubled"],
		["an unknown open mode", { settings: { openAfterCreate: "window" } }, (d: ManabiData) => d.settings.openAfterCreate, "tab"],
		["an unknown direction", { settings: { flashcards: { direction: "back" } } }, (d: ManabiData) => d.settings.flashcards.direction, "both"],
		["an unknown init state", { initState: "maybe" }, (d: ManabiData) => d.initState, "never"],
		["an unknown vocab type", { ui: { lastVocabType: "particle" } }, (d: ManabiData) => d.ui.lastVocabType, "noun"],
		["a non-boolean linker flag", { settings: { linker: { enabled: "auto" } } }, (d: ManabiData) => d.settings.linker.enabled, null],
		["a non-object section", { settings: { romaji: "on" } }, (d: ManabiData) => d.settings.romaji.enabled, true],
		["an array section", { settings: { folders: ["a"] } }, (d: ManabiData) => d.settings.folders.vocab, DEFAULT_FOLDERS.vocab],
	])("falls back to the default for %s", (_label, raw, pick, expected) => {
		expect(pick(migrated(raw))).toEqual(expected);
	});

	it.each([
		["a non-array", { settings: { copyBookProperties: "banner" } }],
		["an array with a non-string", { settings: { copyBookProperties: ["banner", 3] } }],
	])("falls back to the default list for %s", (_label, raw) => {
		expect(migrated(raw).settings.copyBookProperties).toEqual(["banner", "icon"]);
	});

	it("falls back to the default sentence order when a part is unknown", () => {
		const data = migrated({ settings: { sentenceOrder: ["ja", "fr"] } });
		expect(data.settings.sentenceOrder).toEqual(["ja", "reading", "native", "en", "romaji"]);
	});

	it.each([
		["a non-string hash", { writtenHash: 1, skippedHashes: [] }],
		["a non-list of skipped hashes", { writtenHash: "a", skippedHashes: "b" }],
		["a non-object entry", "a"],
	])("drops a template entry with %s", (_label, entry) => {
		expect(migrated({ templates: { entries: { vocab: entry } } }).templates.entries).toEqual({});
	});

	it("drops only the unknown keys of a template entry", () => {
		const data = migrated({
			templates: { entries: { home: { writtenHash: "h", skippedHashes: [], extra: 1 } } },
		});
		expect(data.templates.entries).toEqual({ home: { writtenHash: "h", skippedHashes: [] } });
	});

	it("ignores hostile prototype keys at every level", () => {
		const hostile = '{"__proto__": {"polluted": true}, "constructor": {"polluted": true}}';
		const raw: unknown = JSON.parse(`{
			"__proto__": {"polluted": true}, "constructor": {"polluted": true},
			"settings": {
				"__proto__": {"polluted": true}, "constructor": {"polluted": true},
				"folders": ${hostile},
				"romaji": ${hostile}
			},
			"templates": {"entries": ${hostile}}
		}`);

		const result = migrate(raw);

		expect(result).toEqual({ newerVersion: false, data: defaultData() });
		expect(({} as Record<string, unknown>)["polluted"]).toBeUndefined();
		if (result.newerVersion) throw new Error("expected a current-version result");
		expect(Object.keys(result.data.settings.folders)).toEqual(Object.keys(DEFAULT_FOLDERS));
	});

	it("falls back to nested defaults for wrongly typed nested values", () => {
		const data = migrated({ settings: { folders: { vocab: 5 }, icons: { ja: 1 } } });
		expect(data.settings.folders.vocab).toBe(DEFAULT_FOLDERS.vocab);
		expect(data.settings.icons.ja).toBe("🇯🇵");
	});

	it("keeps one template folder setting: folders.templates", () => {
		expect(defaultData().settings).not.toHaveProperty("templateFolder");
		expect(defaultData().settings.folders.templates).toBe(DEFAULT_FOLDERS.templates);
	});

	it("folds a legacy templateFolder into folders.templates, where it wins", () => {
		const data = migrated({ settings: { templateFolder: "Legacy", folders: { templates: "Other", vocab: "V" } } });
		expect(data.settings.folders.templates).toBe("Legacy");
		expect(data.settings.folders.vocab).toBe("V");
		expect(data.settings).not.toHaveProperty("templateFolder");
	});

	it("folds a legacy templateFolder when no folders were stored", () => {
		const data = migrated({ settings: { templateFolder: "サポート/テンプレート".normalize("NFD") } });
		expect(data.settings.folders.templates).toBe("サポート/テンプレート");
		expect(data.settings.folders.vocab).toBe(DEFAULT_FOLDERS.vocab);
	});

	it.each([5, null, ["x"]])("ignores a legacy templateFolder of the wrong type %j", (templateFolder) => {
		const data = migrated({ settings: { templateFolder, folders: { templates: "Kept" } } });
		expect(data.settings.folders.templates).toBe("Kept");
	});

	it("does not mutate the raw data while folding the legacy templateFolder", () => {
		const raw = { settings: { templateFolder: "Legacy", folders: { templates: "Other" } } };
		migrated(raw);
		expect(raw).toEqual({ settings: { templateFolder: "Legacy", folders: { templates: "Other" } } });
	});

	it("readStoredSettings reads known settings of any data with the migrate rules", () => {
		const settings = readStoredSettings({ tagRoot: "jp", romaji: { style: "macron", future: 1 }, newSection: {}, templateFolder: "T" });
		expect(settings.tagRoot).toBe("jp");
		expect(settings.romaji).toEqual({ enabled: true, style: "macron", kanaAssist: false });
		expect(settings.folders.templates).toBe("T");
		expect(settings).not.toHaveProperty("newSection");
		expect(readStoredSettings(undefined)).toEqual(defaultData().settings);
	});

	it("normalises stored folder names to NFC", () => {
		const nfd = "語彙 - ごい".normalize("NFD");
		expect(nfd).not.toBe(nfd.normalize("NFC"));
		const data = migrated({ settings: { folders: { vocab: nfd } } });
		expect(data.settings.folders.vocab).toBe(nfd.normalize("NFC"));
	});

	it("ignores the pre-release bannerPrefixes key", () => {
		const data = migrated({ settings: { bannerPrefixes: ["cover"], copyBookProperties: ["banner"] } });
		expect(data.settings.copyBookProperties).toEqual(["banner"]);
		expect(data.settings).not.toHaveProperty("bannerPrefixes");
		expect(migrated({ settings: { bannerPrefixes: "x" } }).settings.copyBookProperties).toEqual(["banner", "icon"]);
	});

	it("does not share arrays with the raw data", () => {
		const raw = { settings: { copyBookProperties: ["banner"] } };
		const data = migrated(raw);
		data.settings.copyBookProperties.push("icon");
		expect(raw.settings.copyBookProperties).toEqual(["banner"]);
	});

	it.each([2, 99])("returns data of the newer schema version %i untouched, flagged", (version) => {
		const raw = { schemaVersion: version, settings: { tagRoot: 5 }, future: true };
		const result = migrate(raw);
		expect(result.newerVersion).toBe(true);
		expect(result.data).toBe(raw);
		expect(raw).toEqual({ schemaVersion: version, settings: { tagRoot: 5 }, future: true });
	});

	it.each([1, 0, "2", undefined])("treats schema version %j as current", (schemaVersion) => {
		const result = migrate({ schemaVersion, settings: { tagRoot: "x" } });
		expect(result.newerVersion).toBe(false);
		expect(result.data).toMatchObject({ schemaVersion: 1, settings: { tagRoot: "x" } });
	});
});

describe("reviews settings", () => {
	const allKinds = { vocab: true, kanji: true, grammar: true, note: true };

	it("RV-2.1 defaults to enabled, the fukushuu tag and all four kinds", () => {
		expect(defaultData().settings.reviews).toEqual({ enabled: true, tag: "fukushuu", kinds: allKinds });
	});

	it("fills the reviews defaults when stored settings have no reviews section", () => {
		const data = migrated({ schemaVersion: 1, settings: { tagRoot: "jp" } });
		expect(data.settings.reviews).toEqual(defaultData().settings.reviews);
		expect(data.schemaVersion).toBe(SCHEMA_VERSION);
	});

	it("merges partial kinds per key", () => {
		const data = migrated({ settings: { reviews: { tag: "r", kinds: { grammar: false } } } });
		expect(data.settings.reviews).toEqual({ enabled: true, tag: "r", kinds: { ...allKinds, grammar: false } });
	});

	it("falls back per key for wrong types", () => {
		const data = migrated({ settings: { reviews: { enabled: "yes", tag: 3, kinds: { vocab: "no", kanji: false } } } });
		expect(data.settings.reviews).toEqual({ enabled: true, tag: "fukushuu", kinds: { ...allKinds, kanji: false } });
	});

	it.each([["a non-object", "all"], ["an array", [false]], ["null", null]])("falls back to all kinds for %s", (_label, kinds) => {
		expect(migrated({ settings: { reviews: { kinds } } }).settings.reviews.kinds).toEqual(allKinds);
	});

	it("drops unknown keys of reviews and kinds", () => {
		const data = migrated({ settings: { reviews: { extra: 1, kinds: { exercise: false, note: false } } } });
		expect(data.settings.reviews).not.toHaveProperty("extra");
		expect(data.settings.reviews.kinds).toEqual({ ...allKinds, note: false });
	});
});
