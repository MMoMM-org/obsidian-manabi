/**
 * Input guard (SDD Interaction Design: Keyboard; PRD AC-18.1, AC-18.2):
 * composition tracking on the form root wired to `keyAction`.
 */

import { afterEach, describe, expect, it } from "vitest";
import { Component, Platform } from "../../__mocks__/obsidian";
import { installDocAndWin, installInstanceOf } from "../../__mocks__/obsidian/dom";
import { mountForm, type FormHarness } from "../../helpers/formHarness";
import { IME_PLATFORMS } from "../../helpers/ime";
import { manualClock } from "../../kinds/fixtures";
import { attachInputGuard, type GuardAction } from "../../../src/ui/forms/input-guard";

interface Setup {
	h: FormHarness;
	input: HTMLInputElement;
	textarea: HTMLTextAreaElement;
	button: HTMLButtonElement;
	actions: Array<{ action: GuardAction; target: HTMLElement }>;
	composing: boolean[];
	advance: (ms: number) => void;
	owner: Component;
}

let current: Setup | null = null;

function setup(): Setup {
	const h = mountForm();
	const input = h.container.createEl("input", { type: "text" });
	const textarea = h.container.createEl("textarea");
	const button = h.container.createEl("button", { text: "Cancel" });
	const owner = new Component();
	owner.load();
	const clock = manualClock();
	const actions: Setup["actions"] = [];
	const composing: boolean[] = [];
	attachInputGuard({
		root: h.container,
		owner: owner as never,
		schedule: clock.schedule,
		onComposing: (c) => composing.push(c),
		onAction: (action, target) => actions.push({ action, target }),
	});
	current = { h, input, textarea, button, actions, composing, advance: clock.advance, owner };
	return current;
}

afterEach(() => {
	current?.owner.unload();
	current?.h.unmount();
	current = null;
});

describe("input guard", () => {
	it.each(IME_PLATFORMS)("AC-18.1 an IME commit with Enter on %s never submits or moves focus", (platform) => {
		const { h, input, actions } = setup();
		h.typeIme(input, "たべる", platform);
		h.press(input, "Enter", { metaKey: true, ctrlKey: true });
		expect(actions).toEqual([]);
	});

	it("AC-18.1 reports composition start and end, and Enter one tick later acts again", () => {
		const { h, input, actions, composing, advance } = setup();
		h.typeIme(input, "たべる", "ios");
		expect(composing).toEqual([true, false]);
		advance(0);
		h.press(input, "Enter");
		expect(actions.map((a) => a.action)).toEqual(["next"]);
	});

	it("AC-18.2 plain Enter in a single-line field asks for the next field and is prevented", () => {
		const { h, input, actions } = setup();
		const event = new KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true });
		input.dispatchEvent(event);
		expect(actions).toEqual([{ action: "next", target: input }]);
		expect(event.defaultPrevented).toBe(true);
	});

	it("AC-18.2 plain Enter in a textarea inserts a newline (not handled)", () => {
		const { textarea, actions } = setup();
		const event = new KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true });
		textarea.dispatchEvent(event);
		expect(actions).toEqual([]);
		expect(event.defaultPrevented).toBe(false);
	});

	it("AC-18.2 Mod+Enter submits from a textarea and a button; Ctrl off macOS, Cmd on macOS", () => {
		const { h, textarea, button, actions } = setup();
		h.press(textarea, "Enter", { ctrlKey: true });
		h.press(button, "Enter", { ctrlKey: true });
		Platform.isMacOS = true;
		h.press(textarea, "Enter", { ctrlKey: true });
		h.press(textarea, "Enter", { metaKey: true });
		expect(actions.map((a) => a.action)).toEqual(["submit", "submit", "submit"]);
	});

	it("leaves plain Enter on a button to the button", () => {
		const { h, button, actions } = setup();
		h.press(button, "Enter");
		expect(actions).toEqual([]);
	});

	it("AC-18.2 Esc cancels", () => {
		const { h, input, actions } = setup();
		h.press(input, "Escape");
		expect(actions.map((a) => a.action)).toEqual(["cancel"]);
	});

	it("ignores keys a field-local widget already handled", () => {
		const { h, input, actions } = setup();
		input.addEventListener("keydown", (e) => e.preventDefault());
		h.press(input, "Enter");
		h.press(input, "Escape");
		expect(actions).toEqual([]);
	});

	it("works in a popout window, whose elements are not this window's HTMLElement", () => {
		const frame = document.body.appendChild(document.createElement("iframe"));
		installInstanceOf(frame.contentWindow!);
		installDocAndWin(frame.contentWindow!);
		const popout = frame.contentDocument!;
		const root = popout.body.appendChild(popout.createElement("div"));
		const field = root.appendChild(popout.createElement("input"));
		expect(field instanceof HTMLElement).toBe(false);
		const owner = new Component();
		owner.load();
		const actions: GuardAction[] = [];
		attachInputGuard({ root, owner: owner as never, schedule: manualClock().schedule, onComposing: () => undefined, onAction: (a) => actions.push(a) });
		const PopoutKeyboardEvent = (frame.contentWindow as unknown as { KeyboardEvent: typeof KeyboardEvent }).KeyboardEvent;
		for (const init of [{ key: "Enter" }, { key: "Enter", ctrlKey: true }, { key: "Escape" }]) {
			field.dispatchEvent(new PopoutKeyboardEvent("keydown", { bubbles: true, cancelable: true, ...init }));
		}
		expect(actions).toEqual(["next", "submit", "cancel"]);
		owner.unload();
		frame.remove();
	});

	it("stops listening when its owner unloads", () => {
		const { h, input, actions, owner } = setup();
		owner.unload();
		h.press(input, "Escape");
		expect(actions).toEqual([]);
	});
});
