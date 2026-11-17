/**
 * Seeded vault generator for service and perf tests.
 *
 * `nfd: true` decomposes every path (the macOS-on-disk spelling) so NFC/NFD
 * handling is tested with generated names — NFD names are never committed
 * (SDD Implementation Gotchas). Kind tags are the schema's (`vocabTag` with a
 * random vocab type, `kindTag` otherwise), so every note classifies.
 */

import { stringify } from "yaml";
import { DEFAULT_TAG_ROOT, VOCAB_TYPES, kindTag, vocabTag } from "../../src/core/schema";
import { FakeVault } from "./fakeVault";

export type GeneratedKind = "vocab" | "kanji" | "grammar";

export interface MakeVaultOptions {
	seed?: number;
	notes?: number;
	nfd?: boolean;
	kinds?: GeneratedKind[];
}

export interface GeneratedFile {
	path: string;
	content: string;
}

/** Folder names include voiced kana (ご, が, ぶ) so NFD differs from NFC. */
const FOLDERS: Record<GeneratedKind, string> = {
	vocab: "日本語の柱/語彙 - ごい",
	kanji: "日本語の柱/漢字 - かんじ",
	grammar: "日本語の柱/文法 - ぶんぽう",
};

const KANA = [..."あいうえおかきくけこがぎぐげごさしすせそざじずぜぞたちつてとだでどなにぬねのはひふへほばびぶべぼぱぴぷぺぽまみむめもやゆよらりるれろわん"];
const KANJI = [..."日本語学生先食飲見行来話読書時間人大小山川田中上下左右"];

/** mulberry32: small, fast, deterministic. */
function prng(seed: number): () => number {
	let a = seed >>> 0;
	return () => {
		a = (a + 0x6d2b79f5) >>> 0;
		let t = a;
		t = Math.imul(t ^ (t >>> 15), t | 1);
		t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
		return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
	};
}

function pick<T>(random: () => number, items: readonly T[]): T {
	const item = items[Math.floor(random() * items.length)];
	if (item === undefined) throw new Error("empty pool");
	return item;
}

function word(random: () => number, pool: readonly string[], min: number, max: number): string {
	const length = min + Math.floor(random() * (max - min + 1));
	let out = "";
	for (let i = 0; i < length; i++) out += pick(random, pool);
	return out;
}

export function generateVaultFiles(options: MakeVaultOptions = {}): GeneratedFile[] {
	const random = prng(options.seed ?? 1);
	const kinds = options.kinds ?? ["vocab", "kanji", "grammar"];
	const used = new Set<string>();
	const files: GeneratedFile[] = [];

	for (let i = 0; i < (options.notes ?? 100); i++) {
		const kind = pick(random, kinds);
		const reading = word(random, KANA, 2, 5);
		let title = kind === "kanji" ? pick(random, KANJI) : `${word(random, KANJI, 0, 2)}${reading}`;
		if (used.has(`${kind}/${title}`)) title = `${title} ${i}`;
		used.add(`${kind}/${title}`);

		const tag = kind === "vocab" ? vocabTag(DEFAULT_TAG_ROOT, pick(random, VOCAB_TYPES)) : kindTag(DEFAULT_TAG_ROOT, kind);
		const frontmatter = { tags: [tag], reading, aliases: [reading] };
		const link = files.length > 0 ? `\nSee [[${pick(random, files).path.split("/").slice(-1)[0]?.replace(/\.md$/, "")}]].\n` : "\n";
		const path = `${FOLDERS[kind]}/${title}.md`;
		files.push({
			path: options.nfd ? path.normalize("NFD") : path,
			content: `---\n${stringify(frontmatter)}---\n# ${title}${link}`,
		});
	}
	return files;
}

export function makeVault(options: MakeVaultOptions = {}): FakeVault {
	const vault = new FakeVault();
	vault.seed(Object.fromEntries(generateVaultFiles(options).map((f) => [f.path, f.content])));
	return vault;
}
