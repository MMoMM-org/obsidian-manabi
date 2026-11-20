/**
 * ReviewTagToggle (spec 002 RV-3.1, RV-3.2, RV-3.5; SDD Internal API Changes,
 * Error Handling, ADR-5): the "Toggle review tag" command's write. A note
 * with any tag under the review root loses all of them (hand-made sub-tags
 * too); a note without gets the review tags derived from its frontmatter tags.
 * One `processFrontMatter` callback, `handsoff` checked from the cache
 * (inline tags included) and again inside. Only `tags` is ever written.
 */

import { getAllTags, type FileManager, type MetadataCache, type TFile } from "obsidian";
import type { PluginShim } from "../adapters/PluginShim";
import { reviewRoot } from "../adapters/SrSettings";
import { isReviewKind, reviewTags, reviewTagsIn, type ReviewKind } from "../core/review";
import { PROP, frontmatterTags, isHandsoffTag } from "../core/schema";
import type { Settings } from "../core/settings";
import { errorText, tagKey } from "../core/text";
import { classify } from "../kinds/registry";

/** The slice of `App` the toggle uses. */
export interface ToggleApp {
	metadataCache: Pick<MetadataCache, "getFileCache">;
	fileManager: Pick<FileManager, "processFrontMatter">;
}

export interface ReviewTagToggleDeps {
	app: ToggleApp;
	/** Spaced Repetition lookup for the review root. */
	shim: PluginShim;
	settings: () => Settings;
}

export type ToggleResult =
	| { ok: true; change: "added" | "removed"; tags: string[]; message: string }
	| { ok: false; reason: "not-reviewable" | "no-root" | "handsoff" | "no-kind-tag" | "write-failed"; message: string };

type Frontmatter = Record<string, unknown>;

/** Thrown inside `processFrontMatter` to leave the note unwritten. */
class Stop extends Error {
	constructor(readonly result: ToggleResult) {
		super(result.message);
	}
}

const HANDSOFF: ToggleResult = { ok: false, reason: "handsoff", message: "This note is tagged handsoff. Manabi never changes it." };
const NOT_REVIEWABLE: ToggleResult = { ok: false, reason: "not-reviewable", message: "Only vocab, kanji, grammar and personal notes carry review tags." };
const NO_ROOT: ToggleResult = {
	ok: false,
	reason: "no-root",
	message: "There is no valid review tag, so nothing was changed. Choose a review tag in the settings.",
};
const NO_KIND_TAG: ToggleResult = {
	ok: false,
	reason: "no-kind-tag",
	message: "No kind tag found in the note's properties, so there are no review tags to add.",
};

function changed(change: "added" | "removed", tags: string[]): ToggleResult {
	const verb = change === "added" ? "Added" : "Removed";
	return { ok: true, change, tags, message: `${verb} review tags: ${tags.map((t) => `#${t}`).join(", ")}` };
}

export class ReviewTagToggle {
	constructor(private readonly deps: ReviewTagToggleDeps) {}

	/** Removes the note's review tags, or adds them when it has none. Never throws. */
	async toggle(file: TFile): Promise<ToggleResult> {
		const settings = this.deps.settings();
		const cache = this.deps.app.metadataCache.getFileCache(file);
		const cachedTags = cache === null ? [] : (getAllTags(cache) ?? []);
		const kind = classify({ path: file.path, tags: cachedTags }, settings);
		if (kind === null || !isReviewKind(kind)) return NOT_REVIEWABLE;
		if (cachedTags.some(isHandsoffTag)) return HANDSOFF;
		const root = reviewRoot(settings, this.deps.shim).tag;
		if (root === null) return NO_ROOT;
		let result: ToggleResult = NO_KIND_TAG;
		try {
			await this.deps.app.fileManager.processFrontMatter(file, (fm: Frontmatter) => {
				result = applyToggle(fm, kind, root, settings.tagRoot);
			});
			return result;
		} catch (e) {
			if (e instanceof Stop) return e.result;
			return { ok: false, reason: "write-failed", message: `The note was not changed: its properties could not be written (${errorText(e)}).` };
		}
	}
}

/** The toggle on one frontmatter object; throws Stop to leave it unwritten. */
function applyToggle(fm: Frontmatter, kind: ReviewKind, root: string, tagRoot: string): ToggleResult {
	const tags = frontmatterTags(fm[PROP.tags]);
	if (tags.some(isHandsoffTag)) throw new Stop(HANDSOFF);
	const present = reviewTagsIn(tags, root);
	if (present.length > 0) {
		const presentKeys = new Set(present.map(tagKey));
		fm[PROP.tags] = tags.filter((t) => !presentKeys.has(tagKey(t)));
		return changed("removed", present);
	}
	const wanted = reviewTags(tags, kind, root, tagRoot);
	if (wanted.length === 0) throw new Stop(NO_KIND_TAG);
	fm[PROP.tags] = [...tags, ...wanted];
	return changed("added", wanted);
}
