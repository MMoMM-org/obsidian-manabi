/**
 * Body clean-up of the demo-vault build (scripts/README.md, "build-demo-vault"):
 * removes the old vault's Dataview and Meta Bind machinery and its boilerplate
 * callouts, resolves `=this.x`, removes PDFs, attachments and images it cannot
 * copy (an embed of or link to an image of the source vault stays), turns links to notes
 * outside the demo set into text, converts old inline tags and removes Spaced
 * Repetition review comments (`<!--SR:…-->`). The migration of
 * the author's vault keeps file links and unresolved links (`keepFileLinks`,
 * `keepUnresolvedLinks`); the demo build leaves both off.
 * Fenced code that is not Dataview is never touched. Dev-only.
 */

import { markdownDestination } from "./images";
import { callouts, fenceEnd, fenceMask, type Callout } from "./markdown";
import type { Change, Counter } from "./report";

export interface CleanContext {
	/** The old frontmatter, for `=this.<key>`. */
	props: Readonly<Record<string, unknown>>;
	/** Whether a link target (file part, no heading) is a note of the demo vault. */
	resolves: (target: string) => boolean;
	/** New tag (no `#`) for an inline tag; null drops it (counted `tag-removed`), `{ removed }` drops it counted as that change; unchanged text keeps it. */
	mapTag: (tag: string) => string | null | TagRemoval;
	/** Vault path of the image an embed shows or a link opens (it is copied), null when the vault cannot have it. */
	image: (target: string, style: "wiki" | "markdown") => string | null;
	counts: Counter;
	/** Links and embeds of PDFs and other non-image attachments stay (demo: removed). */
	keepFileLinks?: boolean;
	/** Links and embeds of notes `resolves` does not know stay (demo: text / removed). */
	keepUnresolvedLinks?: boolean;
}

/** An inline tag the mapper drops, counted as `removed` instead of `tag-removed`. */
export interface TagRemoval {
	removed: Change;
}

const DATAVIEW_OPEN = /^(?:>\s?)*\s*(?:```+|~~~+)\s*dataview(?:js)?\s*$/i;
const INLINE_CODE = /(`+)[^`]*?\1/g;
const META_BIND = /`(?:BUTTON|INPUT|VIEW)\[[^\]`]*\]`/g;
const INLINE_DATAVIEW = /`=\s*([^`]*)`/g;
const THIS_KEY = /^this\.([\w-]+)$/;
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

/** Callouts the old templates added to every note: type and title (or start of the body). */
const BOILERPLATE: ReadonlyArray<{ type: string; title?: string; body?: string }> = [
	{ type: "flashcard", body: "For more information on how to create a manual" },
	{ type: "bookref", title: "Referencing this Chapter" },
	{ type: "bookref", title: "Referencing this Collection." },
	{ type: "bookref", title: "You might want to add references." },
];

export function cleanBody(body: string, ctx: CleanContext): string {
	const original = body.split("\n");
	let lines = removeDataviewBlocks(original, ctx.counts);
	lines = mapOutsideFences(lines, (line) => removeMetaBind(line, ctx.counts) ?? gone(line));
	lines = mapOutsideFences(lines, (line) => replaceInlineDataview(line, ctx));
	lines = removeCallouts(lines, original, ctx.counts);
	lines = mapOutsideFences(lines, (line) => rewriteLinks(line, ctx));
	lines = mapOutsideFences(lines, (line) => rewriteTags(line, ctx));
	lines = mapOutsideFences(lines, (line) => removeReviewComments(line, ctx.counts));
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

/** The placeholder of a removed line: its quote marks and GONE. */
function gone(line: string): string {
	return `${QUOTE_PREFIX.exec(line)?.[0] ?? ""}${GONE}`;
}

function isGone(line: string): boolean {
	return line.endsWith(GONE);
}

/** Replaces each dataview block, fences included, by placeholder lines. */
function removeDataviewBlocks(lines: readonly string[], counts: Counter): string[] {
	const out: string[] = [];
	for (let i = 0; i < lines.length; i++) {
		if (!DATAVIEW_OPEN.test(lines[i] ?? "")) {
			out.push(lines[i] ?? "");
			continue;
		}
		counts.add("dataview-block");
		const end = fenceEnd(lines, i);
		for (; i <= end; i++) out.push(gone(lines[i] ?? ""));
		i = end;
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

/** Body lines with text; placeholders and blank lines are not content. */
function contentLines(c: Callout): string[] {
	return c.body.filter((l) => l.trim() !== "" && !isGone(l));
}

function isBoilerplate(c: Callout): boolean {
	const firstBody = contentLines(c)[0]?.trim() ?? "";
	return BOILERPLATE.some(
		(b) => b.type === c.type && (b.title === undefined || b.title === c.title) && (b.body === undefined || firstBody.startsWith(b.body)),
	);
}

/**
 * Removes boilerplate callouts and those the earlier steps emptied (content in
 * `original`, none now); a callout that never had a body stays. The earlier
 * steps keep every line in place (removed ones as placeholders), so a callout
 * starts at the same index in both; the placeholders go here.
 */
function removeCallouts(lines: readonly string[], original: readonly string[], counts: Counter): string[] {
	const hadContent = new Set(callouts(original).filter((c) => contentLines(c).length > 0).map((c) => c.start));
	const drop = new Set<number>();
	for (const c of callouts(lines)) {
		const empty = hadContent.has(c.start) && contentLines(c).length === 0;
		if (!empty && !isBoilerplate(c)) continue;
		counts.add(empty ? "empty-callout" : "boilerplate-callout");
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
	if (type !== "note") return keepsFile(type, ctx) ? kept("file-link-kept", whole, ctx) : remove(REMOVAL[type]);
	if (link.file === "" || ctx.resolves(link.file)) return whole;
	if (ctx.keepUnresolvedLinks === true) return kept("link-kept", whole, ctx);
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
	if (type !== "note") return keepsFile(type, ctx) ? kept("file-link-kept", whole, ctx) : remove(REMOVAL[type]);
	const name = file.replace(/\.md$/i, "").split("/").pop() ?? "";
	if (name === "" || ctx.resolves(name)) return whole;
	if (ctx.keepUnresolvedLinks === true) return kept("link-kept", whole, ctx);
	if (embed) return remove("embed-removed");
	ctx.counts.add("link-to-text");
	return text;
}

/** PDFs and other attachments stay under `keepFileLinks`; images the vault cannot copy go either way. */
function keepsFile(type: Exclude<TargetType, "note">, ctx: CleanContext): boolean {
	return ctx.keepFileLinks === true && type !== "image";
}

function kept(change: Change, whole: string, ctx: CleanContext): string {
	ctx.counts.add(change);
	return whole;
}

function keepImage(embed: string, ctx: CleanContext): string {
	ctx.counts.add("image-copied");
	return embed;
}

function rewriteTags(line: string, ctx: CleanContext): string | null {
	let removed = false;
	const changed = line.replace(INLINE_TAG, (whole, before: string, tag: string) => {
		const next = ctx.mapTag(tag);
		if (next === tag) return whole;
		if (typeof next === "string") {
			ctx.counts.add("tag-converted", 1, tag);
			return `${before}#${next}`;
		}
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
