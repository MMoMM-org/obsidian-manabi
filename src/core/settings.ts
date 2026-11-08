/**
 * `data.json` shape (SDD "Data Storage Changes"). Types only so far: the
 * defaults and `migrate()` follow with the settings model.
 */

import type { TemplateId, VocabType } from "./types";

export type FolderRole =
	| "vocab"
	| "kanji"
	| "grammar"
	| "collections"
	| "notes"
	| "books"
	| "exercises"
	| "templates"
	| "home";

export type SentencePart = "ja" | "reading" | "native" | "en" | "romaji";

export interface Settings {
	tagRoot: string;
	/** `native: ""` = none. */
	languages: { english: boolean; native: string; preferNativeDescription: boolean };
	romaji: { enabled: boolean; style: "doubled" | "macron"; kanaAssist: boolean };
	translate: { english: boolean; native: boolean };
	flashcards: { enabled: boolean; direction: "both" | "one"; tag: string; followSr: boolean };
	/** `enabled: null` = auto. */
	linker: { enabled: boolean | null; excludedFolders: string[] };
	/** NFC. */
	folders: Record<FolderRole, string>;
	bookFolderPattern: string;
	templateFolder: string;
	openAfterCreate: "tab" | "split" | "none";
	/** Text/emoji only in v1. */
	icons: { enabled: boolean; ja: string; romaji: string; english: string; native: string };
	sentenceOrder: SentencePart[];
	templateNotices: boolean;
	ribbon: boolean;
	bannerPrefixes: string[];
}

export interface TemplateManifest {
	/** Plugin version of the last update notice. */
	lastNotifiedVersion: string;
	entries: Record<TemplateId, { writtenHash: string; skippedHashes: string[] }>;
}

export interface ManabiData {
	schemaVersion: 1;
	settings: Settings;
	initState: "never" | "dismissed" | "done";
	templates: TemplateManifest;
	ui: { lastVocabType: VocabType };
}
