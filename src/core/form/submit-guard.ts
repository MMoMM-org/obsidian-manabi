/**
 * Keyboard decisions for forms (SDD Interaction Design; PRD AC-18.1, AC-18.2).
 * Pure logic over a plain key shape: only Mod+Enter submits; plain Enter in
 * a single-line field moves to the next field ("next"), in a textarea it
 * inserts a newline. No Enter acts while an IME composes, including
 * Safari/iOS, which deliver the committing Enter right after
 * `compositionend` with `isComposing = false` (one-tick flag), and Android,
 * which reports keyCode 229.
 */

/** keyCode browsers report for keys an IME processes. */
const IME_PROCESS_KEY_CODE = 229;

export interface KeyInput {
	key: string;
	keyCode: number;
	isComposing: boolean;
	metaKey: boolean;
	ctrlKey: boolean;
	shiftKey: boolean;
	altKey: boolean;
}

/** `justComposed` is set by `compositionend` and cleared one tick later. */
export interface ImeState {
	composing: boolean;
	justComposed: boolean;
}

export const IDLE_IME: ImeState = { composing: false, justComposed: false };

export type ImeSignal = "start" | "end" | "tick";

export function imeReducer(state: ImeState, signal: ImeSignal): ImeState {
	switch (signal) {
		case "start":
			return { composing: true, justComposed: false };
		case "end":
			return { composing: false, justComposed: true };
		case "tick":
			return { ...state, justComposed: false };
	}
}

export interface GuardContext {
	ime: ImeState;
	/** Textarea: plain Enter inserts a newline. */
	multiline: boolean;
	/** Mod = Cmd on macOS/iOS, Ctrl elsewhere. */
	isMac: boolean;
}

/** "next": the view moves focus to the following field. */
export type KeyAction = "submit" | "next" | "cancel" | "none";

function imeActive(e: KeyInput, ime: ImeState): boolean {
	return e.isComposing || e.keyCode === IME_PROCESS_KEY_CODE || ime.composing || ime.justComposed;
}

export function keyAction(e: KeyInput, ctx: GuardContext): KeyAction {
	if (imeActive(e, ctx.ime)) return "none";
	if (e.key === "Escape") return "cancel";
	if (e.key !== "Enter" || e.shiftKey || e.altKey) return "none";

	const mod = ctx.isMac ? e.metaKey : e.ctrlKey;
	const otherMod = ctx.isMac ? e.ctrlKey : e.metaKey;
	if (otherMod) return "none";
	if (mod) return "submit";
	return ctx.multiline ? "none" : "next";
}

export function shouldSubmit(e: KeyInput, ctx: GuardContext): boolean {
	return keyAction(e, ctx) === "submit";
}
