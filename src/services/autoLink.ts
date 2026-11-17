/**
 * The automatic-link anchor shared by Live Preview (linker-cm6) and Reading
 * view (linker-reading): `a.internal-link.mnb-auto-link` whose `href` and
 * `data-href` are the target path without `.md`, built text-only.
 */

/** Class of every automatic link, next to Obsidian's `internal-link`. */
export const AUTO_LINK_CLASS = "mnb-auto-link";

/** Link text Obsidian resolves: the vault path without `.md`. */
export function linkTextOf(path: string): string {
	return path.replace(/\.md$/i, "");
}

/** A detached anchor for `text` linking to `target`; inserting it adopts it into the parent's document. */
export function createAutoLink(text: string, target: string): HTMLAnchorElement {
	const linktext = linkTextOf(target);
	return createEl("a", {
		cls: ["internal-link", AUTO_LINK_CLASS],
		text,
		href: linktext,
		attr: { "data-href": linktext },
	});
}
