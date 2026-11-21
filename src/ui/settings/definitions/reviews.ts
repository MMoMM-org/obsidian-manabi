/**
 * "Reviews" group (spec 002 SDD "User Interface & UX", mockup v4.2 states
 * general / nosr / reviews / reviews-collide): note review on/off, per kind,
 * and Manabi's review tag. The help line names the root in use from
 * `reviewRoot()` and where it comes from; the tag field is disabled while the
 * root comes from Spaced Repetition. "Follow Spaced Repetition" lives in the
 * Flashcards group (one switch for both).
 */

import { readSrSettings, reviewRoot } from "../../../adapters/SrSettings";
import { REVIEW_KINDS, validateReviewTag, type ReviewKind, type ReviewTagResult } from "../../../core/review";
import { tagKey } from "../../../core/text";
import { helpItem, type Item, type Row, type SettingsContext } from "../context";
import { effectiveFollowSr } from "./flashcards";

const KIND_NAMES: Record<ReviewKind, string> = { vocab: "Vocab", kanji: "Kanji", grammar: "Grammar", note: "Personal notes" };

const REVIEW_TAG_ERRORS: Record<Extract<ReviewTagResult, { ok: false }>["reason"], string> = {
	empty: "Enter a review tag.",
	whitespace: "The review tag must not contain spaces.",
	hash: "Leave out the #.",
	"slash-edge": "The review tag must not start or end with / or contain //.",
	"tag-root": "The review tag must not be the tag root or lie under it.",
};

function rootFromSr(ctx: SettingsContext): boolean {
	return reviewRoot(ctx.settings(), ctx.deps.shim).source === "sr";
}

/** Why Manabi's review tag is used although Spaced Repetition is followed; nothing while it is not followed. */
function fallbackReason(ctx: SettingsContext, el: HTMLElement, collides: boolean): void {
	if (!effectiveFollowSr(ctx)) return;
	const srTag = readSrSettings(ctx.deps.shim)?.reviewTag;
	if (srTag === undefined) {
		el.appendText(" Spaced Repetition has no “Tags to review” entry, so Manabi's review tag is used.");
		return;
	}
	if (!collides) return;
	const atRoot = tagKey(srTag) === tagKey(ctx.settings().tagRoot);
	el.appendText(" Spaced Repetition's first “Tags to review” entry ");
	el.createEl("code", { text: `#${srTag}` });
	el.appendText(atRoot ? " is Manabi's tag root, so Manabi's review tag is used." : " is under Manabi's tag root, so Manabi's review tag is used.");
}

function fillTagFormat(ctx: SettingsContext, el: HTMLElement): void {
	el.empty();
	const root = reviewRoot(ctx.settings(), ctx.deps.shim);
	if (root.tag === null) {
		el.appendText("No review tags are added: the review tag is not valid with the tag root ");
		el.createEl("code", { text: `#${ctx.settings().tagRoot}` });
		el.appendText(". Choose another review tag.");
		return;
	}
	el.appendText("Tags in use: ");
	el.createEl("code", { text: `#${root.tag}/<type>` });
	el.appendText(" and ");
	el.createEl("code", { text: `#${root.tag}/chapter/<code>` });
	el.appendText(root.source === "sr" ? " (from Spaced Repetition)." : " (from Manabi's settings).");
	if (root.source === "manabi") fallbackReason(ctx, el, root.reason === "sr-collides");
	el.appendText(" Spaced Repetition lists new notes after its next sync.");
}

/** The help line, refilled in place when a review tag or the tag root is saved (the text field keeps focus). */
function tagFormatLine(ctx: SettingsContext): Row {
	let line: HTMLElement | null = null;
	const refill = (): void => {
		if (line) fillTagFormat(ctx, line);
	};
	ctx.onValueChange("reviews.tag", refill);
	ctx.onValueChange("tagRoot", refill);
	return helpItem("Review tag format", (el) => {
		line = el;
		fillTagFormat(ctx, el);
	});
}

/**
 * The Review tag row. Its description and disabled state follow `reviewRoot().source`; a saved
 * tag root can flip it (collision with Spaced Repetition's entry), so both are updated in place
 * rather than by re-rendering the tab, which would take the focus from the Tag root field.
 */
function reviewTagRow(ctx: SettingsContext): Row {
	const desc = createFragment((f) => {
		const text = f.createSpan();
		const fill = (): void => {
			text.setText(rootFromSr(ctx) ? "Used only while Spaced Repetition is not followed." : "Root tag for new review tags.");
		};
		fill();
		ctx.onValueChange("tagRoot", () => {
			fill();
			ctx.refreshDomState();
		});
	});
	return {
		name: "Review tag",
		desc,
		control: {
			type: "text",
			key: "reviews.tag",
			validate: (value: string) => checkReviewTag(ctx, value),
			disabled: () => rootFromSr(ctx),
		},
	};
}

function checkReviewTag(ctx: SettingsContext, value: string): string | void {
	const result = validateReviewTag(value, ctx.settings().tagRoot);
	if (!result.ok) return REVIEW_TAG_ERRORS[result.reason];
}

export function reviewItems(ctx: SettingsContext): Item[] {
	return [
		{
			type: "group",
			heading: "Reviews",
			items: [
				{
					name: "Note review",
					desc: "Add a review tag to new notes so Spaced Repetition's note review lists them.",
					control: { type: "toggle", key: "reviews.enabled" },
				},
				...REVIEW_KINDS.map(
					(kind): Row => ({
						name: KIND_NAMES[kind],
						desc: "Gets review tags when created.",
						control: { type: "toggle", key: `reviews.kinds.${kind}`, disabled: () => !ctx.settings().reviews.enabled },
					}),
				),
				tagFormatLine(ctx),
				reviewTagRow(ctx),
			],
		},
	];
}
