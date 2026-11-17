/**
 * Card separators and tag from the Spaced Repetition plugin (SDD ADR-13,
 * PRD AC-9.2). The runtime path `plugins["obsidian-spaced-repetition"]
 * .data.settings` is unverified, so each field is guarded and falls back on
 * its own: `:::` (one way), `:=:` (both ways) and Manabi's tag setting.
 */

import { DEFAULT_SEPARATORS, type CardSeparators } from "../core/flashcard";
import type { Settings } from "../core/settings";
import { isObject, type PluginShim } from "./PluginShim";

export const SR_PLUGIN_ID = "obsidian-spaced-repetition";

export interface SrCardSettings {
	oneWay?: string;
	bothWays?: string;
	/** First flashcard tag without the leading `#`. */
	tag?: string;
}

export interface CardFormat {
	separators: CardSeparators;
	tag: string;
	/** "sr" while Spaced Repetition is followed, even for fields that fell back. */
	source: "sr" | "manabi";
}

/** Usable SR fields, `{}` when its settings cannot be read, null while SR is not enabled. */
export function readSrSettings(shim: PluginShim): SrCardSettings | null {
	const plugin = shim.getPlugin(SR_PLUGIN_ID);
	if (plugin === null) return null;
	const settings = settingsOf(plugin);
	if (settings === null) return {};
	const read: SrCardSettings = {};
	const oneWay = separator(settings["singleLineCardSeparator"]);
	const bothWays = separator(settings["singleLineReversedCardSeparator"]);
	const tag = firstTag(settings["flashcardTags"]);
	if (oneWay !== undefined) read.oneWay = oneWay;
	if (bothWays !== undefined) read.bothWays = bothWays;
	if (tag !== undefined) read.tag = tag;
	return read;
}

/** The card format to write: SR's while `followSr` is on and SR is enabled, else Manabi's. */
export function cardFormat(settings: Settings, shim: PluginShim): CardFormat {
	const manabiTag = settings.flashcards.tag;
	const sr = settings.flashcards.followSr ? readSrSettings(shim) : null;
	if (sr === null) return { separators: { ...DEFAULT_SEPARATORS }, tag: manabiTag, source: "manabi" };
	return { separators: distinct(sr), tag: sr.tag ?? manabiTag, source: "sr" };
}

/** Settings whose card tag is the format's, so the kinds' tags carry it (AC-9.2). */
export function withCardTag(settings: Settings, format: CardFormat): Settings {
	return { ...settings, flashcards: { ...settings.flashcards, tag: format.tag } };
}

/** Identical separators would make one-way and both-ways cards indistinguishable. */
function distinct(sr: SrCardSettings): CardSeparators {
	const oneWay = sr.oneWay ?? DEFAULT_SEPARATORS.oneWay;
	const bothWays = sr.bothWays ?? DEFAULT_SEPARATORS.bothWays;
	return oneWay === bothWays ? { ...DEFAULT_SEPARATORS } : { oneWay, bothWays };
}

function settingsOf(plugin: object): Record<string, unknown> | null {
	try {
		const data: unknown = (plugin as { data?: unknown }).data;
		const settings = isObject(data) ? data["settings"] : undefined;
		return isObject(settings) ? settings : null;
	} catch {
		return null;
	}
}

function separator(value: unknown): string | undefined {
	return typeof value === "string" && value !== "" && !/[\r\n]/.test(value) ? value : undefined;
}

function firstTag(value: unknown): string | undefined {
	if (!Array.isArray(value)) return undefined;
	const first: unknown = value[0];
	if (typeof first !== "string") return undefined;
	const tag = first.trim().replace(/^#/, "").trim();
	return tag === "" ? undefined : tag;
}
