/**
 * Card separators and tag from the Spaced Repetition plugin (SDD ADR-13,
 * PRD AC-9.2). The runtime path `plugins["obsidian-spaced-repetition"]
 * .data.settings` is unverified, so each field is guarded and falls back on
 * its own: `:::` (one way), `:=:` (both ways) and Manabi's tag setting.
 * The review root (spec 002 ADR-3, ADR-4) comes from SR's first `tagsToReview`
 * entry, else from Manabi's review tag.
 */

import { DEFAULT_SEPARATORS, type CardSeparators } from "../core/flashcard";
import { validateReviewTag, type ReviewRoot } from "../core/review";
import { defaultData, type Settings } from "../core/settings";
import { isObject, type PluginShim } from "./PluginShim";

export const SR_PLUGIN_ID = "obsidian-spaced-repetition";

export interface SrCardSettings {
	oneWay?: string;
	bothWays?: string;
	/** First flashcard tag without the leading `#`. */
	tag?: string;
	/** First review tag (`tagsToReview`) without the leading `#`. */
	reviewTag?: string;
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
	const reviewTag = firstTag(settings["tagsToReview"]);
	if (oneWay !== undefined) read.oneWay = oneWay;
	if (bothWays !== undefined) read.bothWays = bothWays;
	if (tag !== undefined) read.tag = tag;
	if (reviewTag !== undefined) read.reviewTag = reviewTag;
	return read;
}

/** The card format to write: SR's while `followSr` is on and SR is enabled, else Manabi's. */
export function cardFormat(settings: Settings, shim: PluginShim): CardFormat {
	const manabiTag = settings.flashcards.tag;
	const sr = settings.flashcards.followSr ? readSrSettings(shim) : null;
	if (sr === null) return { separators: { ...DEFAULT_SEPARATORS }, tag: manabiTag, source: "manabi" };
	return { separators: distinct(sr), tag: sr.tag ?? manabiTag, source: "sr" };
}

/**
 * The review root to write (RV-1.5, RV-2.2, RV-2.3): SR's review tag while
 * `followSr` is on (ADR-3) and SR is enabled, else Manabi's. An SR tag at or
 * under the tag root falls back with `sr-collides` (ADR-4); any other invalid
 * SR tag falls back silently. Manabi's own tag is checked too (RV-1.4), since
 * a hand-edited data.json passes migration's type check: an invalid one falls
 * back to the default review tag.
 */
export function reviewRoot(settings: Settings, shim: PluginShim): ReviewRoot {
	const manabi: ReviewRoot = { tag: manabiReviewTag(settings), source: "manabi" };
	const srTag = settings.flashcards.followSr ? readSrSettings(shim)?.reviewTag : undefined;
	if (srTag === undefined) return manabi;
	const checked = validateReviewTag(srTag, settings.tagRoot);
	if (checked.ok) return { tag: checked.value, source: "sr" };
	return checked.reason === "tag-root" ? { ...manabi, reason: "sr-collides" } : manabi;
}

/**
 * Manabi's stored review tag, or the default when it is invalid. A tag root
 * equal to the default (or above it) makes the default collide as well; it
 * is still returned, so review tags then read as classification tags. Open
 * decision: ReviewRoot has no "no root" case to let callers skip.
 */
function manabiReviewTag(settings: Settings): string {
	const checked = validateReviewTag(settings.reviews.tag, settings.tagRoot);
	return checked.ok ? checked.value : defaultData().settings.reviews.tag;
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
