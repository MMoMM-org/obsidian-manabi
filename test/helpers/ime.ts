/**
 * IME composition event fixtures (SDD "Usability": Enter during composition
 * never submits; Implementation Gotchas: Safari/iOS commit Enter).
 *
 * `imeCompositionSequence` returns plain step descriptors (usable in node-env
 * core tests of submit-guard); `dispatchImeSequence` replays them on an
 * input. Sequences approximate observed browser behaviour when committing a
 * composition with Enter — confirm on devices (manual checklist):
 * - chromium: keydown Enter (keyCode 229, isComposing true) BEFORE compositionend.
 * - safari (macOS): compositionend, THEN keydown Enter with isComposing false, keyCode 229.
 * - ios: compositionend, THEN keydown Enter with isComposing false, keyCode 13
 *   (only a one-tick `justComposed` flag catches it).
 * - android (Gboard): character keys are `Unidentified`; all key events report
 *   keyCode 229; compositionend, then keydown Enter with isComposing false.
 */

export type ImePlatform = "chromium" | "safari" | "ios" | "android";

export const IME_PLATFORMS: readonly ImePlatform[] = ["chromium", "safari", "ios", "android"];

export type ImeStep =
	| { kind: "keyboard"; type: "keydown" | "keyup"; key: string; code: string; keyCode: number; isComposing: boolean }
	| { kind: "composition"; type: "compositionstart" | "compositionupdate" | "compositionend"; data: string }
	| { kind: "input"; type: "input"; data: string; inputType: string; isComposing: boolean; value: string };

export interface ImeOptions {
	/** Current field value the composition is appended to. */
	base?: string;
	/** Append a deliberate Enter (keyCode 13, not composing) after the commit. */
	enterAfterCommit?: boolean;
}

function key(type: "keydown" | "keyup", keyName: string, keyCode: number, isComposing: boolean): ImeStep {
	return { kind: "keyboard", type, key: keyName, code: keyName === "Enter" ? "Enter" : "", keyCode, isComposing };
}

export function imeCompositionSequence(platform: ImePlatform, text: string, options: ImeOptions = {}): ImeStep[] {
	const base = options.base ?? "";
	const charKey = platform === "android" ? "Unidentified" : "Process";
	const chars = [...text];
	const steps: ImeStep[] = [];

	chars.forEach((_, i) => {
		const composed = chars.slice(0, i + 1).join("");
		steps.push(key("keydown", charKey, 229, i > 0));
		if (i === 0) steps.push({ kind: "composition", type: "compositionstart", data: "" });
		steps.push({ kind: "composition", type: "compositionupdate", data: composed });
		steps.push({ kind: "input", type: "input", data: composed, inputType: "insertCompositionText", isComposing: true, value: base + composed });
		steps.push(key("keyup", charKey, 229, true));
	});

	const end: ImeStep = { kind: "composition", type: "compositionend", data: text };
	switch (platform) {
		case "chromium":
			steps.push(key("keydown", "Enter", 229, true), end, key("keyup", "Enter", 13, false));
			break;
		case "safari":
			steps.push(end, key("keydown", "Enter", 229, false), key("keyup", "Enter", 13, false));
			break;
		case "ios":
			steps.push(end, key("keydown", "Enter", 13, false), key("keyup", "Enter", 13, false));
			break;
		case "android":
			steps.push(end, key("keydown", "Enter", 229, false), key("keyup", "Enter", 229, false));
			break;
	}

	if (options.enterAfterCommit) steps.push(key("keydown", "Enter", 13, false), key("keyup", "Enter", 13, false));
	return steps;
}

function withLegacyKeyCode(event: KeyboardEvent, keyCode: number): KeyboardEvent {
	if (event.keyCode !== keyCode) {
		Object.defineProperty(event, "keyCode", { value: keyCode });
		Object.defineProperty(event, "which", { value: keyCode });
	}
	return event;
}

function toEvent(step: ImeStep): Event {
	switch (step.kind) {
		case "keyboard":
			return withLegacyKeyCode(
				new KeyboardEvent(step.type, { key: step.key, code: step.code, isComposing: step.isComposing, bubbles: true, cancelable: true }),
				step.keyCode,
			);
		case "composition":
			if (typeof CompositionEvent !== "undefined") return new CompositionEvent(step.type, { data: step.data, bubbles: true });
			return Object.assign(new Event(step.type, { bubbles: true }), { data: step.data });
		case "input":
			return new InputEvent(step.type, { data: step.data, inputType: step.inputType, isComposing: step.isComposing, bubbles: true });
	}
}

/** Replays steps on `el`, updating its value before each input event. */
export function dispatchImeSequence(el: HTMLInputElement | HTMLTextAreaElement, steps: ImeStep[]): Event[] {
	return steps.map((step) => {
		if (step.kind === "input") el.value = step.value;
		const event = toEvent(step);
		el.dispatchEvent(event);
		return event;
	});
}
