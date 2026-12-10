/** Dotted setting keys (SDD ADR-10): `romaji.style` reads and writes one leaf of `Settings`. */

import { describe, expect, it } from "vitest";
import { DEFAULT_FOLDERS, defaultData, type FolderRole } from "../../../src/core/settings";
import { validateFolderSetting } from "../../../src/services/FolderRoles";
import { readSetting, writeSetting } from "../../../src/ui/settings/settingPath";

describe("readSetting", () => {
	it("reads top-level and nested leaves", () => {
		const s = defaultData().settings;
		expect(readSetting(s, "tagRoot")).toBe("manabi");
		expect(readSetting(s, "romaji.style")).toBe("doubled");
		expect(readSetting(s, "linker.enabled")).toBeNull();
		expect(readSetting(s, "folders.home")).toBe("");
	});

	it.each(["nope", "romaji.nope", "romaji.style.x", "__proto__", "romaji.__proto__", "constructor", "", "romaji."])(
		"reads nothing for %j",
		(key) => {
			expect(readSetting(defaultData().settings, key)).toBeUndefined();
		},
	);

	it.each(["reviews.enabled", "reviews.tag", "reviews.kinds.vocab", "reviews.kinds.kanji", "reviews.kinds.grammar", "reviews.kinds.note"])(
		"resolves the reviews leaf %s",
		(key) => {
			expect(readSetting(defaultData().settings, key)).toBeDefined();
		},
	);

	it("does not hand out the reviews kinds record", () => {
		expect(readSetting(defaultData().settings, "reviews.kinds")).toBeUndefined();
	});

	it("does not hand out a whole section", () => {
		expect(readSetting(defaultData().settings, "romaji")).toBeUndefined();
	});
});

describe("writeSetting", () => {
	it("writes one leaf in place and leaves the rest", () => {
		const s = defaultData().settings;
		const romaji = s.romaji;

		expect(writeSetting(s, "romaji.style", "macron")).toBe(true);

		expect(s.romaji).toBe(romaji);
		expect(s.romaji).toEqual({ enabled: true, style: "macron", kanaAssist: false });
	});

	it.each<[string, unknown]>([
		["tagRoot", 5],
		["romaji.style", "kunrei"],
		["openAfterCreate", "window"],
		["flashcards.direction", "back"],
		["romaji.enabled", "yes"],
		["linker.enabled", "auto"],
		["sentenceOrder", ["ja", "fr"]],
		["copyBookProperties", ["a", 1]],
		["linker.kindOrder", ["vocab", "vocab", "kanji"]],
		["linker.kindOrder", ["vocab", "grammar"]],
		["linker.numberedTargets", "yes"],
		["romaji", { style: "macron" }],
		["nope", "x"],
		["romaji.__proto__", "x"],
		["__proto__.polluted", "x"],
	])("rejects %s = %j and changes nothing", (key, value) => {
		const s = defaultData().settings;
		expect(writeSetting(s, key, value)).toBe(false);
		expect(s).toEqual(defaultData().settings);
		expect(({} as Record<string, unknown>)["polluted"]).toBeUndefined();
	});

	it.each<[string, unknown]>([
		["linker.enabled", true],
		["linker.enabled", null],
		["sentenceOrder", ["en", "ja"]],
		["linker.excludedFolders", ["Inbox"]],
		["linker.kindOrder", ["kanji", "grammar", "vocab"]],
		["linker.numberedTargets", true],
		["icons.ja", "JP"],
		["icons.native", "🇩🇪"],
	])("accepts %s = %j", (key, value) => {
		const s = defaultData().settings;
		expect(writeSetting(s, key, value)).toBe(true);
		expect(readSetting(s, key)).toEqual(value);
	});

	it("stores folders in NFC", () => {
		const s = defaultData().settings;
		expect(writeSetting(s, "folders.vocab", "語彙".normalize("NFD"))).toBe(true);
		expect(s.folders.vocab).toBe("語彙");
	});

	it.each(Object.keys(DEFAULT_FOLDERS) as FolderRole[])("stores the folder validateFolderSetting returns for folders.%s (the change dialog relies on it)", (role) => {
		const check = validateFolderSetting(role, "New/語彙/".normalize("NFD"));
		if (!check.ok) throw new Error(check.error.message);
		const s = defaultData().settings;

		expect(writeSetting(s, `folders.${role}`, check.value)).toBe(true);
		expect(s.folders[role]).toBe("New/語彙");
	});

	it("stores the vault root validateFolderSetting returns for folders.home", () => {
		const check = validateFolderSetting("home", " ");
		if (!check.ok) throw new Error(check.error.message);
		const s = defaultData().settings;
		s.folders.home = "Home";

		expect(writeSetting(s, "folders.home", check.value)).toBe(true);
		expect(s.folders.home).toBe("");
	});

	it("does not share a written list with the caller", () => {
		const s = defaultData().settings;
		const list = ["Inbox"];
		writeSetting(s, "linker.excludedFolders", list);
		list.push("x");
		expect(s.linker.excludedFolders).toEqual(["Inbox"]);
	});
});
