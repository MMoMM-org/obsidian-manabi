/** Form store (SDD "User Interface & UX" state + field flags; ADR-9 drafts). */

import { describe, expect, it } from "vitest";
import { parseDraft } from "../../../src/core/form/draft";
import { createFormStore, type FormStoreOptions } from "../../../src/core/form/store";
import type { FieldDef, IndexReader, Ports, Value } from "../../../src/core/types";
import type { Settings } from "../../../src/core/settings";

const settings = { tagRoot: "manabi" } as Settings;
const index = { state: "ready" } as IndexReader;
const ports = { settings, translate: { isAvailable: () => true, translate: () => Promise.resolve({ ok: false, reason: "missing" }) } } as Ports;

function text(id: string, extra: Partial<FieldDef> = {}): FieldDef {
	return { id, label: id[0]!.toUpperCase() + id.slice(1), modes: ["create", "edit"], group: "main", type: "text", ...extra } as FieldDef;
}

/** romaji = reading upper-cased: a stand-in for the real converter. */
const romajiField = text("romaji", {
	derive: { deps: ["reading"], sync: (s) => (typeof s.values.reading === "string" && s.values.reading ? s.values.reading.toUpperCase() : undefined) },
});

const schedule: FormStoreOptions["schedule"] = (fn, ms) => {
	const handle = setTimeout(fn, ms);
	return () => clearTimeout(handle);
};

function makeStore(fields: FieldDef[], extra: Partial<FormStoreOptions> = {}) {
	return createFormStore({ mode: "create", fields, settings, ports, index, schedule, ...extra });
}

interface Deferred {
	resolve: (v: Value | undefined) => void;
	reject: (e: unknown) => void;
	text: unknown;
}

function asyncTranslator() {
	const calls: Deferred[] = [];
	const field = text("meaning", {
		derive: {
			deps: ["title"],
			async: (s) =>
				new Promise<Value | undefined>((resolve, reject) => {
					calls.push({ resolve, reject, text: s.values.title });
				}),
		},
	});
	return { calls, field };
}

const flush = () => new Promise<void>((r) => setTimeout(r, 0));

describe("form store provenance", () => {
	it("AC-7.5 moves a field empty → auto → user and never replaces an edited romaji", () => {
		const store = makeStore([text("reading"), romajiField]);
		expect(store.state().source.romaji).toBe("empty");

		store.set("reading", "たべる");
		expect(store.state().values.romaji).toBe("たべる".toUpperCase());
		expect(store.state().source.romaji).toBe("auto");

		store.set("romaji", "taberu");
		expect(store.state().source.romaji).toBe("user");

		store.set("reading", "のむ");
		expect(store.state().values.romaji).toBe("taberu");
		expect(store.state().source.romaji).toBe("user");
	});

	it("marks user input as user and a deriving dep as user", () => {
		const store = makeStore([text("reading"), romajiField]);
		store.set("reading", "たべる");
		expect(store.state().source.reading).toBe("user");
	});

	it("clearing a user field returns it to empty and re-enables auto-fill", () => {
		const store = makeStore([text("reading"), romajiField]);
		store.set("reading", "たべる");
		store.set("romaji", "taberu");
		store.set("romaji", "  ");
		expect(store.state().source.romaji).toBe("empty");

		store.set("reading", "のむ");
		expect(store.state().values.romaji).toBe("のむ".toUpperCase());
		expect(store.state().source.romaji).toBe("auto");
	});

	it.each<[string, Value | undefined]>([
		["undefined", undefined],
		["empty string", ""],
		["whitespace", " \t"],
		["empty list", []],
	])("treats %s as empty", (_, value) => {
		const store = makeStore([text("note")]);
		store.set("note", value);
		expect(store.state().source.note).toBe("empty");
	});

	it("treats false and 0 as values", () => {
		const store = makeStore([text("flag"), text("count")]);
		store.set("flag", false);
		store.set("count", 0);
		expect(store.state().source).toMatchObject({ flag: "user", count: "user" });
	});

	it("an empty derivation result empties an auto field", () => {
		const store = makeStore([text("reading"), romajiField]);
		store.set("reading", "たべる");
		store.set("reading", "");
		expect(store.state().values.romaji).toBeUndefined();
		expect(store.state().source.romaji).toBe("empty");
	});

	it("initial values count as user unless a source is given", () => {
		const store = makeStore([text("reading"), romajiField], {
			values: { reading: "たべる", romaji: "tabe" },
			source: { romaji: "auto" },
		});
		expect(store.state().source.reading).toBe("user");
		expect(store.state().values.romaji).toBe("たべる".toUpperCase());
		expect(store.state().source.romaji).toBe("auto");
	});
});

describe("form store sync derivations", () => {
	it("run only when a dep changes", () => {
		let runs = 0;
		const field = text("out", { derive: { deps: ["a"], sync: () => (runs++, "x") } });
		const store = makeStore([text("a"), text("b"), field]);
		const initial = runs;
		store.set("b", "1");
		expect(runs).toBe(initial);
		store.set("a", "1");
		expect(runs).toBe(initial + 1);
	});

	it("cascade through auto fields", () => {
		const shout = text("shout", { derive: { deps: ["romaji"], sync: (s) => (s.values.romaji ? `${String(s.values.romaji)}!` : undefined) } });
		const store = makeStore([text("reading"), romajiField, shout]);
		store.set("reading", "かな");
		expect(store.state().values.shout).toBe("かな".toUpperCase() + "!");
	});

	it("receive settings and recomputed facts", () => {
		const field = text("out", { derive: { deps: ["title"], sync: (s, st) => `${st.tagRoot}:${String(s.facts.long)}` } });
		const store = makeStore([text("title"), field], { facts: (v) => ({ long: String(v.title ?? "").length > 2 }) });
		store.set("title", "abcd");
		expect(store.state().facts).toEqual({ long: true });
		expect(store.state().values.out).toBe("manabi:true");
	});

	it("receive the index reader, so a value can depend on existing notes", () => {
		const seen: IndexReader[] = [];
		const field = text("out", { derive: { deps: ["title"], sync: (_s, _st, ix) => (seen.push(ix), ix.state) } });
		const store = makeStore([text("title"), field]);
		store.set("title", "a");
		expect(seen.every((ix) => ix === index)).toBe(true);
		expect(store.state().values.out).toBe("ready");
	});
});

describe("form store edit mode: values still equal to their derivation follow it (followInEdit)", () => {
	const copy = (from: string, follow: boolean) => text("description", { derive: { deps: [from], sync: (st) => (st.values[from] === undefined ? undefined : st.values[from]), followInEdit: follow } });

	it("AC-11.7 marks a value that equals its derivation at open as auto, so it follows the source", () => {
		const store = makeStore([text("meaning"), copy("meaning", true)], { mode: "edit", values: { meaning: "Essen", description: "Essen" } });
		expect(store.state().source.description).toBe("auto");
		store.set("meaning", "Essen (Speisen zu sich nehmen)");
		expect(store.state().values.description).toBe("Essen (Speisen zu sich nehmen)");
	});

	it("AC-11.7 keeps a hand-written value (it differs from the derivation at open) as user", () => {
		const store = makeStore([text("meaning"), copy("meaning", true)], { mode: "edit", values: { meaning: "Essen", description: "to have a meal" } });
		expect(store.state().source.description).toBe("user");
		store.set("meaning", "Speisen");
		expect(store.state().values.description).toBe("to have a meal");
	});

	it("AC-11.7 empties an auto description when the meaning is cleared (the edit save then leaves the card line, AC-9.5)", () => {
		const store = makeStore([text("meaning"), copy("meaning", true)], { mode: "edit", values: { meaning: "Essen", description: "Essen" } });
		store.set("meaning", "");
		expect(store.state().values.description).toBeUndefined();
		expect(store.state().source.description).toBe("empty");
	});

	it("AC-11.7 follows through a chain of followInEdit derivations", () => {
		const shout = text("shout", { derive: { deps: ["description"], sync: (st) => (st.values.description === undefined ? undefined : `${String(st.values.description)}!`), followInEdit: true } });
		const store = makeStore([text("meaning"), copy("meaning", true), shout], { mode: "edit", values: { meaning: "Essen", description: "Essen", shout: "Essen!" } });
		expect(store.state().source.shout).toBe("auto");
		store.set("meaning", "Speisen");
		expect(store.state().values.shout).toBe("Speisen!");
	});

	it("leaves fields without followInEdit, an explicit source (a draft) and create mode as they were", () => {
		const plain = makeStore([text("meaning"), copy("meaning", false)], { mode: "edit", values: { meaning: "Essen", description: "Essen" } });
		expect(plain.state().source.description).toBe("user");
		const draft = makeStore([text("meaning"), copy("meaning", true)], { mode: "edit", values: { meaning: "Essen", description: "Essen" }, source: { description: "user" } });
		expect(draft.state().source.description).toBe("user");
		const create = makeStore([text("meaning"), copy("meaning", true)], { values: { meaning: "Essen", description: "Essen" } });
		expect(create.state().source.description).toBe("user");
	});
});

describe("form store input assist", () => {
	const lower = text("reading", { assist: (input, st) => `${input.toLowerCase()}@${st.tagRoot}` });

	it("rewrites typed text before storing it as user input", () => {
		const store = makeStore([lower, romajiField]);
		store.set("reading", "TA");
		expect(store.state().values.reading).toBe("ta@manabi");
		expect(store.state().source.reading).toBe("user");
		expect(store.state().values.romaji).toBe("TA@MANABI");
	});

	it("leaves text alone while an input method composes, and non-text values always", () => {
		const store = makeStore([lower]);
		store.setComposing(true);
		store.set("reading", "TA");
		expect(store.state().values.reading).toBe("TA");
		store.setComposing(false);
		store.set("reading", ["TA"]);
		expect(store.state().values.reading).toEqual(["TA"]);
		store.set("reading", undefined);
		expect(store.state().source.reading).toBe("empty");
	});
});

describe("form store async derivations", () => {
	it("AC-8.2 applies a result while the field is not user and discards it once the user edited", async () => {
		const { calls, field } = asyncTranslator();
		const store = makeStore([text("title"), field]);
		store.set("title", "食べる");
		expect(store.flags("meaning").pending).toBe(true);
		calls.at(-1)!.resolve("to eat");
		await flush();
		expect(store.state().values.meaning).toBe("to eat");
		expect(store.state().source.meaning).toBe("auto");
		expect(store.flags("meaning").pending).toBe(false);

		store.set("title", "飲む");
		store.set("meaning", "to drink (mine)");
		calls.at(-1)!.resolve("to drink");
		await flush();
		expect(store.state().values.meaning).toBe("to drink (mine)");
		expect(store.state().source.meaning).toBe("user");
	});

	it("AC-8.2 drops a late result when requests resolve in reverse order", async () => {
		const { calls, field } = asyncTranslator();
		const store = makeStore([text("title"), field]);
		store.set("title", "一");
		store.set("title", "二");
		const [first, second] = calls.slice(-2);
		expect([first!.text, second!.text]).toEqual(["一", "二"]);

		second!.resolve("two");
		await flush();
		first!.resolve("one");
		await flush();
		expect(store.state().values.meaning).toBe("two");
		expect(store.flags("meaning").pending).toBe(false);
	});

	it("keeps the pending flag until the current request settles", async () => {
		const { calls, field } = asyncTranslator();
		const store = makeStore([text("title"), field]);
		store.set("title", "一");
		store.set("title", "二");
		calls.at(-2)!.resolve("one");
		await flush();
		expect(store.flags("meaning").pending).toBe(true);
		expect(store.state().values.meaning).toBeUndefined();
	});

	it("AC-8.2 a user clear drops the in-flight result; the field stays empty until a dep changes", async () => {
		const { calls, field } = asyncTranslator();
		const store = makeStore([text("title"), field]);
		store.set("title", "一");
		const inFlight = calls.at(-1)!;
		const callsBefore = calls.length;
		store.set("meaning", "");
		expect(store.flags("meaning").pending).toBe(false);
		inFlight.resolve("one");
		await flush();
		expect(store.state().values.meaning).toBe("");
		expect(store.flags("meaning")).toMatchObject({ source: "empty", pending: false });
		expect(calls.length).toBe(callsBefore);

		store.set("title", "二");
		calls.at(-1)!.resolve("two");
		await flush();
		expect(store.state().values.meaning).toBe("two");
	});

	it("treats a synchronous throw from an async derive as a failure", async () => {
		const field = text("meaning", {
			derive: {
				deps: ["title"],
				async: (s) => {
					if (s.values.title) throw new Error("boom");
					return Promise.resolve(undefined);
				},
			},
		});
		const store = makeStore([text("title"), field]);
		expect(() => store.set("title", "一")).not.toThrow();
		await flush();
		expect(store.flags("meaning")).toMatchObject({ source: "empty", pending: false });
	});

	it("set after dispose schedules nothing and starts no request", () => {
		const scheduled: number[] = [];
		const manual = (_fn: () => void, ms: number) => {
			scheduled.push(ms);
			return () => undefined;
		};
		const { calls, field } = asyncTranslator();
		field.derive!.debounceMs = 300;
		const store = makeStore([text("title"), field], { schedule: manual });
		const scheduledBefore = scheduled.length;
		const callsBefore = calls.length;
		store.dispose();
		store.set("title", "一");
		expect(scheduled.length).toBe(scheduledBefore);
		expect(calls.length).toBe(callsBefore);
		expect(store.flags("meaning").pending).toBe(false);
	});

	it("set after dispose starts no undebounced request", () => {
		const { calls, field } = asyncTranslator();
		const store = makeStore([text("title"), field]);
		const callsBefore = calls.length;
		store.dispose();
		store.set("title", "一");
		expect(calls.length).toBe(callsBefore);
	});

	it("clears pending and keeps the value on failure", async () => {
		const { calls, field } = asyncTranslator();
		const store = makeStore([text("title"), field]);
		store.set("title", "一");
		calls.at(-1)!.reject(new Error("timeout"));
		await flush();
		expect(store.flags("meaning").pending).toBe(false);
		expect(store.state().source.meaning).toBe("empty");
	});

	it("AC-8.3 flags a rejected request as failed and notifies listeners", async () => {
		const { calls, field } = asyncTranslator();
		const store = makeStore([text("title"), field]);
		expect(store.flags("meaning").failed).toBe(false);
		store.set("title", "一");
		let notified = 0;
		store.subscribe(() => notified++);
		calls.at(-1)!.reject(new Error("timeout"));
		await flush();
		expect(store.flags("meaning")).toMatchObject({ failed: true, pending: false, source: "empty" });
		expect(notified).toBe(1);
	});

	it("clears failed when the next request starts and keeps it clear on success", async () => {
		const { calls, field } = asyncTranslator();
		const store = makeStore([text("title"), field]);
		store.set("title", "一");
		calls.at(-1)!.reject(new Error("timeout"));
		await flush();
		store.set("title", "二");
		expect(store.flags("meaning")).toMatchObject({ failed: false, pending: true });
		calls.at(-1)!.resolve("two");
		await flush();
		expect(store.flags("meaning").failed).toBe(false);
	});

	it("clears failed on a user edit of the field", async () => {
		const { calls, field } = asyncTranslator();
		const store = makeStore([text("title"), field]);
		store.set("title", "一");
		calls.at(-1)!.reject(new Error("timeout"));
		await flush();
		store.set("meaning", "one");
		expect(store.flags("meaning").failed).toBe(false);
	});

	it("ignores the failure of a stale request", async () => {
		const { calls, field } = asyncTranslator();
		const store = makeStore([text("title"), field]);
		store.set("title", "一");
		store.set("title", "二");
		calls.at(-2)!.reject(new Error("timeout"));
		await flush();
		expect(store.flags("meaning")).toMatchObject({ failed: false, pending: true });
	});

	it("flags a synchronous throw from an async derive as failed", async () => {
		const field = text("meaning", { derive: { deps: ["title"], async: () => { throw new Error("boom"); } } });
		const store = makeStore([text("title"), field]);
		store.set("title", "一");
		await flush();
		expect(store.flags("meaning").failed).toBe(true);
	});

	it("dispose clears the failed flag", async () => {
		const { calls, field } = asyncTranslator();
		const store = makeStore([text("title"), field]);
		store.set("title", "一");
		calls.at(-1)!.reject(new Error("timeout"));
		await flush();
		store.dispose();
		expect(store.flags("meaning").failed).toBe(false);
	});

	it("debounces with the injected scheduler and ignores results after dispose", async () => {
		const timers: Array<{ fn: () => void; ms: number; cancelled: boolean }> = [];
		const manual = (fn: () => void, ms: number) => {
			const t = { fn, ms, cancelled: false };
			timers.push(t);
			return () => {
				t.cancelled = true;
			};
		};
		const { calls, field } = asyncTranslator();
		field.derive!.debounceMs = 300;
		const store = makeStore([text("title"), field], { schedule: manual });
		const startCalls = calls.length;
		store.set("title", "一");
		store.set("title", "二");
		expect(calls.length).toBe(startCalls);
		expect(store.flags("meaning").pending).toBe(true);
		const live = timers.filter((t) => !t.cancelled);
		expect(live.map((t) => t.ms)).toEqual([300]);
		live[0]!.fn();
		expect(calls.at(-1)!.text).toBe("二");

		store.dispose();
		calls.at(-1)!.resolve("two");
		await flush();
		expect(store.state().values.meaning).toBeUndefined();
	});

	it("notifies subscribers on change until unsubscribed", async () => {
		const { calls, field } = asyncTranslator();
		const store = makeStore([text("title"), field]);
		let n = 0;
		const off = store.subscribe(() => n++);
		store.set("title", "一");
		const afterSet = n;
		expect(afterSet).toBeGreaterThan(0);
		calls.at(-1)!.resolve("one");
		await flush();
		expect(n).toBeGreaterThan(afterSet);
		off();
		store.set("title", "二");
		expect(n).toBe(afterSet + 1);
	});
});

describe("form store flags and canSubmit", () => {
	const title = text("title", { required: () => true });
	const reading = text("reading", { visible: (s) => s.values.type === "verb", required: () => true });
	const code = text("code", {
		validate: (v) => (v && !/^[a-z]+$/.test(String(v)) ? { code: "pattern", message: "Letters only", severity: "error" } : null),
	});
	const hint = text("hint", { validate: () => ({ code: "soft", message: "Check this", severity: "warning" }) });

	it("AC-2.4 an empty or whitespace title disables Create with 'Title is required'", () => {
		const store = makeStore([title]);
		expect(store.canSubmit()).toBe(false);
		expect(store.flags("title").error).toEqual({ code: "required", message: "Title is required", severity: "error" });
		store.set("title", "   ");
		expect(store.canSubmit()).toBe(false);
		store.set("title", "食べる");
		expect(store.flags("title").error).toBeNull();
		expect(store.canSubmit()).toBe(true);
	});

	it("derives visibility and ignores hidden required fields", () => {
		const store = makeStore([text("type"), title, reading], { values: { title: "x" } });
		expect(store.flags("reading")).toMatchObject({ visible: false, required: true, error: null });
		expect(store.canSubmit()).toBe(true);
		store.set("type", "verb");
		expect(store.flags("reading")).toMatchObject({ visible: true, error: { code: "required" } });
		expect(store.canSubmit()).toBe(false);
	});

	it("hides fields of the other mode", () => {
		const editOnly = text("forms", { modes: ["edit"], required: () => true });
		const store = makeStore([editOnly]);
		expect(store.flags("forms").visible).toBe(false);
		expect(store.canSubmit()).toBe(true);
	});

	it("runs validate on visible fields; warnings do not block", () => {
		const store = makeStore([code, hint]);
		expect(store.errors()).toEqual({ hint: { code: "soft", message: "Check this", severity: "warning" } });
		store.set("code", "AB1");
		expect(store.flags("code").error).toMatchObject({ code: "pattern" });
		expect(store.canSubmit()).toBe(false);
		store.set("code", "ab");
		expect(store.canSubmit()).toBe(true);
	});

	it("passes the index to validate", () => {
		let seen: IndexReader | null = null;
		const store = makeStore([text("x", { validate: (_v, _s, ix) => ((seen = ix), null) })]);
		store.errors();
		expect(seen).toBe(index);
	});

	it("canSubmit is false while composing", () => {
		const store = makeStore([title], { values: { title: "x" } });
		store.setComposing(true);
		expect(store.canSubmit()).toBe(false);
		store.setComposing(false);
		expect(store.canSubmit()).toBe(true);
	});

	it("reports source and pending in flags; unknown ids throw", () => {
		const store = makeStore([title]);
		expect(store.flags("title")).toMatchObject({ source: "empty", pending: false });
		expect(() => store.flags("nope")).toThrow(/nope/);
		expect(() => store.set("nope", "x")).toThrow(/nope/);
	});
});

describe("form drafts (ADR-9)", () => {
	const fields = [text("reading"), romajiField];
	const meta = { specId: "vocab", context: { bookPath: "Books/G.md" }, targetPath: undefined };

	function draftOf() {
		const store = makeStore(fields);
		store.set("reading", "たべる");
		store.set("romaji", "taberu");
		return store.toDraft(meta);
	}

	it("serialises values and provenance as a v1 draft", () => {
		const draft = draftOf();
		expect(draft).toEqual({
			v: 1,
			specId: "vocab",
			mode: "create",
			context: { bookPath: "Books/G.md" },
			values: { reading: "たべる", romaji: "taberu" },
			source: { reading: "user", romaji: "user" },
		});
		expect(JSON.parse(JSON.stringify(draft))).toEqual(draft);
	});

	it("restores a draft round-trip with user fields intact", () => {
		const parsed = parseDraft(JSON.parse(JSON.stringify(draftOf())), { specId: "vocab", mode: "create" });
		expect(parsed).not.toBeNull();
		const store = makeStore(fields, { values: parsed!.values, source: parsed!.source });
		expect(store.state().values.romaji).toBe("taberu");
		expect(store.state().source.romaji).toBe("user");
	});

	it("keeps mode and target path in edit drafts", () => {
		const store = makeStore(fields, { mode: "edit" });
		const draft = store.toDraft({ specId: "vocab", context: {}, targetPath: "V/x.md" });
		expect(draft).toMatchObject({ mode: "edit", targetPath: "V/x.md" });
		expect(parseDraft(draft, { specId: "vocab", mode: "edit", targetPath: "V/x.md" })).toEqual(draft);
	});
});
