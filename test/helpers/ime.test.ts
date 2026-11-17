/**
 * Self-test of the IME composition fixtures (SDD "Usability": Enter during IME
 * composition never submits; Implementation Gotchas: Safari/iOS commit Enter
 * after compositionend with isComposing = false).
 *
 * The fixtures must discriminate: a naive `isComposing`-only guard submits on
 * Safari, iOS and Android, while a guard that also checks keyCode 229 and a
 * one-tick `justComposed` flag never does.
 */

import { describe, expect, it } from "vitest";
import { IME_PLATFORMS, type ImePlatform, type ImeStep, dispatchImeSequence, imeCompositionSequence } from "./ime";

type KeyStep = Extract<ImeStep, { kind: "keyboard" }>;

function commitEnter(steps: ImeStep[]): KeyStep {
	const enter = steps.filter((s): s is KeyStep => s.kind === "keyboard" && s.type === "keydown").slice(-1)[0];
	if (!enter) throw new Error("no keydown");
	return enter;
}

function indexOfType(steps: ImeStep[], type: string): number {
	return steps.findIndex((s) => s.type === type);
}

/** Replays steps the way input-guard sees them: one listener per event type. */
function submitsWith(steps: ImeStep[], guard: "naive" | "robust"): boolean {
	let composing = false;
	let justComposed = false;
	let submitted = false;
	for (const step of steps) {
		if (step.type === "compositionstart") composing = true;
		if (step.type === "compositionend") {
			composing = false;
			justComposed = true; // cleared one tick later in production
		}
		if (step.kind === "keyboard" && step.type === "keydown" && step.key === "Enter") {
			const blocked = guard === "naive"
				? step.isComposing
				: step.isComposing || composing || step.keyCode === 229 || justComposed;
			if (!blocked) submitted = true;
		}
	}
	return submitted;
}

describe("imeCompositionSequence", () => {
	it.each(IME_PLATFORMS)("%s: composes progressively and ends with the committed text", (platform) => {
		const steps = imeCompositionSequence(platform, "たべる");

		const values = steps.filter((s) => s.kind === "input").map((s) => s.value);
		expect(values.slice(-1)[0]).toBe("たべる");
		expect(values).toContain("た");
		expect(indexOfType(steps, "compositionstart")).toBeGreaterThanOrEqual(0);
		expect(steps.filter((s) => s.type === "compositionend")).toEqual([expect.objectContaining({ data: "たべる" })]);
	});

	it("chromium: the committing Enter arrives before compositionend while composing", () => {
		const steps = imeCompositionSequence("chromium", "たべる");
		const enter = commitEnter(steps);

		expect(enter).toMatchObject({ key: "Enter", isComposing: true, keyCode: 229 });
		expect(steps.indexOf(enter)).toBeLessThan(indexOfType(steps, "compositionend"));
	});

	it("safari: the committing Enter follows compositionend with isComposing false and keyCode 229", () => {
		const steps = imeCompositionSequence("safari", "たべる");
		const enter = commitEnter(steps);

		expect(enter).toMatchObject({ key: "Enter", isComposing: false, keyCode: 229 });
		expect(steps.indexOf(enter)).toBeGreaterThan(indexOfType(steps, "compositionend"));
	});

	it("ios: the committing Enter follows compositionend with isComposing false and keyCode 13", () => {
		const enter = commitEnter(imeCompositionSequence("ios", "たべる"));

		expect(enter).toMatchObject({ key: "Enter", isComposing: false, keyCode: 13 });
	});

	it("android: character keys are Unidentified, and every key event reports keyCode 229", () => {
		const steps = imeCompositionSequence("android", "たべる");
		const keys = steps.filter((s): s is KeyStep => s.kind === "keyboard");
		const enter = commitEnter(steps);

		expect(keys.filter((k) => k !== enter && k.key !== "Enter").every((k) => k.key === "Unidentified")).toBe(true);
		expect(keys.every((k) => k.keyCode === 229)).toBe(true);
		expect(enter).toMatchObject({ key: "Enter", isComposing: false });
	});

	it("can append a deliberate Enter after the commit", () => {
		const steps = imeCompositionSequence("chromium", "た", { enterAfterCommit: true });

		expect(commitEnter(steps)).toMatchObject({ key: "Enter", isComposing: false, keyCode: 13 });
	});

	it("respects an existing field value as the base", () => {
		const values = imeCompositionSequence("chromium", "る", { base: "たべ" }).filter((s) => s.kind === "input").map((s) => s.value);

		expect(values.slice(-1)[0]).toBe("たべる");
	});
});

describe("guard discrimination", () => {
	const naiveFails: ImePlatform[] = ["safari", "ios", "android"];

	it.each(naiveFails)("%s: an isComposing-only guard would submit on the commit Enter", (platform) => {
		expect(submitsWith(imeCompositionSequence(platform, "たべる"), "naive")).toBe(true);
	});

	it.each(IME_PLATFORMS)("%s: the robust guard never submits on the commit Enter", (platform) => {
		expect(submitsWith(imeCompositionSequence(platform, "たべる"), "robust")).toBe(false);
	});
});

describe("dispatchImeSequence", () => {
	it("fires DOM events with the legacy keyCode, isComposing and updates the value", () => {
		const input = document.createElement("input");
		const seen: string[] = [];
		for (const type of ["keydown", "compositionstart", "compositionend", "input"]) {
			input.addEventListener(type, (event) => {
				if (event instanceof KeyboardEvent) seen.push(`${type}:${event.key}:${event.keyCode}:${event.isComposing}`);
				else if (typeof CompositionEvent !== "undefined" && event instanceof CompositionEvent) seen.push(`${type}:${event.data}`);
				else seen.push(`${type}:${input.value}`);
			});
		}

		dispatchImeSequence(input, imeCompositionSequence("safari", "た"));

		expect(input.value).toBe("た");
		expect(seen).toContain("compositionstart:");
		expect(seen).toContain("compositionend:た");
		expect(seen.slice(-1)[0]).toBe("keydown:Enter:229:false");
	});
});
