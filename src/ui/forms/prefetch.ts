/**
 * Kanji companion meanings prefetched by the vocab form (PRD AC-4.4; spec
 * README 2026-11-11): once a "Create kanji note X" toggle is ticked, Translate
 * is asked for the single character in the background, debounced, once per
 * character per form. Create never waits: it takes whatever has arrived.
 */

import type { Schedule } from "../../core/form/store";
import type { Settings } from "../../core/settings";
import type { TranslateAdapter, TranslateResult } from "../../core/types";
import type { MeaningSuggestion } from "../../kinds/kanji";
import { TRANSLATION_DEBOUNCE_MS, translationTarget } from "../../kinds/shared";

export interface PrefetchDeps {
	translate: TranslateAdapter;
	settings: Settings;
	schedule: Schedule;
	debounceMs?: number;
}

type Language = keyof MeaningSuggestion;

const LANGUAGES: ReadonlyArray<[Language, "english" | "native"]> = [
	["en", "english"],
	["native", "native"],
];

export class KanjiPrefetch {
	private readonly results = new Map<string, MeaningSuggestion>();
	private readonly started = new Set<string>();
	private readonly waiting = new Map<string, () => void>();
	private disposed = false;

	constructor(private readonly deps: PrefetchDeps) {}

	/** The ticked characters; new ones are asked after the debounce, unticked waiting ones are dropped. */
	track(chars: readonly string[]): void {
		if (this.disposed) return;
		const wanted = new Set(chars);
		for (const [char, cancel] of this.waiting) {
			if (wanted.has(char)) continue;
			cancel();
			this.waiting.delete(char);
		}
		for (const char of wanted) {
			if (this.started.has(char) || this.waiting.has(char)) continue;
			this.waiting.set(char, this.deps.schedule(() => this.start(char), this.deps.debounceMs ?? TRANSLATION_DEBOUNCE_MS));
		}
	}

	/** Meanings that have arrived for `char` (possibly none). */
	suggestion(char: string): MeaningSuggestion {
		return { ...this.results.get(char) };
	}

	dispose(): void {
		this.disposed = true;
		for (const cancel of this.waiting.values()) cancel();
		this.waiting.clear();
	}

	private start(char: string): void {
		this.waiting.delete(char);
		this.started.add(char);
		if (this.disposed || !this.deps.translate.isAvailable()) return;
		for (const [language, setting] of LANGUAGES) {
			const target = translationTarget(setting, this.deps.settings);
			if (target !== "") void this.ask(char, language, target);
		}
	}

	private async ask(char: string, language: Language, target: string): Promise<void> {
		let result: TranslateResult;
		try {
			result = await this.deps.translate.translate(char, target);
		} catch {
			return;
		}
		if (this.disposed || !result.ok) return;
		this.results.set(char, { ...this.results.get(char), [language]: result.value });
	}
}
