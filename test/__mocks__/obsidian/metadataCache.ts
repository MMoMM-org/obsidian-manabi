/**
 * MetadataCache derived from FakeVault content (research §6.1).
 *
 * - `getFileCache` parses frontmatter (via `yaml`), inline tags (outside
 *   frontmatter and code) and wikilinks from the current text; memoised per
 *   path + mtime.
 * - Events follow Obsidian: `changed` → `resolve` → `resolved` after every
 *   create/modify; `deleted` with the previous cache; nothing on rename (the
 *   cache simply moves — SDD Implementation Gotchas).
 * - `_withhold(path)` / `_release(path)` emulate a file not yet indexed:
 *   `getFileCache` returns null until release, which fires `changed`.
 * - `resolvedLinks` / `unresolvedLinks` are not computed.
 * - Divergence: the fake updates the cache synchronously on create/modify;
 *   real Obsidian indexes asynchronously, so services must not rely on a
 *   fresh `getFileCache()` right after a write.
 */

import { Events } from "./events";
import { TFile, parentPathOf } from "./files";
import { parseYaml, splitFrontmatter } from "./yaml";
import type { FakeVault } from "../../helpers/fakeVault";

export interface Loc {
	line: number;
	col: number;
	offset: number;
}

export interface Pos {
	start: Loc;
	end: Loc;
}

export interface TagCache {
	tag: string;
	position: Pos;
}

export interface LinkCache {
	link: string;
	original: string;
	displayText?: string;
	position: Pos;
}

export interface CachedMetadata {
	frontmatter?: Record<string, unknown>;
	frontmatterPosition?: Pos;
	tags?: TagCache[];
	links?: LinkCache[];
}

const TAG_RE = /(^|\s)(#[\p{L}\p{N}_\-/]+)/gu;
const LINK_RE = /\[\[([^\]|]+?)(?:\|([^\]]+))?\]\]/g;

export class MetadataCache extends Events {
	resolvedLinks: Record<string, Record<string, number>> = {};
	unresolvedLinks: Record<string, Record<string, number>> = {};
	private readonly memo = new Map<string, { mtime: number; cache: CachedMetadata }>();
	private quiet = false;
	private readonly withheld = new Set<string>();

	constructor(private readonly vault: FakeVault) {
		super();
		vault.on("create", (file) => this.onWrite(file));
		vault.on("modify", (file) => this.onWrite(file));
		vault.on("delete", (file) => this.onDelete(file));
		vault.on("rename", (file, oldPath) => this.onRename(file, oldPath as string));
	}

	getFileCache(file: TFile): CachedMetadata | null {
		return this.getCache(file.path);
	}

	getCache(path: string): CachedMetadata | null {
		const file = this.vault.getFileByPath(path);
		const text = this.vault.contentOf(path);
		if (!file || file.extension !== "md" || text === undefined || this.withheld.has(path)) return null;
		const hit = this.memo.get(path);
		if (hit && hit.mtime === file.stat.mtime) return hit.cache;
		const cache = buildCache(text);
		this.memo.set(path, { mtime: file.stat.mtime, cache });
		return cache;
	}

	fileToLinktext(file: TFile, _sourcePath: string, omitMdExtension = true): string {
		const withoutExt = omitMdExtension && file.extension === "md";
		const unique = this.vault.getFiles().filter((f) => f.name === file.name).length === 1;
		const text = unique ? file.name : file.path;
		return withoutExt ? text.replace(/\.md$/, "") : text;
	}

	getFirstLinkpathDest(linkpath: string, sourcePath: string): TFile | null {
		const target = linkpath.split("#")[0] ?? "";
		if (target === "") return this.vault.getFileByPath(sourcePath);
		const wanted = [target, `${target}.md`].map((p) => p.toLowerCase());
		const matches = this.vault.getFiles().filter((f) => {
			const path = f.path.toLowerCase();
			return wanted.some((w) => path === w || path.endsWith(`/${w}`));
		});
		const sourceFolder = parentPathOf(sourcePath);
		matches.sort((a, b) => {
			const local = Number(parentPathOf(b.path) === sourceFolder) - Number(parentPathOf(a.path) === sourceFolder);
			return local !== 0 ? local : a.path.length - b.path.length;
		});
		return matches[0] ?? null;
	}

	/** Test hook: fire `resolved` on demand. */
	_triggerResolved(): void {
		this.trigger("resolved");
	}

	/** Test hook: `getFileCache(path)` returns null until `_release(path)`. */
	_withhold(path: string): void {
		this.withheld.add(path);
	}

	/** Test hook: end `_withhold` and fire `changed`, as when indexing finishes. */
	_release(path: string): void {
		this.withheld.delete(path);
		const file = this.vault.getFileByPath(path);
		const cache = file ? this.getFileCache(file) : null;
		if (file && cache) this.trigger("changed", file, this.vault.contentOf(path) ?? "", cache);
	}

	/** Test hook: run `fn` without reacting to vault events (startup replay). */
	_quietly(fn: () => void): void {
		this.quiet = true;
		try {
			fn();
		} finally {
			this.quiet = false;
		}
	}

	private onWrite(file: unknown): void {
		if (this.quiet || !(file instanceof TFile)) return;
		const cache = this.getFileCache(file);
		if (!cache) return;
		this.trigger("changed", file, this.vault.contentOf(file.path) ?? "", cache);
		this.trigger("resolve", file);
		this.trigger("resolved");
	}

	private onDelete(file: unknown): void {
		if (!(file instanceof TFile) || file.extension !== "md") return;
		const text = this.vault.contentOf(file.path);
		const prev = this.memo.get(file.path)?.cache ?? (text === undefined ? null : buildCache(text));
		this.memo.delete(file.path);
		this.trigger("deleted", file, prev);
	}

	private onRename(file: unknown, oldPath: string): void {
		const hit = this.memo.get(oldPath);
		this.memo.delete(oldPath);
		if (hit && file instanceof TFile) this.memo.set(file.path, hit);
	}
}

function buildCache(text: string): CachedMetadata {
	const cache: CachedMetadata = {};
	const block = splitFrontmatter(text);
	let bodyStartLine = 0;
	if (block) {
		bodyStartLine = block.endLine + 1;
		cache.frontmatterPosition = {
			start: { line: 0, col: 0, offset: 0 },
			end: { line: block.endLine, col: 3, offset: block.endOffset },
		};
		const data = safeParse(block.yaml);
		if (data) cache.frontmatter = data;
	}
	const { tags, links } = scanBody(text, bodyStartLine);
	if (tags.length > 0) cache.tags = tags;
	if (links.length > 0) cache.links = links;
	return cache;
}

function safeParse(yaml: string): Record<string, unknown> | undefined {
	try {
		const data = parseYaml(yaml);
		return data !== null && typeof data === "object" && !Array.isArray(data) ? (data as Record<string, unknown>) : undefined;
	} catch {
		return undefined;
	}
}

function scanBody(text: string, startLine: number): { tags: TagCache[]; links: LinkCache[] } {
	const tags: TagCache[] = [];
	const links: LinkCache[] = [];
	const lines = text.split("\n");
	let offset = 0;
	let inFence = false;
	lines.forEach((rawLine, line) => {
		const lineOffset = offset;
		offset += rawLine.length + 1;
		if (line < startLine) return;
		if (/^\s*(```|~~~)/.test(rawLine)) {
			inFence = !inFence;
			return;
		}
		if (inFence) return;
		const visible = rawLine.replace(/`[^`]*`/g, (code) => " ".repeat(code.length));
		const pos = (col: number, length: number): Pos => ({
			start: { line, col, offset: lineOffset + col },
			end: { line, col: col + length, offset: lineOffset + col + length },
		});
		for (const match of visible.matchAll(TAG_RE)) {
			const tag = match[2] ?? "";
			if (/^#[\p{N}/]+$/u.test(tag)) continue;
			tags.push({ tag, position: pos((match.index ?? 0) + (match[1]?.length ?? 0), tag.length) });
		}
		for (const match of visible.matchAll(LINK_RE)) {
			const link = (match[1] ?? "").trim();
			links.push({ link, original: match[0], displayText: match[2] ?? link, position: pos(match.index ?? 0, match[0].length) });
		}
	});
	return { tags, links };
}

/** Frontmatter `tags`/`tag` (with a leading `#`) followed by inline tags. */
export function getAllTags(cache: CachedMetadata): string[] | null {
	const out: string[] = [];
	const fm = cache.frontmatter ?? {};
	for (const key of ["tags", "tag"]) {
		const value = fm[key];
		const list = Array.isArray(value) ? value : typeof value === "string" ? value.split(/[,\s]+/) : [];
		for (const raw of list) {
			const tag = String(raw).trim();
			if (tag !== "") out.push(tag.startsWith("#") ? tag : `#${tag}`);
		}
	}
	for (const t of cache.tags ?? []) out.push(t.tag);
	return out;
}
