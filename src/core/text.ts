/**
 * Unicode keys, filename sanitiser and numbered suffix (SDD System-Wide
 * Patterns: Unicode, Security; ADR-3). Stored names are NFC; matching keys
 * add trim + Latin lowercase, with no NFKC and no kana-script folding.
 */

export const FILE_NAME_MAX_UNITS = 200;

export type SanitizeResult = { ok: true; value: string } | { ok: false; reason: "empty" };

const FORBIDDEN_FILE_CHARS = /[\\/:*?"<>|#^[\]\p{Cc}]/gu;
const LEADING_DOTS_AND_SPACES = /^[.\s]+/u;
const TRAILING_DOTS_AND_SPACES = /[.\s]+$/u;
const HIGH_SURROGATE_AT_END = /[\uD800-\uDBFF]$/;
const LATIN_LETTER = /\p{Script=Latin}/gu;
/** Windows device names, also when followed by an extension. */
const RESERVED_NAME = /^(CON|PRN|AUX|NUL|COM[1-9]|LPT[1-9])(\.|$)/i;

export function nfc(s: string): string {
	return s.normalize("NFC");
}

/** Matching key: NFC + trim + Latin lowercase. ｶﾀｶﾅ and カタカナ stay distinct. */
export function nk(s: string): string {
	return nfc(s)
		.trim()
		.replace(LATIN_LETTER, (letter) => letter.toLowerCase());
}

/** Tag matching key: one leading `#` dropped (frontmatter tags may carry it), then `nk`. */
export function tagKey(tag: string): string {
	return nk(tag.startsWith("#") ? tag.slice(1) : tag);
}

/** Path collision key: NFC + full lowercase, as file systems fold names (SDD Complex Logic step 3). Not trimmed. */
export function pathKey(s: string): string {
	return nfc(s).toLowerCase();
}

/** NFC on both sides (AC-18.5). */
export function nfcEquals(a: string, b: string): boolean {
	return nfc(a) === nfc(b);
}

/** Cuts to at most `max` UTF-16 units and never ends on a high surrogate. */
function truncateUnits(s: string, max: number): string {
	const cut = s.slice(0, max);
	return HIGH_SURROGATE_AT_END.test(cut) ? cut.slice(0, -1) : cut;
}

function trimFileName(s: string): string {
	return s.replace(LEADING_DOTS_AND_SPACES, "").replace(TRAILING_DOTS_AND_SPACES, "");
}

/** The name a note is saved under (AC-2.5), or `empty` when nothing is left. */
export function sanitizeFileName(input: string): SanitizeResult {
	let name = trimFileName(nfc(input).replace(FORBIDDEN_FILE_CHARS, ""));
	name = name.replace(RESERVED_NAME, "$1_$2");
	name = trimFileName(truncateUnits(name, FILE_NAME_MAX_UNITS));
	return name === "" ? { ok: false, reason: "empty" } : { ok: true, value: name };
}

/** `base n` for "Create anyway" (AC-2.6), shortened to stay within the cap. */
export function numberedName(base: string, n: number): string {
	const suffix = ` ${n}`;
	return `${truncateUnits(base, FILE_NAME_MAX_UNITS - suffix.length)}${suffix}`;
}

/** First `base n` (n ≥ 2) for which `isTaken` is false. */
export function firstFreeName(base: string, isTaken: (name: string) => boolean): string {
	let n = 2;
	while (isTaken(numberedName(base, n))) n++;
	return numberedName(base, n);
}

/** Lines trimmed and joined by one space, blank lines dropped; linear time. */
export function oneLine(s: string): string {
	return s
		.split(/\r\n|\r|\n/)
		.map((line) => line.trim())
		.filter((line) => line !== "")
		.join(" ");
}

/** Whole number ≥ 0 written in ASCII digits (form text of number properties). */
export const WHOLE_NUMBER = /^\d+$/;

/** An Error's message, anything else stringified (for `ManabiError.detail`). */
export function errorText(e: unknown): string {
	return e instanceof Error ? e.message : String(e);
}

/** Local calendar date `YYYY-MM-DD`, the form the YAML guard leaves unquoted. */
export function isoDate(d: Date): string {
	const pad = (n: number) => String(n).padStart(2, "0");
	return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}
