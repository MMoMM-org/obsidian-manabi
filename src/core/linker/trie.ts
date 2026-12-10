/**
 * Linker trie: built once from the index, patched per note, scanned for the
 * longest match (SDD Implementation Examples "Longest-match linking", ADR-4).
 * Keys and text are folded one UTF-16 unit at a time, so match offsets are
 * offsets into the original text (ADR-3).
 *
 * Layout keeps the structure under 20 MB at 100k keys (SDD Quality
 * Requirements): edges are char codes, children are one node, a small array
 * or (when wide) a Map, and a node holds its winning owner inline; the full
 * owner list exists only for keys shared by several notes, as one flat array
 * of path and owner-code pairs (no object per owner). Owners rank title
 * before alias, then by kind order, then by path (spec 005, SDD "Ranking with
 * the sole-owner code").
 */

import { nfc } from "../text";

export type TermSource = "title" | "alias";

export interface LinkTerm {
	key: string;
	source: TermSource;
}

/** Kinds whose notes are link targets. */
export type LinkKind = "vocab" | "grammar" | "kanji";

/** Fixed kind index for the sole-owner code; also the default kind order. */
export const LINK_KIND_IDS: readonly LinkKind[] = ["vocab", "grammar", "kanji"];

export interface LinkTarget {
	readonly path: string;
	readonly kind: LinkKind;
}

export interface NoteTerms {
	path: string;
	kind: LinkKind;
	terms: readonly LinkTerm[];
}

export interface Match {
	from: number;
	to: number;
	/** The primary target, `targets[0].path`. */
	target: string;
	/** Every owner of the matched key, ranked. */
	targets: readonly LinkTarget[];
}

export interface LinkTrieOptions {
	/** Rank of the kinds among owners of equal title/alias status; default `LINK_KIND_IDS`. */
	kindOrder?: readonly LinkKind[];
}

/** An owner while ranking; stored only as its path and code (see `soleCode`). */
interface Owner {
	path: string;
	isTitle: boolean;
	kind: LinkKind;
}

/**
 * Every owner of a shared key, ranked, as `[path, code, path, code, …]`.
 * Allocated at its exact length: a pair costs two slots, where an owner
 * object plus a growable array slot cost several times that.
 */
type PackedOwners = Array<string | number>;

type Children = TrieNode | TrieNode[] | Map<number, TrieNode>;

interface TrieNode {
	/** Folded UTF-16 unit of the edge from the parent. */
	code: number;
	kids: Children | null;
	/** Winning owner (title before alias, then kind order, then path), or null when no key ends here. */
	path: string | null;
	/** Sole owner's code (`soleCode`), or the packed ranked owners of a shared key; null when no key ends here. */
	owners: PackedOwners | number | null;
}

/** Above this many children a node switches from a linear array to a Map. */
const MAX_ARRAY_KIDS = 16;
const LATIN_LETTER = /\p{Script=Latin}/u;

function newNode(code: number): TrieNode {
	return { code, kids: null, path: null, owners: null };
}

/** NFC + Latin lowercase of one UTF-16 unit; a fold that would change the length is skipped. */
export function foldChar(ch: string): string {
	let folded = nfc(ch);
	if (LATIN_LETTER.test(folded)) folded = folded.toLowerCase();
	return folded.length === ch.length ? folded : ch;
}

/** `foldChar` as a char code, with fast paths for ASCII and the kana/CJK block (no NFC or case mappings there). */
function foldedCode(text: string, i: number): number {
	const code = text.charCodeAt(i);
	if (code < 0x80) return code >= 0x41 && code <= 0x5a ? code + 0x20 : code;
	if (code >= 0x3000 && code <= 0x9fff) return code;
	return foldChar(text.charAt(i)).charCodeAt(0);
}

/** The folded key; reuses the caller's string when folding changes nothing, so the trie retains no copy. */
function foldKey(key: string): string {
	const normalized = nfc(key);
	const trimmed = (normalized === key ? key : normalized).trim();
	let folded = "";
	let changed = false;
	for (let i = 0; i < trimmed.length; i++) {
		const code = foldedCode(trimmed, i);
		if (code !== trimmed.charCodeAt(i)) changed = true;
		folded += String.fromCharCode(code);
	}
	return changed ? folded : trimmed;
}

function childOf(node: TrieNode, code: number): TrieNode | undefined {
	const kids = node.kids;
	if (kids === null) return undefined;
	if (kids instanceof Map) return kids.get(code);
	if (Array.isArray(kids)) return kids.find((kid) => kid.code === code);
	return kids.code === code ? kids : undefined;
}

function addChild(node: TrieNode, child: TrieNode): void {
	const kids = node.kids;
	if (kids === null) node.kids = child;
	else if (kids instanceof Map) kids.set(child.code, child);
	else if (!Array.isArray(kids)) node.kids = [kids, child];
	else if (kids.length < MAX_ARRAY_KIDS) kids.push(child);
	else node.kids = new Map([...kids, child].map((kid) => [kid.code, kid]));
}

function removeChild(node: TrieNode, code: number): void {
	const kids = node.kids;
	if (kids instanceof Map) {
		kids.delete(code);
		if (kids.size === 0) node.kids = null;
	} else if (Array.isArray(kids)) {
		const rest = kids.filter((kid) => kid.code !== code);
		node.kids = rest.length === 1 ? rest[0]! : rest;
	} else node.kids = null;
}

/** An owner's kind and title flag as one number (≥ 1): `1 + kindIndex * 2 + (isTitle ? 1 : 0)`. */
function soleCode(owner: Owner): number {
	return 1 + LINK_KIND_IDS.indexOf(owner.kind) * 2 + (owner.isTitle ? 1 : 0);
}

function kindOfCode(code: number): LinkKind {
	return LINK_KIND_IDS[Math.floor((code - 1) / 2)]!;
}

function fromCode(path: string, code: number): Owner {
	return { path, isTitle: (code - 1) % 2 === 1, kind: kindOfCode(code) };
}

function setOwners(node: TrieNode, owners: readonly Owner[]): void {
	const top = owners[0];
	node.path = top?.path ?? null;
	if (owners.length > 1) node.owners = pack(owners);
	else node.owners = top ? soleCode(top) : null;
}

function pack(owners: readonly Owner[]): PackedOwners {
	const packed = new Array<string | number>(owners.length * 2);
	owners.forEach((owner, i) => {
		packed[i * 2] = owner.path;
		packed[i * 2 + 1] = soleCode(owner);
	});
	return packed;
}

/** The path of the owner at pair `pair` of a packed array. */
function pathAt(packed: PackedOwners, pair: number): string {
	return packed[pair * 2] as string;
}

/** The code of the owner at pair `pair` of a packed array. */
function codeAt(packed: PackedOwners, pair: number): number {
	return packed[pair * 2 + 1] as number;
}

/** The owners unpacked for ranking; only patches call it. */
function ownersOf(node: TrieNode): Owner[] {
	const owners = node.owners;
	if (!Array.isArray(owners)) return owners === null || node.path === null ? [] : [fromCode(node.path, owners)];
	const unpacked: Owner[] = [];
	for (let i = 0; i < owners.length / 2; i++) unpacked.push(fromCode(pathAt(owners, i), codeAt(owners, i)));
	return unpacked;
}

/** Runs per match while scanning, so it reads the packed pairs directly. */
function targetsOf(node: TrieNode): LinkTarget[] {
	const owners = node.owners;
	if (!Array.isArray(owners)) {
		return owners === null || node.path === null ? [] : [{ path: node.path, kind: kindOfCode(owners) }];
	}
	const targets = new Array<LinkTarget>(owners.length / 2);
	for (let i = 0; i < targets.length; i++) {
		targets[i] = { path: pathAt(owners, i), kind: kindOfCode(codeAt(owners, i)) };
	}
	return targets;
}

export class LinkTrie {
	readonly root: TrieNode = newNode(0);
	/** Index of a kind in the kind order; lower ranks first. */
	private readonly rank: (kind: LinkKind) => number;
	/** Folded keys per note path, so a note can be patched without a rebuild. */
	private readonly keysByPath = new Map<string, string[]>();
	private nodes = 1;
	private keys = 0;

	constructor(options: LinkTrieOptions = {}) {
		const order = options.kindOrder ?? LINK_KIND_IDS;
		this.rank = (kind) => {
			const index = order.indexOf(kind);
			return index === -1 ? order.length : index;
		};
	}

	get nodeCount(): number {
		return this.nodes;
	}

	get keyCount(): number {
		return this.keys;
	}

	/** Replaces every term of `path` with `terms`; the note's kind ranks it among owners of equal status. */
	setNote(path: string, terms: readonly LinkTerm[], kind: LinkKind): void {
		this.removeNote(path);
		const isTitleByKey = new Map<string, boolean>();
		for (const term of terms) {
			const key = foldKey(term.key);
			if (key === "") continue;
			isTitleByKey.set(key, term.source === "title" || (isTitleByKey.get(key) ?? false));
		}
		if (isTitleByKey.size === 0) return;
		for (const [key, isTitle] of isTitleByKey) this.insert(key, { path, isTitle, kind });
		this.keysByPath.set(path, [...isTitleByKey.keys()]);
	}

	removeNote(path: string): void {
		const keys = this.keysByPath.get(path);
		if (!keys) return;
		this.keysByPath.delete(path);
		for (const key of keys) this.remove(key, path);
	}

	private insert(key: string, owner: Owner): void {
		let node = this.root;
		for (let i = 0; i < key.length; i++) {
			const code = key.charCodeAt(i);
			let child = childOf(node, code);
			if (!child) {
				child = newNode(code);
				addChild(node, child);
				this.nodes++;
			}
			node = child;
		}
		if (node.path === null) this.keys++;
		this.addOwner(node, owner);
	}

	private addOwner(node: TrieNode, owner: Owner): void {
		const owners = ownersOf(node);
		let i = 0;
		while (i < owners.length && this.outranks(owners[i]!, owner)) i++;
		owners.splice(i, 0, owner);
		setOwners(node, owners);
	}

	/** Title before alias, then kind order, then path. */
	private outranks(a: Owner, b: Owner): boolean {
		if (a.isTitle !== b.isTitle) return a.isTitle;
		const ra = this.rank(a.kind);
		const rb = this.rank(b.kind);
		if (ra !== rb) return ra < rb;
		return a.path < b.path;
	}

	private remove(key: string, path: string): void {
		const trail: TrieNode[] = [this.root];
		for (let i = 0; i < key.length; i++) trail.push(childOf(trail[i]!, key.charCodeAt(i))!);
		const end = trail[key.length]!;
		setOwners(end, ownersOf(end).filter((owner) => owner.path !== path));
		if (end.path !== null) return;
		this.keys--;
		for (let depth = key.length; depth > 0; depth--) {
			const node = trail[depth]!;
			if (node.path !== null || node.kids !== null) return;
			removeChild(trail[depth - 1]!, node.code);
			this.nodes--;
		}
	}
}

export function buildTrie(notes: Iterable<NoteTerms>, options?: LinkTrieOptions): LinkTrie {
	const trie = new LinkTrie(options);
	for (const note of notes) trie.setNote(note.path, note.terms, note.kind);
	return trie;
}

const DOT = 0x2e;
const DASH = 0x2d;

function isKana(text: string, i: number): boolean {
	const code = text.charCodeAt(i);
	return code >= 0x3041 && code <= 0x30ff;
}

/** An okurigana dot or affix dash between two kana, as kanji notes write kun'yomi (`た.べる`, #27). */
function isKanaMark(text: string, i: number): boolean {
	const code = text.charCodeAt(i);
	return (code === DOT || code === DASH) && isKana(text, i - 1) && isKana(text, i + 1);
}

/**
 * Longest match at each position, left to right; a match resumes the scan
 * after its end. Inside a match, a kana mark the key does not contain is
 * skipped, so `た.べる` matches the key `たべる`; offsets stay in the text.
 */
export function scan(text: string, trie: LinkTrie, from = 0): Match[] {
	const out: Match[] = [];
	let i = 0;
	while (i < text.length) {
		let node: TrieNode | undefined = trie.root;
		let j = i;
		let bestEnd = -1;
		let best: TrieNode | null = null;
		while (j < text.length) {
			let next = childOf(node, foldedCode(text, j));
			if (next === undefined && j > i && isKanaMark(text, j)) {
				next = childOf(node, foldedCode(text, j + 1));
				if (next !== undefined) j++;
			}
			if (next === undefined) break;
			node = next;
			j++;
			if (node.path !== null) {
				bestEnd = j;
				best = node;
			}
		}
		if (best !== null && best.path !== null) {
			out.push({ from: from + i, to: from + bestEnd, target: best.path, targets: targetsOf(best) });
			i = bestEnd;
		} else i++;
	}
	return out;
}
