/**
 * Body clean-up of the demo-vault build (scripts/README.md, "build-demo-vault"):
 * removes PDFs, attachments and images it cannot copy (an embed of or link to
 * an image of the source vault stays), turns links to notes outside the demo
 * set into text and drops their embeds, removes the inline tags `mapTag` drops
 * and Spaced Repetition review comments (`<!--SR:…-->`), then the callouts
 * these removals emptied. Fenced code is never touched. Dev-only.
 */

import { markdownDestination } from "./images";
import { callouts, fenceMask, type Callout } from "./markdown";
import type { Change, Counter } from "./report";

export interface CleanContext {
	/** Whether a link target (file part, no heading) is a note of the demo vault. */
	resolves: (target: string) => boolean;
	/** What happens to an inline tag (no `#`): `"keep"` leaves it; null drops it (counted `tag-removed`); `{ removed }` drops it counted as that change. */
	mapTag: (tag: string) => "keep" | null | TagRemoval;
	/** Vault path of the image an embed shows or a link opens (it is copied), null when the vault cannot have it. */
	image: (target: string, style: "wiki" | "markdown") => string | null;
	counts: Counter;
}

/** An inline tag the mapper drops, counted as `removed` instead of `tag-removed`. */
export interface TagRemoval {
	removed: Change;
}

const INLINE_CODE = /(`+)[^`]*?\1/g;
const WIKILINK = /(!?)\[\[([^\]\n]+?)\]\]/g;
const MD_LINK = /(!?)\[([^\]\n]*)\]\(([^)\n]+)\)/g;
const INLINE_TAG = /(^|[\s(])#([^\s#,;:)\]`'"]*[A-Za-z][^\s#,;:)\]`'"]*)/g;
/** A Spaced Repetition review comment, one or more cards, with the space before it. */
const SR_COMMENT = /[ \t]*<!--SR:[^>]*?-->/g;
const URL_SCHEME = /^[a-z][a-z0-9+.-]*:/i;
const LABEL_ONLY = /^[^:]{1,80}:$/;
const LEADING_SPACE = /^\s*/;
/** Stands for removed text until the line is tidied. */
const MARK = "\u0000";
/** Stands for a removed line (after its quote marks) until the callouts are checked, so line positions stay put. */
const GONE = "\u0001";
const QUOTE_PREFIX = /^(?:>\s?)*/;
const MARK_BEFORE_STOP = /[ \t]*\u0000+[ \t]*(?=[.,;:!?)\]]|$)/g;
const MARK_AT_START = /^[ \t]*\u0000+[ \t]*/;
const MARK_INSIDE = /[ \t]*\u0000+[ \t]*/g;
const IMAGE_EXT = new Set(["png", "jpg", "jpeg", "gif", "webp", "svg", "bmp", "avif", "heic", "tif", "tiff"]);

export function cleanBody(body: string, ctx: CleanContext): string {
	const original = body.split("\n");
	let lines = mapOutsideFences(original, (line) => rewriteLinks(line, ctx) ?? gone(line));
	lines = mapOutsideFences(lines, (line) => rewriteTags(line, ctx) ?? gone(line));
	lines = mapOutsideFences(lines, (line) => removeReviewComments(line, ctx.counts) ?? gone(line));
	return foldBlankLines(removeEmptiedCallouts(lines, original, ctx.counts)).join("\n");
}

/** Applies `fn` to lines outside fences. */
function mapOutsideFences(lines: readonly string[], fn: (line: string) => string): string[] {
	const mask = fenceMask(lines);
	return lines.map((line, i) => (mask[i] ? line : fn(line)));
}

/** The placeholder of a removed line: its quote marks and GONE. */
function gone(line: string): string {
	return `${QUOTE_PREFIX.exec(line)?.[0] ?? ""}${GONE}`;
}

function isGone(line: string): boolean {
	return line.endsWith(GONE);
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

/** Body lines with text; placeholders and blank lines are not content. */
function contentLines(c: Callout): string[] {
	return c.body.filter((l) => l.trim() !== "" && !isGone(l));
}

/**
 * Removes the callouts the earlier steps emptied (content in `original`, none
 * now); a callout that never had a body stays. The earlier steps keep every
 * line in place (removed ones as placeholders), so a callout starts at the
 * same index in both; the placeholders go here.
 */
function removeEmptiedCallouts(lines: readonly string[], original: readonly string[], counts: Counter): string[] {
	const hadContent = new Set(callouts(original).filter((c) => contentLines(c).length > 0).map((c) => c.start));
	const drop = new Set<number>();
	for (const c of callouts(lines)) {
		if (!hadContent.has(c.start) || contentLines(c).length > 0) continue;
		counts.add("empty-callout");
		for (let i = c.start; i <= c.end; i++) drop.add(i);
	}
	return lines.filter((l, i) => !drop.has(i) && !isGone(l));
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
	const changed = outsideInlineCode(line, (part) =>
		part
			.replace(WIKILINK, (whole, bang: string, inner: string) => wikilink(whole, bang === "!", parseWikilink(inner), ctx, remove))
			.replace(MD_LINK, (whole, bang: string, text: string, url: string) => markdownLink(whole, bang === "!", text, url, ctx, remove)),
	);
	return removed ? afterRemoval(line, changed) : changed;
}

/** Applies `fn` to the parts of `line` outside inline code spans. */
function outsideInlineCode(line: string, fn: (part: string) => string): string {
	let out = "";
	let last = 0;
	for (const m of line.matchAll(INLINE_CODE)) {
		out += fn(line.slice(last, m.index)) + m[0];
		last = m.index + m[0].length;
	}
	return out + fn(line.slice(last));
}

/** `decodeURI`, or the raw text when it holds a malformed escape. */
function decodePath(text: string): string {
	try {
		return decodeURI(text);
	} catch {
		return text;
	}
}

function wikilink(whole: string, embed: boolean, link: Wikilink, ctx: CleanContext, remove: (c: Change) => string): string {
	const type = targetType(link.file);
	if (type === "image" && ctx.image(link.file, "wiki") !== null) return keepImage(whole, ctx);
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
	const file = decodePath(target.split("#")[0] ?? "");
	const type = targetType(file);
	const image = type === "image" ? ctx.image(file, "markdown") : null;
	if (image !== null) return keepImage(`${embed ? "!" : ""}[${text}](${markdownDestination(image)})`, ctx);
	if (type !== "note") return remove(REMOVAL[type]);
	const name = file.replace(/\.md$/i, "").split("/").pop() ?? "";
	if (name === "" || ctx.resolves(name)) return whole;
	if (embed) return remove("embed-removed");
	ctx.counts.add("link-to-text");
	return text;
}

function keepImage(embed: string, ctx: CleanContext): string {
	ctx.counts.add("image-copied");
	return embed;
}

function rewriteTags(line: string, ctx: CleanContext): string | null {
	let removed = false;
	const changed = line.replace(INLINE_TAG, (whole, before: string, tag: string) => {
		const next = ctx.mapTag(tag);
		if (next === "keep") return whole;
		ctx.counts.add(next === null ? "tag-removed" : next.removed, 1, tag);
		removed = true;
		return `${before}${MARK}`;
	});
	return removed ? afterRemoval(line, changed) : changed;
}

/** Removes SR comments; null when only quote marks and space are left. */
function removeReviewComments(line: string, counts: Counter): string | null {
	let hits = 0;
	const changed = line.replace(SR_COMMENT, () => {
		hits++;
		return "";
	});
	if (hits === 0) return line;
	counts.add("review-data-removed", hits);
	return changed.replace(QUOTE_PREFIX, "").trim() === "" ? null : changed.trimEnd();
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
