/**
 * Kind registry and note classification (SDD "Data Storage Changes",
 * Classification). Kinds are built per form from the current settings, so
 * field visibility can close over them (`FieldBase.visible` sees only the
 * FormState). Classification uses the kind tags from `core/schema` only and
 * never depends on which kinds are registered.
 */

import type { ClassifyNote } from "../core/index/store";
import { KIND_IDS, kindTag, noteTag, vocabTag, VOCAB_TYPES } from "../core/schema";
import type { Settings } from "../core/settings";
import { nfc, nk, tagKey } from "../core/text";
import type { KindId } from "../core/types";
import { bookKind } from "./book";
import { chapterKind } from "./chapter";
import { collectionKind } from "./collection";
import { exerciseKind } from "./exercise";
import { grammarKind } from "./grammar";
import { kanjiKind } from "./kanji";
import { noteKind } from "./note";
import type { NoteKind } from "./types";
import { vocabKind } from "./vocab";

/** Builds a kind for the current settings; must keep the same field ids for any settings (hide, never omit). */
export type KindFactory = (settings: Settings) => NoteKind;
export type KindFactories = Readonly<Partial<Record<KindId, KindFactory>>>;

/** Every note kind of the schema; the example-sentence form is a FormSpec, not a kind. */
export const KIND_FACTORIES: KindFactories = {
	vocab: vocabKind,
	kanji: kanjiKind,
	grammar: grammarKind,
	collection: collectionKind,
	note: noteKind,
	book: bookKind,
	chapter: chapterKind,
	exercise: exerciseKind,
};

export interface KindRegistry {
	/** Registered ids in schema order. */
	ids(): KindId[];
	get(id: KindId, settings: Settings): NoteKind | null;
	all(settings: Settings): NoteKind[];
}

export function createRegistry(factories: KindFactories): KindRegistry {
	const entries = KIND_IDS.flatMap((id) => {
		const factory = factories[id];
		return factory === undefined ? [] : [{ id, factory }];
	});
	const build = (id: KindId, factory: KindFactory, settings: Settings): NoteKind => {
		const kind = factory(settings);
		if (kind.id !== id) throw new Error(`Kind factory for ${id} built kind ${kind.id}`);
		return kind;
	};
	return {
		ids: () => entries.map((e) => e.id),
		get: (id, settings) => {
			const factory = factories[id];
			return factory === undefined ? null : build(id, factory, settings);
		},
		all: (settings) => entries.map((e) => build(e.id, e.factory, settings)),
	};
}

export const registry: KindRegistry = createRegistry(KIND_FACTORIES);

type ClassifySettings = Pick<Settings, "tagRoot" | "templateFolder">;
type TagRule = { kind: KindId; matches: (tag: string) => boolean };

const NEW_TEMPLATE_FILE = /\.new\.md$/i;
const TRAILING_SLASHES = /\/+$/;

/** Kind-tag rules in SDD order; tags are compared as `nk` keys. */
function tagRules(root: string): TagRule[] {
	const exact = (kind: Exclude<KindId, "vocab" | "note">): TagRule => {
		const key = nk(kindTag(root, kind));
		return { kind, matches: (tag) => tag === key };
	};
	const vocab = new Set(VOCAB_TYPES.map((t) => nk(vocabTag(root, t))));
	const note = nk(noteTag(root));
	const noteSub = `${note}/`;
	return [
		{ kind: "vocab", matches: (tag) => vocab.has(tag) },
		exact("kanji"),
		exact("grammar"),
		exact("collection"),
		exact("book"),
		exact("chapter"),
		exact("exercise"),
		{ kind: "note", matches: (tag) => tag === note || (tag.startsWith(noteSub) && tag.length > noteSub.length) },
	];
}

/**
 * Notes the index and linker never see: the template folder and saved
 * `*.new.md` template versions (they contain `{{…}}`; SDD Implementation Gotchas).
 */
export function isIndexExcluded(path: string, settings: Pick<Settings, "templateFolder">): boolean {
	if (NEW_TEMPLATE_FILE.test(path)) return true;
	// An empty folder never matches: vault paths have no leading "/".
	const folder = nfc(settings.templateFolder).replace(TRAILING_SLASHES, "");
	return nfc(path).startsWith(`${folder}/`);
}

/** `classify` bound to the settings, for the index store; the tag rules are built once. */
export function classifier(settings: ClassifySettings): ClassifyNote {
	const rules = tagRules(settings.tagRoot);
	return (note) => {
		if (isIndexExcluded(note.path, settings)) return null;
		const keys = note.tags.map(tagKey);
		return rules.find((r) => keys.some(r.matches))?.kind ?? null;
	};
}

/**
 * The note's kind from its kind tag under the configured root, or null (not a
 * Manabi note). For one-off use; use `classifier(settings)` in loops and hot paths.
 */
export function classify(note: { path: string; tags: readonly string[] }, settings: ClassifySettings): KindId | null {
	return classifier(settings)(note);
}
