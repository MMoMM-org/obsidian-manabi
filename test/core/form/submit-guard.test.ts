/** Submit guard (SDD Interaction Design, Implementation Gotchas: IME Enter). */

import { describe, expect, it } from "vitest";
import {
	IDLE_IME,
	imeReducer,
	keyAction,
	shouldSubmit,
	type GuardContext,
	type KeyAction,
	type ImeState,
	type KeyInput,
} from "../../../src/core/form/submit-guard";
import { IME_PLATFORMS, imeCompositionSequence, type ImeStep } from "../../helpers/ime";

function keyInput(over: Partial<KeyInput> = {}): KeyInput {
	return { key: "Enter", keyCode: 13, isComposing: false, metaKey: false, ctrlKey: false, shiftKey: false, altKey: false, ...over };
}

function ctx(over: Partial<GuardContext> = {}): GuardContext {
	return { ime: IDLE_IME, multiline: false, isMac: true, ...over };
}

/**
 * Replays a fixture through the reducer. Steps after compositionend run in the
 * same tick, as browsers deliver the committing Enter; a deliberate Enter
 * (`enterAfterCommit`) arrives after a tick.
 */
function enterDecisions(steps: ImeStep[], modifiers: Partial<KeyInput> = {}): KeyAction[] {
	let ime: ImeState = IDLE_IME;
	let enters = 0;
	const out: KeyAction[] = [];
	for (const step of steps) {
		if (step.kind === "composition" && step.type === "compositionstart") ime = imeReducer(ime, "start");
		if (step.kind === "composition" && step.type === "compositionend") ime = imeReducer(ime, "end");
		if (step.kind === "keyboard" && step.type === "keydown" && step.key === "Enter") {
			if (enters++ > 0) ime = imeReducer(ime, "tick");
			out.push(keyAction(keyInput({ ...modifiers, keyCode: step.keyCode, isComposing: step.isComposing }), ctx({ ime })));
		}
	}
	return out;
}

describe("imeReducer", () => {
	it("tracks composing and a one-tick justComposed flag", () => {
		const started = imeReducer(IDLE_IME, "start");
		expect(started).toEqual({ composing: true, justComposed: false });
		const ended = imeReducer(started, "end");
		expect(ended).toEqual({ composing: false, justComposed: true });
		expect(imeReducer(ended, "tick")).toEqual(IDLE_IME);
		expect(imeReducer(started, "tick")).toEqual(started);
	});
});

describe("shouldSubmit with IME", () => {
	it.each(IME_PLATFORMS)("AC-18.1 the committing Enter does nothing on %s", (platform) => {
		expect(enterDecisions(imeCompositionSequence(platform, "たべる"))).toEqual(["none"]);
		expect(enterDecisions(imeCompositionSequence(platform, "たべる"), { metaKey: true })).toEqual(["none"]);
	});

	it.each(IME_PLATFORMS)("a later deliberate plain Enter moves to the next field on %s", (platform) => {
		expect(enterDecisions(imeCompositionSequence(platform, "たべる", { enterAfterCommit: true }))).toEqual(["none", "next"]);
	});

	it.each(IME_PLATFORMS)("AC-18.1 a later deliberate Mod+Enter submits on %s", (platform) => {
		expect(enterDecisions(imeCompositionSequence(platform, "たべる", { enterAfterCommit: true }), { metaKey: true })).toEqual(["none", "submit"]);
	});

	it.each<[string, Partial<KeyInput>, Partial<ImeState>]>([
		["Chromium isComposing", { isComposing: true }, {}],
		["Android keyCode 229", { keyCode: 229 }, {}],
		["Safari/iOS one tick after compositionend", {}, { justComposed: true }],
		["composition in progress", {}, { composing: true }],
	])("AC-18.1 Enter is blocked: %s", (_, key, ime) => {
		for (const multiline of [false, true]) {
			const context = ctx({ ime: { ...IDLE_IME, ...ime }, multiline });
			expect(keyAction(keyInput(key), context)).toBe("none");
			expect(keyAction(keyInput({ ...key, metaKey: true }), context)).toBe("none");
			expect(shouldSubmit(keyInput({ ...key, metaKey: true }), context)).toBe(false);
		}
	});
});

describe("keyAction", () => {
	it.each<[string, Partial<KeyInput>, Partial<GuardContext>, ReturnType<typeof keyAction>]>([
		["AC-18.2 Cmd+Enter on macOS in a single-line field", { metaKey: true }, {}, "submit"],
		["AC-18.2 Cmd+Enter on macOS in a textarea", { metaKey: true }, { multiline: true }, "submit"],
		["AC-18.2 Ctrl+Enter elsewhere in a textarea", { ctrlKey: true }, { multiline: true, isMac: false }, "submit"],
		["Ctrl+Enter on macOS is not Mod", { ctrlKey: true }, { multiline: true }, "none"],
		["Cmd+Enter elsewhere is not Mod", { metaKey: true }, { multiline: true, isMac: false }, "none"],
		["plain Enter in a single-line field moves to the next field", {}, {}, "next"],
		["plain Enter in a single-line field elsewhere moves to the next field", {}, { isMac: false }, "next"],
		["plain Enter in a textarea is a newline", {}, { multiline: true }, "none"],
		["AC-18.2 Ctrl+Enter elsewhere in a single-line field", { ctrlKey: true }, { isMac: false }, "submit"],
		["Ctrl+Enter on macOS in a single-line field is not Mod", { ctrlKey: true }, {}, "none"],
		["Shift+Enter in a single-line field", { shiftKey: true }, {}, "none"],
		["Alt+Enter in a single-line field", { altKey: true }, {}, "none"],
		["Mod+Shift+Enter", { metaKey: true, shiftKey: true }, {}, "none"],
		["AC-18.2 Esc cancels", { key: "Escape", keyCode: 27 }, {}, "cancel"],
		["Esc while composing closes the IME, not the form", { key: "Escape", keyCode: 27, isComposing: true }, {}, "none"],
		["Esc as keyCode 229", { key: "Escape", keyCode: 229 }, {}, "none"],
		["Esc right after compositionend", { key: "Escape", keyCode: 27 }, { ime: { composing: false, justComposed: true } }, "none"],
		["other keys", { key: "a", keyCode: 65 }, {}, "none"],
		["Mod+other key", { key: "s", keyCode: 83, metaKey: true }, {}, "none"],
	])("%s", (_, key, context, expected) => {
		expect(keyAction(keyInput(key), ctx(context))).toBe(expected);
		expect(shouldSubmit(keyInput(key), ctx(context))).toBe(expected === "submit");
	});
});

describe("plain Enter never submits", () => {
	const imeStates: [string, Partial<KeyInput>, ImeState][] = [
		["idle", {}, IDLE_IME],
		["isComposing", { isComposing: true }, IDLE_IME],
		["keyCode 229", { keyCode: 229 }, IDLE_IME],
		["composing", {}, { composing: true, justComposed: false }],
		["justComposed", {}, { composing: false, justComposed: true }],
	];
	const rows = imeStates.flatMap(([imeName, key, ime]) =>
		[false, true].flatMap((multiline) =>
			[false, true].map((isMac) => [`${imeName}, multiline=${multiline}, isMac=${isMac}`, key, { ime, multiline, isMac }] as const),
		),
	);

	it.each(rows)("%s", (_, key, context) => {
		expect(keyAction(keyInput(key), ctx(context))).not.toBe("submit");
		expect(shouldSubmit(keyInput(key), ctx(context))).toBe(false);
	});
});
