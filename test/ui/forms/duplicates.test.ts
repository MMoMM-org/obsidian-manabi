/** Advisory duplicate check and planned save path (PRD AC-2.5, AC-2.6, AC-4.3, AC-6.5). */

import { describe, expect, it } from "vitest";
import { makeApp } from "../../helpers/makeApp";
import { chapterNote, tracedIndex } from "../../kinds/bookIndex";
import { settingsWith } from "../../kinds/fixtures";
import { createIndexStore } from "../../../src/core/index/store";
import { PROP, kindTag, vocabTag } from "../../../src/core/schema";
import { bookKind } from "../../../src/kinds/book";
import { chapterKind } from "../../../src/kinds/chapter";
import { kanjiKind } from "../../../src/kinds/kanji";
import { classifier } from "../../../src/kinds/registry";
import { vocabKind } from "../../../src/kinds/vocab";
import { FolderRoles } from "../../../src/services/FolderRoles";
import { duplicateNotice, findDuplicates, plannedPath, plannedPathText, sanitisedNameNote } from "../../../src/ui/forms/duplicates";

const settings = settingsWith({ folders: { vocab: "Vocab", kanji: "Kanji" } });

function wordIndex(state: "ready" | "building" = "ready") {
	const store = createIndexStore({ classify: classifier(settings), propWhitelist: [] });
	store.upsert({ path: "Vocab/食べる.md", mtime: 1, tags: [vocabTag("manabi", "verb")], frontmatter: { aliases: ["たべる"] } });
	store.upsert({ path: "Kanji/食.md", mtime: 1, tags: [kindTag("manabi", "kanji")], frontmatter: {} });
	if (state === "ready") store.markReady();
	return store;
}

describe("findDuplicates / duplicateNotice", () => {
	it("AC-2.6 finds a same-kind note by title and by alias, with Create anyway", () => {
		const kind = vocabKind(settings);
		const byTitle = duplicateNotice(kind, { title: "食べる" }, findDuplicates(kind, { title: "食べる" }, wordIndex()));
		expect(byTitle).toMatchObject({ message: "A vocab note “食べる” already exists.", createAnyway: true });
		const byAlias = duplicateNotice(kind, { title: "たべる" }, findDuplicates(kind, { title: "たべる" }, wordIndex()));
		expect(byAlias?.message).toBe("A vocab note “食べる” already exists (matched by alias “たべる”).");
		expect(byAlias?.signature).not.toBe(byTitle?.signature);
	});

	it("AC-4.3 a kanji duplicate offers only Open existing", () => {
		const kind = kanjiKind(settings);
		const notice = duplicateNotice(kind, { title: "食" }, findDuplicates(kind, { title: "食" }, wordIndex()));
		expect(notice).toMatchObject({ message: "A kanji note for 食 already exists.", createAnyway: false });
		expect(notice?.existing.path).toBe("Kanji/食.md");
	});

	it("AC-6.5 an existing chapter number is reported first", () => {
		const kind = chapterKind(settings);
		const values = { [PROP.bookCode]: "GenSV1", [PROP.chapterNo]: "0", title: "Intro" };
		const notice = duplicateNotice(kind, values, findDuplicates(kind, values, tracedIndex([chapterNote("GenSV1", 3, "GenSV1C03", "x")])));
		expect(notice?.message).toBe("Chapter 0 already exists in this book (GenSV1C00 - Introduction). Create a second one anyway?");
	});

	it("reports nothing while the index builds, for no hit and for codes checked at the field", () => {
		const kind = vocabKind(settings);
		expect(findDuplicates(kind, { title: "食べる" }, wordIndex("building"))).toEqual([]);
		expect(duplicateNotice(kind, { title: "飲む" }, findDuplicates(kind, { title: "飲む" }, wordIndex()))).toBeNull();
		const book = bookKind(settings);
		const hits = findDuplicates(book, { title: "Other", [PROP.bookCode]: "GenSV1" }, tracedIndex());
		expect(hits.map((h) => h.key.space)).toEqual([]);
	});
});

describe("plannedPath", () => {
	const folders = (files: Record<string, string> = {}) => new FolderRoles(makeApp({ files }) as never, () => settings);

	it("AC-2.9 is the role folder plus the sanitised name", () => {
		const p = plannedPath(vocabKind(settings), { title: "食べる/飲む" }, null, folders());
		expect(plannedPathText(p)).toBe("Vocab/食べる飲む.md");
	});

	it("numbers the name on a real path collision only", () => {
		const p = plannedPath(vocabKind(settings), { title: "食べる" }, null, folders({ "Vocab/食べる.md": "" }));
		expect(plannedPathText(p)).toBe("Vocab/食べる 2.md");
	});

	it("shows … without a name and the folder error for invalid folder settings", () => {
		expect(plannedPathText(plannedPath(vocabKind(settings), {}, null, folders()))).toBe("Vocab/…");
		const bad = new FolderRoles(makeApp() as never, () => settingsWith({ folders: { vocab: "a:b" } }));
		expect(plannedPath(vocabKind(settings), { title: "x" }, null, bad).error).not.toBeNull();
	});
});

describe("sanitisedNameNote", () => {
	it("AC-2.5 names the removed characters and the saved name", () => {
		expect(sanitisedNameNote("食べる/飲む")).toBe("“/” is not allowed in file names; the note will be saved as 食べる飲む.md");
		expect(sanitisedNameNote("a:b?")).toBe("“:”, “?” are not allowed in file names; the note will be saved as ab.md");
		expect(sanitisedNameNote("CON")).toBe("This title is changed for the file name; the note will be saved as CON_.md");
		expect(sanitisedNameNote("///")).toBe("Nothing is left of this title after removing characters not allowed in file names.");
	});

	it("is null for a clean or empty title", () => {
		expect(sanitisedNameNote("食べる")).toBeNull();
		expect(sanitisedNameNote("  ")).toBeNull();
	});
});
