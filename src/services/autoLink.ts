/**
 * The automatic-link DOM shared by Live Preview (linker-cm6) and Reading view
 * (linker-reading), built text-only (spec 005 SDD, Internal API Changes):
 *
 * - one target: `a.internal-link.mnb-auto-link` whose `href` and `data-href`
 *   are the target path without `.md`, so Obsidian previews and opens it;
 * - several targets: `a.mnb-auto-link.mnb-ambiguous` without `internal-link`
 *   (Obsidian adds no preview or click of its own), focusable, named
 *   "<text>, <n> targets", `data-href` the primary target; `targetsOf` returns
 *   its ranked targets. With `display.numberedTargets` it is wrapped together
 *   with `span.mnb-target-numbers`: `[1|2…]`, one native `a.internal-link` per
 *   target, hidden from assistive technology (the strip and menu are the
 *   accessible route).
 *
 * Word types (spec 006, ADR-2, ADR-6): the link (single or ambiguous anchor)
 * gets `data-mnb-word-type` for the coloured type and, for a custom colour,
 * `--mnb-word-type-color`; its `aria-description` carries the agreed type
 * whether or not colours are shown. The type stays out of the `aria-label`:
 * Obsidian shows a tooltip for it on Mod-hover in Live Preview. A single
 * target has no `aria-label`; an ambiguous one keeps spec 005's
 * "<text>, <n> targets". No `title` attribute.
 */

import { agreedWordType, colouredWordType, type TypedTarget, type WordType } from "../core/linker/wordType";
import type { LinkerDisplay } from "./Linker";

/** Class of every automatic link, next to Obsidian's `internal-link`. */
export const AUTO_LINK_CLASS = "mnb-auto-link";

/** Extra class of an automatic link with several targets (double underline). */
export const AMBIGUOUS_CLASS = "mnb-ambiguous";

/** Wrapper of the `[1|2…]` target numbers. */
export const TARGET_NUMBERS_CLASS = "mnb-target-numbers";
const GROUP_CLASS = "mnb-ambiguous-group";

const ambiguousTargets = new WeakMap<Element, readonly TypedTarget[]>();

/** Link text Obsidian resolves: the vault path without `.md`. */
export function linkTextOf(path: string): string {
	return path.replace(/\.md$/i, "");
}

/** The ranked typed targets of an ambiguous anchor; null for any other element. */
export function targetsOf(el: Element): readonly TypedTarget[] | null {
	return ambiguousTargets.get(el) ?? null;
}

/**
 * A detached automatic link for `text` to its ranked `targets`; inserting it
 * adopts it into the parent's document.
 */
export function createAutoLink(text: string, targets: readonly TypedTarget[], display: LinkerDisplay): HTMLElement {
	const [primary] = targets;
	if (primary === undefined) throw new RangeError("An automatic link needs at least one target.");
	const agreed = agreedWordType(targets);
	if (targets.length === 1) {
		const link = createInternalLink(text, primary.path, [AUTO_LINK_CLASS]);
		describeWordType(link, agreed);
		applyWordTypeColour(link, targets, display);
		return link;
	}

	const anchor = createEl("a", {
		cls: [AUTO_LINK_CLASS, AMBIGUOUS_CLASS],
		text,
		attr: {
			role: "link",
			tabindex: "0",
			"aria-label": `${text}, ${targets.length} targets`,
			"data-href": linkTextOf(primary.path),
		},
	});
	describeWordType(anchor, agreed);
	applyWordTypeColour(anchor, targets, display);
	ambiguousTargets.set(anchor, targets);
	if (!display.numberedTargets) return anchor;

	const group = createSpan({ cls: GROUP_CLASS });
	group.append(anchor, createTargetNumbers(targets));
	return group;
}

/** `aria-description` naming the agreed type, independent of colours (ADR-6). */
function describeWordType(link: HTMLElement, agreed: WordType | null): void {
	if (agreed !== null) link.setAttribute("aria-description", agreed);
}

/** `data-mnb-word-type` for a coloured type, plus the user's custom colour when one is set (ADR-2). */
function applyWordTypeColour(link: HTMLElement, targets: readonly TypedTarget[], display: LinkerDisplay): void {
	const coloured = colouredWordType(targets, display.wordTypes);
	if (coloured === null) return;
	link.setAttribute("data-mnb-word-type", coloured);
	const color = display.wordTypes[coloured].color;
	if (color !== null) link.setCssProps({ "--mnb-word-type-color": color });
}

function createInternalLink(text: string, path: string, extraClasses: readonly string[]): HTMLAnchorElement {
	const linktext = linkTextOf(path);
	return createEl("a", {
		cls: ["internal-link", ...extraClasses],
		text,
		href: linktext,
		attr: { "data-href": linktext },
	});
}

/** `[1|2…]`: one native internal link per target, in ranking order. */
function createTargetNumbers(targets: readonly TypedTarget[]): HTMLSpanElement {
	const numbers = createSpan({ cls: TARGET_NUMBERS_CLASS, attr: { "aria-hidden": "true" } });
	numbers.append("[");
	targets.forEach((target, i) => {
		if (i > 0) numbers.append("|");
		const number = createInternalLink(String(i + 1), target.path, []);
		number.setAttribute("tabindex", "-1");
		numbers.append(number);
	});
	numbers.append("]");
	return numbers;
}
