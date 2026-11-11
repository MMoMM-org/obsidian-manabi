/** Own-note kind (PRD AC-5.3, AC-5.4; SDD Data Storage Changes, note row and classification). */

import { describe, expect, it } from "vitest";
import { createFormStore } from "../../src/core/form/store";
import { PROP, kindTag, noteTag } from "../../src/core/schema";
import type { Settings } from "../../src/core/settings";
import type { FieldDef, FormMode, IndexReader, KindId, NoteSummary, Value } from "../../src/core/types";
import { NOTE_FOLDER_FIELD, NOTE_SUBTAG_FIELD, noteKind } from "../../src/kinds/note";
import { TITLE_FIELD } from "../../src/kinds/shared";
import { emptyIndex, manualClock, portsFor, settingsWith } from "./fixtures";

const NOTES = "Personal/Notes";
const settings = settingsWith({ folders: { notes: NOTES } });

function summary(tags: string[], kind: KindId | null = "note"): NoteSummary {
	return { path: `${NOTES}/${tags.join("+")}.md`, kind, title: "t", mtime: 0, handsoff: false, tags, aliases: [], props: {} };
}

function indexOf(notes: NoteSummary[]): IndexReader {
	return { ...emptyIndex, state: "ready", byKind: (k) => notes.filter((n) => n.kind === k) };
}

const personal = indexOf([
	summary(["manabi/note/tips_tricks"]),
	summary(["#manabi/note/counting-rules", "other"]),
	summary(["manabi/note/Grammar", "manabi/book/gensv1"]),
	summary(["manabi/note/grammar"]),
	summary(["manabi/note/counting-rules"]),
	summary(["manabi/note"]),
	summary(["manabi/note/exercise"]),
	summary(["manabi/note/deep/nested"]),
	summary(["manabi/notes/x", "jp/note/foreign"]),
	summary(["manabi/note/vocab-only"], "vocab"),
]);

function storeOf(
	opts: { s?: Settings; mode?: FormMode; index?: IndexReader; values?: Record<string, Value | undefined> } = {},
) {
	const s = opts.s ?? settings;
	const { schedule } = manualClock();
	return createFormStore({
		mode: opts.mode ?? "create",
		fields: noteKind(s).fields,
		settings: s,
		ports: portsFor(s),
		index: opts.index ?? personal,
		schedule,
		values: opts.values,
	});
}

function fieldOf(id: string, s: Settings = settings): FieldDef {
	const f = noteKind(s).fields.find((x) => x.id === id);
	if (!f) throw new Error(`missing field ${id}`);
	return f;
}

function suggestions(query: string | undefined, index: IndexReader = personal, s: Settings = settings): string[] {
	const f = fieldOf(NOTE_SUBTAG_FIELD, s);
	if (f.type !== "combobox") throw new Error("not a combobox");
	return f.suggest(storeOf({ s, index, values: { [NOTE_SUBTAG_FIELD]: query } }).state(), index);
}

describe("noteKind fields", () => {
	it("AC-5.3 has title, personal tag and description in the main group, in mockup order, then the folder", () => {
		expect(noteKind(settings).fields.map((f) => [f.id, f.group, f.label])).toEqual([
			[TITLE_FIELD, "main", "Title"],
			[NOTE_SUBTAG_FIELD, "main", "Personal tag"],
			[PROP.description, "main", "Description"],
			[NOTE_FOLDER_FIELD, "main", "Folder"],
		]);
	});

	it("AC-5.3 the new-tag row names the full tag that will be written", () => {
		const f = fieldOf(NOTE_SUBTAG_FIELD);
		if (f.type !== "combobox") throw new Error("not a combobox");
		expect(f.newLabel?.("Counting Rules")).toBe("Create new tag “manabi/note/counting-rules”");
	});

	it("AC-5.3 the personal tag is an optional create-only combobox that accepts new text", () => {
		const f = fieldOf(NOTE_SUBTAG_FIELD);
		expect(f).toMatchObject({ type: "combobox", allowNew: true, modes: ["create"] });
		expect(f.help).toBe("Suggests existing personal tags as you type; Enter on the last row creates a new one.");
		const store = storeOf();
		store.set(TITLE_FIELD, "Counting rules");
		expect(store.flags(NOTE_SUBTAG_FIELD).required).toBe(false);
		expect(store.canSubmit()).toBe(true);
		store.set(NOTE_SUBTAG_FIELD, "brand new");
		expect(store.canSubmit()).toBe(true);
	});
});

describe("noteKind personal-tag suggestions", () => {
	it("AC-5.3 suggests existing R/note/<sub> sub-tags of own notes, deduplicated, lowercased and sorted", () => {
		expect(suggestions(undefined)).toEqual(["counting-rules", "grammar", "tips_tricks"]);
		expect(suggestions("")).toEqual(["counting-rules", "grammar", "tips_tricks"]);
	});

	it("AC-5.3 filters by the typed text, case-insensitively", () => {
		expect(suggestions("count")).toEqual(["counting-rules"]);
		expect(suggestions(" GRAM")).toEqual(["grammar"]);
		expect(suggestions("zzz")).toEqual([]);
	});

	it("AC-5.3 matches typed text the way it would be written back as a tag", () => {
		expect(suggestions("Counting Rules")).toEqual(["counting-rules"]);
	});

	it("AC-5.3 never suggests the reserved exercise sub-tag or nested tags it cannot write back", () => {
		const all = suggestions(undefined);
		expect(all).not.toContain("exercise");
		expect(all.some((t) => t.includes("/"))).toBe(false);
	});

	it("reads tags written with a leading #", () => {
		expect(suggestions(undefined, indexOf([summary(["#manabi/note/hashed"])]))).toEqual(["hashed"]);
	});

	it("uses the configured tag root", () => {
		const jp = settingsWith({ tagRoot: "jp" });
		expect(suggestions(undefined, personal, jp)).toEqual(["foreign"]);
	});

	it("suggests nothing when there are no own notes", () => {
		expect(suggestions(undefined, indexOf([]))).toEqual([]);
	});
});

describe("noteKind personal-tag validation", () => {
	it.each([["exercise"], ["Exercise"], [" exercise "]])("AC-5.3 rejects the reserved sub-tag %j", (sub) => {
		const store = storeOf();
		store.set(TITLE_FIELD, "x");
		store.set(NOTE_SUBTAG_FIELD, sub);
		expect(store.errors()[NOTE_SUBTAG_FIELD]).toEqual({
			code: "note-subtag-reserved",
			message: "“exercise” is reserved for exercises; choose another tag.",
			severity: "error",
		});
		expect(store.canSubmit()).toBe(false);
	});

	it("rejects a tag that has no letters left after cleaning", () => {
		const store = storeOf();
		store.set(TITLE_FIELD, "x");
		store.set(NOTE_SUBTAG_FIELD, "#/?");
		expect(store.errors()[NOTE_SUBTAG_FIELD]).toEqual({
			code: "note-subtag-invalid",
			message: "Enter a tag name with letters or digits.",
			severity: "error",
		});
	});

	it("accepts an empty tag and an exercise-like longer name", () => {
		const store = storeOf();
		store.set(TITLE_FIELD, "x");
		store.set(NOTE_SUBTAG_FIELD, "exercises");
		expect(store.errors()[NOTE_SUBTAG_FIELD]).toBeUndefined();
		store.set(NOTE_SUBTAG_FIELD, "");
		expect(store.errors()[NOTE_SUBTAG_FIELD]).toBeUndefined();
		store.set(NOTE_SUBTAG_FIELD, "   ");
		expect(store.errors()[NOTE_SUBTAG_FIELD]).toBeUndefined();
	});
});

describe("noteKind tags", () => {
	const tags = (v: Record<string, Value | undefined>, root = "manabi") => noteKind(settings).kindTags(v, root);

	it("tags R/note when there is neither a personal tag nor a sub-folder", () => {
		expect(tags({})).toEqual([kindTag("manabi", "note")]);
		expect(tags({ [NOTE_SUBTAG_FIELD]: " ", [NOTE_FOLDER_FIELD]: NOTES })).toEqual(["manabi/note"]);
	});

	it("AC-5.3 tags R/note/<slug> for a picked or new personal tag", () => {
		expect(tags({ [NOTE_SUBTAG_FIELD]: "Counting Rules" })).toEqual([noteTag("manabi", "Counting Rules")]);
		expect(tags({ [NOTE_SUBTAG_FIELD]: "grammar" }, "jp")).toEqual(["jp/note/grammar"]);
	});

	it("AC-5.4 adds R/note/<subfolder slug> when created in a sub-folder of the notes folder", () => {
		expect(tags({ [NOTE_FOLDER_FIELD]: `${NOTES}/Tips Tricks` })).toEqual(["manabi/note/tips-tricks"]);
		expect(tags({ [NOTE_FOLDER_FIELD]: `${NOTES}/Kanji/Radicals/` })).toEqual(["manabi/note/kanji"]);
		expect(tags({ [NOTE_FOLDER_FIELD]: ` ${NOTES}/Kanji// ` })).toEqual(["manabi/note/kanji"]);
	});

	it("AC-5.4 adds both the personal tag and the sub-folder tag, once each", () => {
		expect(tags({ [NOTE_SUBTAG_FIELD]: "grammar", [NOTE_FOLDER_FIELD]: `${NOTES}/Kanji` })).toEqual([
			"manabi/note/grammar",
			"manabi/note/kanji",
		]);
		expect(tags({ [NOTE_SUBTAG_FIELD]: "Kanji", [NOTE_FOLDER_FIELD]: `${NOTES}/kanji` })).toEqual(["manabi/note/kanji"]);
	});

	it("AC-5.4 adds no sub-folder tag outside the notes folder, for a look-alike prefix or a reserved name", () => {
		expect(tags({ [NOTE_FOLDER_FIELD]: "Elsewhere/Kanji" })).toEqual(["manabi/note"]);
		expect(tags({ [NOTE_FOLDER_FIELD]: `${NOTES}-old/Kanji` })).toEqual(["manabi/note"]);
		expect(tags({ [NOTE_FOLDER_FIELD]: `${NOTES}/Exercise` })).toEqual(["manabi/note"]);
		expect(tags({ [NOTE_FOLDER_FIELD]: `${NOTES}/#?` })).toEqual(["manabi/note"]);
	});

	it("AC-5.4 matches NFD folder paths against the NFC notes folder", () => {
		const s = settingsWith({ folders: { notes: "ノート" } });
		const nfd = "ノート/ギター".normalize("NFD");
		expect(noteKind(s).kindTags({ [NOTE_FOLDER_FIELD]: nfd }, "manabi")).toEqual(["manabi/note/ギター"]);
	});

	it("AC-5.4 treats every folder as a sub-folder when the notes folder is the vault root", () => {
		const root = settingsWith({ folders: { notes: "" } });
		expect(noteKind(root).kindTags({ [NOTE_FOLDER_FIELD]: "Ideas/Old" }, "manabi")).toEqual(["manabi/note/ideas"]);
		expect(noteKind(root).folder.sub?.({ [NOTE_FOLDER_FIELD]: "Ideas/Old" }, null, root)).toBe("Ideas/Old");
	});
});

describe("noteKind folder", () => {
	const sub = (folder: Value | undefined) => noteKind(settings).folder.sub?.({ [NOTE_FOLDER_FIELD]: folder }, null, settings);

	it("AC-5.4 saves into the chosen sub-folder of the notes folder", () => {
		expect(noteKind(settings).folder.role).toBe("notes");
		expect(sub(`${NOTES}/Kanji/Radicals/`)).toBe("Kanji/Radicals");
		expect(sub(`${NOTES}/ Tips `)).toBe("Tips");
	});

	it("saves into the notes folder itself otherwise", () => {
		expect(sub(undefined)).toBe("");
		expect(sub(NOTES)).toBe("");
		expect(sub(`${NOTES}/`)).toBe("");
		expect(sub("Elsewhere/Kanji")).toBe("");
		expect(sub(`${NOTES}/../Secret`)).toBe("");
	});

	it("shows the folder only when one was given, as read-only text in create mode", () => {
		const f = fieldOf(NOTE_FOLDER_FIELD);
		expect(f).toMatchObject({ type: "readonly", modes: ["create"] });
		const empty = storeOf();
		expect(empty.flags(NOTE_FOLDER_FIELD).visible).toBe(false);
		expect(storeOf({ values: { [NOTE_FOLDER_FIELD]: "  " } }).flags(NOTE_FOLDER_FIELD).visible).toBe(false);
		const given = storeOf({ values: { [NOTE_FOLDER_FIELD]: `${NOTES}/Kanji` } });
		expect(given.flags(NOTE_FOLDER_FIELD).visible).toBe(true);
		if (f.type === "readonly") expect(f.compute(given.state(), settings)).toBe(`${NOTES}/Kanji`);
		if (f.type === "readonly") expect(f.compute(empty.state(), settings)).toBe("");
		expect(f.out).toBeUndefined();
	});

	it("shows an invalid sub-folder path as an error at the field", () => {
		const store = storeOf({ values: { [TITLE_FIELD]: "x", [NOTE_FOLDER_FIELD]: `${NOTES}/../Secret` } });
		expect(store.errors()[NOTE_FOLDER_FIELD]).toEqual({
			code: "path-invalid",
			message: "This folder cannot be used: folder names must not be empty, “.” or “..”.",
			severity: "error",
		});
		expect(store.canSubmit()).toBe(false);
		for (const folder of ["Elsewhere", `${NOTES}//`, `${NOTES}/Kanji//`]) {
			const fine = storeOf({ values: { [TITLE_FIELD]: "x", [NOTE_FOLDER_FIELD]: folder } });
			expect(fine.errors()[NOTE_FOLDER_FIELD]).toBeUndefined();
		}
	});
});

describe("noteKind", () => {
	it("has the note identity, title filename, context inheritance and a type-wide name duplicate key", () => {
		const kind = noteKind(settings);
		expect(kind).toMatchObject({ id: "note", label: "Note", folder: { role: "notes" }, context: { inherit: true } });
		expect(kind.icon).not.toBe("");
		expect(kind.filename({ [TITLE_FIELD]: "Counting rules" })).toBe("Counting rules");
		expect(kind.filename({})).toBe("");
		expect(kind.duplicate({ [TITLE_FIELD]: "Counting rules" })).toEqual([
			{ space: "name", value: "Counting rules", kinds: ["note"] },
		]);
		expect(kind.duplicate({})).toEqual([]);
	});

	it("uses the stable field ids subtag and folder (prefill and draft keys)", () => {
		expect([NOTE_SUBTAG_FIELD, NOTE_FOLDER_FIELD]).toEqual(["subtag", "folder"]);
	});

	it("keeps the same field ids for any settings", () => {
		const other = settingsWith({ tagRoot: "jp", folders: { notes: "" }, languages: { english: false } });
		expect(noteKind(other).fields.map((f) => f.id)).toEqual(noteKind(settings).fields.map((f) => f.id));
	});
});
