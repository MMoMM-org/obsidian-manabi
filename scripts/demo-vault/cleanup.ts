/**
 * Body clean-up of the demo-vault build (scripts/README.md, "build-demo-vault"):
 * removes the old vault's Dataview and Meta Bind machinery and its boilerplate
 * callouts, resolves `=this.x`, removes PDFs, images and attachments, turns
 * links to notes outside the demo set into text and converts old inline tags.
 * Fenced code that is not Dataview is never touched. Dev-only.
 */

import { callouts, fenceMask, type Callout } from "./markdown";
import type { Change, Counter } from "./report";

export interface CleanContext {
	/** The old frontmatter, for `=this.<key>`. */
	props: Readonly<Record<string, unknown>>;
	/** Whether a link target (file part, no heading) is a note of the demo vault. */
	resolves: (target: string) => boolean;
	/** New tag (no `#`) for an inline tag; null drops it; unchanged text keeps it. */
	mapTag: (tag: string) => string | null;
	counts: Counter;
}

const DATAVIEW_OPEN = /^((?:>\s?)*)\s*```+\s*dataview(?:js)?\s*$/i;
const FENCE_CLOSE = /^(?:>\s?)*\s*```+\s*$/;
const META_BIND = /`(?:BUTTON|INPUT|VIEW)\[[^\]`]*\]`/g;
const INLINE_DATAVIEW = /`=\s*([^`]*)`/g;
const THIS_KEY = /^this\.([\w-]+)$/;
const WIKILINK = /(!?)\[\[([^\]\n]+?)\]\]/g;
const MD_LINK = /(!?)\[([^\]\n]*)\]\(([^)\n]+)\)/g;
const INLINE_TAG = /(^|[\s(])#([^\s#,;:)\]`'"]*[A-Za-z][^\s#,;:)\]`'"]*)/g;
const URL_SCHEME = /^[a-z][a-z0-9+.-]*:/i;
const LABEL_ONLY = /^[^:]{1,80}:$/;
const LEADING_SPACE = /^\s*/;
/** Stands for removed text until the line is tidied. */
const MARK = "\u0000";
const MARK_BEFORE_STOP = /[ \t]*\u0000+[ \t]*(?=[.,;:!?)\]]|$)/g;
const MARK_AT_START = /^[ \t]*\u0000+[ \t]*/;
const MARK_INSIDE = /[ \t]*\u0000+[ \t]*/g;
const IMAGE_EXT = new Set(["png", "jpg", "jpeg", "gif", "webp", "svg", "bmp", "avif", "heic", "tif", "tiff"]);

/** Callouts the old templates added to every note: type and title (or start of the body). */
const BOILERPLATE: ReadonlyArray<{ type: string; title?: string; body?: string }> = [
	{ type: "flashcard", body: "For more information on how to create a manual" },
	{ type: "bookref", title: "Referencing this Chapter" },
	{ type: "bookref", title: "Referencing this Collection." },
	{ type: "bookref", title: "You might want to add references." },
];

export function cleanBody(body: string, ctx: CleanContext): string {
	let lines = removeDataviewBlocks(body.split("\n"), ctx.counts);
	lines = mapOutsideFences(lines, (line) => removeMetaBind(line, ctx.counts));
	lines = mapOutsideFences(lines, (line) => replaceInlineDataview(line, ctx));
	lines = removeCallouts(lines, ctx.counts);
	lines = mapOutsideFences(lines, (line) => rewriteLinks(line, ctx));
	lines = mapOutsideFences(lines, (line) => rewriteTags(line, ctx));
	return foldBlankLines(lines).join("\n");
}

/** Applies `fn` to lines outside fences; `null` removes the line. */
function mapOutsideFences(lines: readonly string[], fn: (line: string) => string | null): string[] {
	const mask = fenceMask(lines);
	return lines.flatMap((line, i) => {
		if (mask[i]) return [line];
		const out = fn(line);
		return out === null ? [] : [out];
	});
}

function removeDataviewBlocks(lines: readonly string[], counts: Counter): string[] {
	const out: string[] = [];
	for (let i = 0; i < lines.length; i++) {
		if (!DATAVIEW_OPEN.test(lines[i] ?? "")) {
			out.push(lines[i] ?? "");
			continue;
		}
		counts.add("dataview-block");
		while (i + 1 < lines.length && !FENCE_CLOSE.test(lines[i + 1] ?? "")) i++;
		i++;
	}
	return out;
}

/**
 * The line after removals (marked with MARK): no space left before
 * punctuation or at the ends, one space inside; original indentation kept;
 * null when only a blank or a label is left.
 */
function afterRemoval(original: string, changed: string): string | null {
	const indent = LEADING_SPACE.exec(original)?.[0] ?? "";
	const rest = changed.replace(MARK_BEFORE_STOP, "").replace(MARK_AT_START, "").replace(MARK_INSIDE, " ").trim();
	if (rest === "" || LABEL_ONLY.test(rest)) return null;
	return indent + rest;
}

function removeMetaBind(line: string, counts: Counter): string | null {
	let hits = 0;
	const changed = line.replace(META_BIND, () => {
		hits++;
		return "";
	});
	if (hits === 0) return line;
	counts.add("meta-bind", hits);
	return changed.trim() === "" ? null : changed.trimEnd();
}

function propText(v: unknown): string | null {
	if (typeof v === "string" || typeof v === "number" || typeof v === "boolean") return String(v);
	if (Array.isArray(v) && v.every((x) => typeof x === "string")) return v.join(", ");
	return null;
}

function replaceInlineDataview(line: string, ctx: CleanContext): string {
	return line.replace(INLINE_DATAVIEW, (_whole, expr: string) => {
		const key = THIS_KEY.exec(expr.trim())?.[1];
		const value = key === undefined ? null : propText(ctx.props[key]);
		ctx.counts.add(value === null ? "dataview-inline-removed" : "dataview-inline-replaced");
		return value ?? "";
	});
}

function isBoilerplate(c: Callout): boolean {
	const firstBody = c.body.find((l) => l.trim() !== "")?.trim() ?? "";
	return BOILERPLATE.some(
		(b) => b.type === c.type && (b.title === undefined || b.title === c.title) && (b.body === undefined || firstBody.startsWith(b.body)),
	);
}

function removeCallouts(lines: readonly string[], counts: Counter): string[] {
	const drop = new Set<number>();
	for (const c of callouts(lines)) {
		const empty = c.body.every((l) => l.trim() === "");
		if (!empty && !isBoilerplate(c)) continue;
		counts.add(empty ? "empty-callout" : "boilerplate-callout");
		for (let i = c.start; i <= c.end; i++) drop.add(i);
	}
	return lines.filter((_l, i) => !drop.has(i));
}

type TargetType = "note" | "pdf" | "image" | "attachment";

function targetType(file: string): TargetType {
	const ext = /\.([A-Za-z0-9]+)$/.exec(file)?.[1]?.toLowerCase();
	if (ext === undefined || ext === "md") return "note";
	if (ext === "pdf") return "pdf";
	return IMAGE_EXT.has(ext) ? "image" : "attachment";
}

const REMOVAL: Record<Exclude<TargetType, "note">, Change> = { pdf: "pdf-link", image: "image", attachment: "attachment" };

interface Wikilink {
	file: string;
	alias: string | null;
}

/** `X`, `X|alias`, `X#heading`, `X\|alias` (inside tables). */
function parseWikilink(inner: string): Wikilink {
	const pipe = /\\?\|/.exec(inner);
	const target = pipe === null ? inner : inner.slice(0, pipe.index);
	const alias = pipe === null ? null : inner.slice(pipe.index + pipe[0].length);
	return { file: (target.split("#")[0] ?? "").trim(), alias };
}

function rewriteLinks(line: string, ctx: CleanContext): string | null {
	let removed = false;
	const remove = (change: Change): string => {
		ctx.counts.add(change);
		removed = true;
		return MARK;
	};
	const changed = line
		.replace(WIKILINK, (whole, bang: string, inner: string) => wikilink(whole, bang === "!", parseWikilink(inner), ctx, remove))
		.replace(MD_LINK, (whole, bang: string, text: string, url: string) => markdownLink(whole, bang === "!", text, url, ctx, remove));
	return removed ? afterRemoval(line, changed) : changed;
}

function wikilink(whole: string, embed: boolean, link: Wikilink, ctx: CleanContext, remove: (c: Change) => string): string {
	const type = targetType(link.file);
	if (type !== "note") return remove(REMOVAL[type]);
	if (link.file === "" || ctx.resolves(link.file)) return whole;
	if (embed) return remove("embed-removed");
	ctx.counts.add("link-to-text");
	return link.alias ?? link.file;
}

function markdownLink(whole: string, embed: boolean, text: string, url: string, ctx: CleanContext, remove: (c: Change) => string): string {
	const target = url.trim().replace(/^<|>$/g, "");
	if (target.toLowerCase().startsWith("file:")) {
		ctx.counts.add("local-file-link");
		return text;
	}
	if (URL_SCHEME.test(target)) return whole;
	const file = decodeURI(target.split("#")[0] ?? "");
	const type = targetType(file);
	if (type !== "note") return remove(REMOVAL[type]);
	const name = file.replace(/\.md$/i, "").split("/").pop() ?? "";
	if (name === "" || ctx.resolves(name)) return whole;
	if (embed) return remove("embed-removed");
	ctx.counts.add("link-to-text");
	return text;
}

function rewriteTags(line: string, ctx: CleanContext): string | null {
	let removed = false;
	const changed = line.replace(INLINE_TAG, (whole, before: string, tag: string) => {
		const next = ctx.mapTag(tag);
		if (next === tag) return whole;
		ctx.counts.add(next === null ? "tag-removed" : "tag-converted", 1, tag);
		if (next === null) removed = true;
		return next === null ? `${before}${MARK}` : `${before}#${next}`;
	});
	return removed ? afterRemoval(line, changed) : changed;
}

/** Whitespace-only lines become empty; runs of them outside fences become one. */
function foldBlankLines(lines: readonly string[]): string[] {
	const mask = fenceMask(lines);
	const out: string[] = [];
	lines.forEach((line, i) => {
		const blank = !mask[i] && line.trim() === "";
		if (blank && (out.length === 0 || out[out.length - 1] === "")) return;
		out.push(blank ? "" : line);
	});
	return out;
}
