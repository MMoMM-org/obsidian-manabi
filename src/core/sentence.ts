/**
 * Example-sentence lines (PRD Feature 12, AC-12.2): one line per non-empty
 * part in `sentenceOrder`, each prefixed with its configured icon.
 */

import type { SentencePart, Settings } from "./settings";
import { oneLine } from "./text";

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

/** The lines around an insertion point; an editor or a split document. */
export interface LineSource {
	line(n: number): string;
	lineCount: number;
}

export interface Pos {
	line: number;
	ch: number;
}

const FRONTMATTER_FENCE = "---";

function isBlank(text: string): boolean {
	return text.trim() === "";
}

/** True when line `n` closes the frontmatter that opens on line 0. */
function closesFrontmatter(doc: LineSource, n: number): boolean {
	if (n < 1 || doc.line(0).trim() !== FRONTMATTER_FENCE || doc.line(n).trim() !== FRONTMATTER_FENCE) return false;
	for (let i = 1; i < n; i++) if (doc.line(i).trim() === FRONTMATTER_FENCE) return false;
	return true;
}

function separatorBefore(doc: LineSource, from: Pos): string {
	if (!isBlank(doc.line(from.line).slice(0, from.ch))) return "\n\n";
	const above = from.line - 1;
	if (above < 0 || isBlank(doc.line(above)) || closesFrontmatter(doc, above)) return "";
	return "\n";
}

function separatorAfter(doc: LineSource, to: Pos): string {
	if (!isBlank(doc.line(to.line).slice(to.ch))) return "\n\n";
	const below = to.line + 1;
	if (below >= doc.lineCount || isBlank(doc.line(below))) return "";
	return "\n";
}

/**
 * Line breaks around an inserted example sentence (#28): one blank line
 * before and after the block, counting the blank lines already there; none
 * at the start or end of the note or directly below the frontmatter.
 */
export function sentenceSeparators(doc: LineSource, from: Pos, to: Pos): { before: string; after: string } {
	return { before: separatorBefore(doc, from), after: separatorAfter(doc, to) };
}
