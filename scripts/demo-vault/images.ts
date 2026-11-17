/**
 * Images of the demo-vault build (scripts/README.md, "build-demo-vault"): an
 * image of the source vault is copied only when a demo note embeds or links it, and
 * never from a banner or cover folder. Copied images keep their source path,
 * so they resolve by name and by path; only a Markdown embed with a relative
 * path is rewritten (the note may move). Dev-only.
 */

import path from "node:path";
import { nfc, nk } from "../../src/core/text";

export const IMAGE_EXTENSIONS: readonly string[] = ["jpg", "jpeg", "png", "gif", "webp", "svg"];
/** Folder names that hold book covers and banners; nothing below them is copied. */
const EXCLUDED_FOLDER = /banner|cover|バナー|カバー|表紙/i;

/** The lowercase extension of a file name, "" without one. */
export function extensionOf(file: string): string {
	return /\.([A-Za-z0-9]+)$/.exec(file)?.[1]?.toLowerCase() ?? "";
}

export function isImageFile(file: string): boolean {
	return IMAGE_EXTENSIONS.includes(extensionOf(file));
}

/** True for a path below a banner or cover folder, by folder name (NFC, so a decomposed バナー counts too). */
export function inExcludedFolder(rel: string): boolean {
	return nfc(rel)
		.split("/")
		.slice(0, -1)
		.some((segment) => EXCLUDED_FOLDER.test(segment));
}

/** Files the demo vault must never hold, by file name (any folder, case and Unicode form), with the reason. */
const DENIED_FILES: ReadonlyMap<string, string> = new Map([
	[
		"romajiequivalents.jpg",
		"a screenshot of Apple's Japanese Input Method guide (copyrighted); the generated note “Romaji input table” replaces it",
	],
]);

/** Why `rel` must never ship, or null. */
export function deniedReason(rel: string): string | null {
	return DENIED_FILES.get(nk(path.posix.basename(rel)).toLowerCase()) ?? null;
}

/** An image the demo vault may hold: an image extension, outside banner and cover folders, not denied. */
export function isShippableImage(rel: string): boolean {
	return isImageFile(rel) && !inExcludedFolder(rel) && deniedReason(rel) === null;
}

function byPath(a: string, b: string): number {
	return a < b ? -1 : a > b ? 1 : 0;
}

/** The shippable images of the source vault, found by name or path; records the ones embedded. */
export class ImageIndex {
	private readonly paths: string[];
	private readonly embedded = new Set<string>();

	constructor(paths: Iterable<string>) {
		this.paths = [...paths].filter(isShippableImage).sort(byPath);
	}

	/**
	 * The vault path of the image a note at `from` embeds as `target`: a
	 * Markdown path relative to the note, else a vault path, else (wiki embeds
	 * of a bare name) the image of that name, the one in the note's folder
	 * first. Null when there is none. Records the image as embedded.
	 */
	resolve(target: string, from: string, style: "wiki" | "markdown"): string | null {
		const found = this.find(target.trim(), from, style);
		if (found !== null) this.embedded.add(found);
		return found;
	}

	/** Every embedded image, sorted. */
	used(): string[] {
		return [...this.embedded].sort(byPath);
	}

	private find(target: string, from: string, style: "wiki" | "markdown"): string | null {
		const has = (p: string | null): string | null => (p === null ? null : (this.paths.find((x) => nk(x) === nk(p)) ?? null));
		const rooted = target.startsWith("/");
		const vaultPath = insideVault(target.replace(/^\/+/, ""));
		if (style === "markdown") return (rooted ? null : has(insideVault(path.posix.join(path.posix.dirname(from), target)))) ?? has(vaultPath);
		if (target.includes("/")) return has(vaultPath);
		const named = this.paths.filter((p) => nk(path.posix.basename(p)) === nk(target));
		const dir = path.posix.dirname(from);
		return named.find((p) => path.posix.dirname(p) === dir) ?? named[0] ?? null;
	}
}

/** The normalized vault path, null when it leaves the vault. */
function insideVault(p: string): string | null {
	const n = path.posix.normalize(p);
	return n === ".." || n.startsWith("../") || n.startsWith("/") || n === "." ? null : n;
}

/** A Markdown link destination for a vault path; angle brackets keep spaces and parentheses intact. */
export function markdownDestination(vaultPath: string): string {
	return `<${vaultPath}>`;
}
