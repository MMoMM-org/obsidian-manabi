/**
 * The `manabi-*` code blocks (SDD Internal API Changes, code blocks table).
 * T7.1 wires them in `onload`:
 *
 *   registerCodeBlocks(this, {
 *     app: this.app, index, settings: () => this.settings,
 *     actions: createFormActions(formServices, addExampleSentence),
 *     home: { initState, initialize, onInitStateChange },
 *   });
 *
 * `index` is the `VaultIndexService`; `addExampleSentence(path)` comes from
 * T5.3; `home` are the HomeServices (see block.ts).
 */

import type { Plugin } from "obsidian";
import { ManabiBlockChild, type BlockDef, type ViewDeps } from "./block";
import { actionsBlock } from "./Actions";
import { bookChaptersBlock } from "./BookChapters";
import { chapterNotesBlock } from "./ChapterNotes";
import { collectionNotesBlock } from "./CollectionNotes";
import { homeBlock } from "./Home";
import { verbListBlock } from "./VerbList";
import { vocabCardBlock } from "./VocabCard";
import { wordFormsBlock } from "./WordForms";

export type { BlockDef, ViewActions, ViewDeps, ViewIndex } from "./block";

export const CODE_BLOCKS: readonly BlockDef[] = [
	vocabCardBlock,
	wordFormsBlock,
	bookChaptersBlock,
	chapterNotesBlock,
	collectionNotesBlock,
	verbListBlock,
	actionsBlock,
	homeBlock,
];

/** One `MarkdownRenderChild` per rendered block, unloaded by Obsidian with its section. */
export function registerCodeBlocks(plugin: Pick<Plugin, "registerMarkdownCodeBlockProcessor">, deps: ViewDeps, blocks: readonly BlockDef[] = CODE_BLOCKS): void {
	for (const def of blocks) {
		plugin.registerMarkdownCodeBlockProcessor(def.language, (source, el, ctx) => {
			ctx.addChild(new ManabiBlockChild(el, def, deps, ctx.sourcePath, source));
		});
	}
}
