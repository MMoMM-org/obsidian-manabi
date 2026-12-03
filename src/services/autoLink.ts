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
 */

import type { LinkTarget } from "../core/linker/trie";
import type { LinkerDisplay } from "./Linker";

/** Class of every automatic link, next to Obsidian's `internal-link`. */
export const AUTO_LINK_CLASS = "mnb-auto-link";

/** Extra class of an automatic link with several targets (double underline). */
export const AMBIGUOUS_CLASS = "mnb-ambiguous";

/** Wrapper of the `[1|2…]` target numbers. */
export const TARGET_NUMBERS_CLASS = "mnb-target-numbers";
const GROUP_CLASS = "mnb-ambiguous-group";

const ambiguousTargets = new WeakMap<Element, readonly LinkTarget[]>();

/** Link text Obsidian resolves: the vault path without `.md`. */
export function linkTextOf(path: string): string {
	return path.replace(/\.md$/i, "");
}

/** The ranked targets of an ambiguous anchor; null for any other element. */
export function targetsOf(el: Element): readonly LinkTarget[] | null {
	return ambiguousTargets.get(el) ?? null;
}

/**
 * A detached automatic link for `text` to its ranked `targets`; inserting it
 * adopts it into the parent's document.
 */
export function createAutoLink(text: string, targets: readonly LinkTarget[], display: LinkerDisplay): HTMLElement {
	const [primary] = targets;
	if (primary === undefined) throw new RangeError("An automatic link needs at least one target.");
	if (targets.length === 1) return createInternalLink(text, primary.path, [AUTO_LINK_CLASS]);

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
	ambiguousTargets.set(anchor, targets);
	if (!display.numberedTargets) return anchor;

	const group = createSpan({ cls: GROUP_CLASS });
	group.append(anchor, createTargetNumbers(targets));
	return group;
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
function createTargetNumbers(targets: readonly LinkTarget[]): HTMLSpanElement {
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
