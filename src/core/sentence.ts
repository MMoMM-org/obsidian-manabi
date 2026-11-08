/**
 * Example-sentence lines (PRD Feature 12, AC-12.2): one line per non-empty
 * part in `sentenceOrder`, each prefixed with its configured icon.
 */

import type { SentencePart, Settings } from "./settings";

export type SentenceSettings = Pick<Settings, "sentenceOrder" | "icons">;

export interface SentenceInput {
	ja: string;
	reading?: string;
	native?: string;
	en?: string;
	romaji?: string;
	/** "Insert reading line" ticked. */
	includeReading: boolean;
}

/** The settings carry no reading icon; the kana line uses this one (mockup). */
export const READING_ICON = "あ";

const LINE_BREAKS = /\s*[\r\n]\s*/g;

export function sentenceLines(input: SentenceInput, settings: SentenceSettings): string[] {
	const { icons } = settings;
	const parts: Record<SentencePart, { text: string | undefined; icon: string }> = {
		ja: { text: input.ja, icon: icons.ja },
		reading: { text: input.includeReading ? input.reading : undefined, icon: READING_ICON },
		native: { text: input.native, icon: icons.native },
		en: { text: input.en, icon: icons.english },
		romaji: { text: input.romaji, icon: icons.romaji },
	};
	return [...new Set(settings.sentenceOrder)].flatMap((part) => {
		const text = oneLine(parts[part].text ?? "");
		if (text === "") return [];
		const icon = icons.enabled ? parts[part].icon.trim() : "";
		return [icon === "" ? text : `${icon} ${text}`];
	});
}

function oneLine(s: string): string {
	return s.trim().replace(LINE_BREAKS, " ");
}
