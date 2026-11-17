/** Kanji companion meaning prefetch (PRD AC-4.4 prefetch half). */

import { describe, expect, it } from "vitest";
import { manualClock, settingsWith } from "../../kinds/fixtures";
import type { TranslateAdapter, TranslateResult } from "../../../src/core/types";
import { KanjiPrefetch } from "../../../src/ui/forms/prefetch";

const german = settingsWith({ languages: { native: "de" } });

function translator(available = true, answers: Record<string, string> = { "食:en": "eat", "食:de": "essen" }) {
	const calls: string[] = [];
	const adapter: TranslateAdapter = {
		isAvailable: () => available,
		translate: (text, to) => {
			calls.push(`${text}:${to}`);
			const value = answers[`${text}:${to}`];
			if (value === "throw") return Promise.reject(new Error("boom"));
			return Promise.resolve<TranslateResult>(value === undefined ? { ok: false, reason: "error" } : { ok: true, value });
		},
	};
	return { adapter, calls };
}

const flush = () => new Promise<void>((r) => setTimeout(r, 0));

describe("KanjiPrefetch", () => {
	it("AC-4.4 asks Translate for a ticked character after the debounce, English and native", async () => {
		const clock = manualClock();
		const { adapter, calls } = translator();
		const prefetch = new KanjiPrefetch({ translate: adapter, settings: german, schedule: clock.schedule });
		prefetch.track(["食"]);
		clock.advance(399);
		expect(calls).toEqual([]);
		clock.advance(1);
		await flush();
		expect(calls).toEqual(["食:en", "食:de"]);
		expect(prefetch.suggestion("食")).toEqual({ en: "eat", native: "essen" });
	});

	it("asks once per character per form and drops an untick before the debounce", async () => {
		const clock = manualClock();
		const { adapter, calls } = translator();
		const prefetch = new KanjiPrefetch({ translate: adapter, settings: german, schedule: clock.schedule });
		prefetch.track(["食", "飲"]);
		prefetch.track(["食"]);
		clock.advance(400);
		prefetch.track(["食"]);
		clock.advance(400);
		await flush();
		expect(calls).toEqual(["食:en", "食:de"]);
		expect(prefetch.suggestion("飲")).toEqual({});
	});

	it("asks nothing while Translate is missing and keeps failures empty", async () => {
		const clock = manualClock();
		const missing = translator(false);
		const off = new KanjiPrefetch({ translate: missing.adapter, settings: german, schedule: clock.schedule });
		off.track(["食"]);
		clock.advance(400);
		expect(missing.calls).toEqual([]);
		const failing = translator(true, { "食:en": "throw" });
		const prefetch = new KanjiPrefetch({ translate: failing.adapter, settings: german, schedule: clock.schedule });
		prefetch.track(["食"]);
		clock.advance(400);
		await flush();
		expect(failing.calls).toEqual(["食:en", "食:de"]);
		expect(prefetch.suggestion("食")).toEqual({});
	});

	it("skips a language whose translation is off and ignores answers after dispose", async () => {
		const clock = manualClock();
		const { adapter, calls } = translator();
		const englishOnly = new KanjiPrefetch({ translate: adapter, settings: settingsWith(), schedule: clock.schedule });
		englishOnly.track(["食"]);
		clock.advance(400);
		englishOnly.dispose();
		await flush();
		expect(calls).toEqual(["食:en"]);
		expect(englishOnly.suggestion("食")).toEqual({});
	});

	it("dispose cancels waiting requests", () => {
		const clock = manualClock();
		const { adapter, calls } = translator();
		const prefetch = new KanjiPrefetch({ translate: adapter, settings: german, schedule: clock.schedule });
		prefetch.track(["食"]);
		prefetch.dispose();
		prefetch.track(["飲"]);
		clock.advance(400);
		expect(calls).toEqual([]);
	});
});
