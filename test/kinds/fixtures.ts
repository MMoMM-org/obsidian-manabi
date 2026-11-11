/** Shared fixtures for kind tests (pure, node env). */

import type { Schedule } from "../../src/core/form/store";
import { defaultData, type Settings } from "../../src/core/settings";
import type { ContextNote, IndexReader, Ports, TranslateResult } from "../../src/core/types";

type SettingsPatch = { [K in keyof Settings]?: Settings[K] extends unknown[] ? Settings[K] : Partial<Settings[K]> | Settings[K] };

/**
 * Default settings with a one-level merge: an object section (`languages`,
 * `romaji`, …) is merged key by key, so `{ romaji: { enabled: false } }` keeps
 * the other romaji defaults; scalars and arrays (`tagRoot`, `copyBookProperties`)
 * are replaced whole. The merge goes one level deep only.
 */
export function settingsWith(patch: SettingsPatch = {}): Settings {
	const base = defaultData().settings;
	const out: Record<string, unknown> = { ...base };
	for (const [key, value] of Object.entries(patch)) {
		const current = out[key];
		const isSection = typeof current === "object" && current !== null && !Array.isArray(current);
		out[key] = isSection ? { ...current, ...(value as object) } : value;
	}
	return out as unknown as Settings;
}

/** Deterministic timer: callbacks run only when the test advances the clock. */
export function manualClock(): { schedule: Schedule; advance: (ms: number) => void } {
	let now = 0;
	const timers = new Map<number, { at: number; fn: () => void }>();
	let nextId = 0;
	const schedule: Schedule = (fn, ms) => {
		const id = nextId++;
		timers.set(id, { at: now + ms, fn });
		return () => timers.delete(id);
	};
	const advance = (ms: number): void => {
		now += ms;
		for (const [id, t] of [...timers]) {
			if (t.at > now) continue;
			timers.delete(id);
			t.fn();
		}
	};
	return { schedule, advance };
}

export const emptyIndex = { state: "ready" } as IndexReader;

export function portsFor(settings: Settings): Ports {
	return { settings, translate: { isAvailable: () => false, translate: () => Promise.resolve({ ok: false, reason: "missing" }) } };
}

/** An available Translate whose answers come from `table[to][text]`; unknown text fails. Records every call. */
export function translatingPorts(
	settings: Settings,
	table: Record<string, Record<string, string>>,
): Ports & { calls: Array<{ text: string; to: string }> } {
	const calls: Array<{ text: string; to: string }> = [];
	const translate = (text: string, to: string): Promise<TranslateResult> => {
		calls.push({ text, to });
		const value = table[to]?.[text];
		return Promise.resolve(value === undefined ? { ok: false, reason: "error" } : { ok: true, value });
	};
	return { settings, calls, translate: { isAvailable: () => true, translate } };
}

export function bookContext(extra: Partial<ContextNote> = {}): ContextNote {
	return { path: "Books/Genki.md", kind: "book", bookCode: "GenSV1", title: "Genki Vol 1", tags: [], props: {}, ...extra };
}

export function chapterContext(extra: Partial<ContextNote> = {}): ContextNote {
	return {
		path: "Books/GenSV1C01 - あいさつ.md",
		kind: "chapter",
		bookCode: "GenSV1",
		chapterCode: "GenSV1C01",
		title: "GenSV1C01 - あいさつ",
		tags: [],
		props: {},
		...extra,
	};
}
