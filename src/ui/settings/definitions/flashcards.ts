/**
 * "Flashcards" group (mockup v4.1, states general / nosr): the line format
 * comes from `cardFormat()` (SR's while it is followed and enabled, else
 * Manabi's `:::` / `:=:` and tag); without Spaced Repetition the follow toggle
 * is disabled and a banner links to its plugin page.
 */

import { cardFormat, readSrSettings } from "../../../adapters/SrSettings";
import { SR_PLUGIN_URL } from "../links";
import { bannerItem, externalLink, helpItem, type Item, type Row, type SettingsContext } from "../context";

export function isSrEnabled(ctx: SettingsContext): boolean {
	return readSrSettings(ctx.deps.shim) !== null;
}

/** The follow toggle as shown: the stored choice while Spaced Repetition is enabled, else off. */
export function effectiveFollowSr(ctx: SettingsContext): boolean {
	return ctx.settings().flashcards.followSr && isSrEnabled(ctx);
}

function followsSr(ctx: SettingsContext): boolean {
	return cardFormat(ctx.settings(), ctx.deps.shim).source === "sr";
}

function missingSrBanner(ctx: SettingsContext): Row {
	return bannerItem("Spaced Repetition missing", "info", () => !isSrEnabled(ctx), (el) => {
		const p = el.createEl("p");
		p.appendText("Spaced Repetition is not installed or not enabled, so there is no flashcard review yet. ");
		p.appendText("Manabi still writes the lines in the format below, so they work as soon as you install the ");
		externalLink(p, "Spaced Repetition plugin ↗", SR_PLUGIN_URL);
		p.appendText(" (opens its community plugin page).");
	});
}

function formatSource(ctx: SettingsContext, source: "sr" | "manabi"): string {
	if (source === "sr") return " (from Spaced Repetition)";
	return isSrEnabled(ctx) ? " (Manabi's settings)" : " (Spaced Repetition defaults Manabi expects)";
}

function formatLine(ctx: SettingsContext): Row {
	return helpItem("Flashcard format", (el) => {
		const { separators, tag, source } = cardFormat(ctx.settings(), ctx.deps.shim);
		el.appendText(source === "sr" ? "Format in use: " : "Lines are written as: ");
		el.createEl("code", { text: separators.oneWay });
		el.appendText(" one-way · ");
		el.createEl("code", { text: separators.bothWays });
		el.appendText(" both ways · tag ");
		el.createEl("code", { text: `#${tag}` });
		el.appendText(formatSource(ctx, source));
	});
}

function validateCardTag(value: string): string | void {
	if (value === "" || /\s/.test(value) || value.includes("#")) return "Enter one tag without spaces or #.";
}

export function flashcardItems(ctx: SettingsContext): Item[] {
	const sr = isSrEnabled(ctx);
	return [
		{
			type: "group",
			heading: "Flashcards",
			items: [
				{
					name: "Flashcard line",
					desc: "Add one flashcard line to new vocab and kanji notes. Manabi only writes the line; reviewing is done by the Spaced Repetition plugin.",
					control: { type: "toggle", key: "flashcards.enabled" },
				},
				{
					name: "Direction",
					desc: "One-way asks for the meaning; both ways also asks for the word.",
					control: { type: "dropdown", key: "flashcards.direction", options: { both: "Both ways", one: "One-way" } },
				},
				missingSrBanner(ctx),
				{
					name: "Follow Spaced Repetition",
					desc: sr ? "Use the separators, the first flashcard tag and the first “Tags to review” entry set in Spaced Repetition." : "Available when Spaced Repetition is enabled.",
					control: { type: "toggle", key: "flashcards.followSr", disabled: () => !isSrEnabled(ctx) },
				},
				formatLine(ctx),
				{
					name: "Flashcard tag",
					desc: sr ? "Used only while Spaced Repetition is not followed." : "Tag for new flashcard lines.",
					control: { type: "text", key: "flashcards.tag", validate: validateCardTag, disabled: () => followsSr(ctx) },
				},
			],
		},
	];
}
