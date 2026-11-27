/**
 * String rules shared by the settings-file scan (`settingsFindings`, config.ts)
 * and the note scan (guards.ts): absolute and `file://` paths, e-mail
 * addresses, token shapes and long encoded runs. One set of rules for JSON
 * values and note text (SDD ADR-5). Dev-only.
 */

/**
 * A `file://` link (any case), or an absolute local path that does not continue
 * a word, URL or relative path.
 *
 * Linear time: note bodies can hold long unbroken runs, so every pattern that
 * repeats a character class either starts behind a lookbehind on that class (a
 * match can only begin at a run boundary) or starts with a literal prefix and
 * stops at its first match. An unanchored run makes the scan quadratic.
 */
const ABSOLUTE_PATH =
	/[Ff][Ii][Ll][Ee]:\/\/[^\s"'`<>()[\]]*|(?<![\w:/.~-])(?:\/(?:Users|Volumes|home|private|var|tmp|mnt|opt)\/|[A-Za-z]:[\\/]|\\\\\w|~\/)[^\s"'`<>()[\]]*/;
const EMAIL = /(?<![\w.+-])[\w.+-]+@[\w-]+\.[\w.-]+/;
/** Token shapes; the first that matches names the finding. */
const TOKEN_SHAPES: ReadonlyArray<[string, RegExp]> = [
	["an sk- API key", /(?:^|[^A-Za-z0-9])sk-[A-Za-z0-9_-]{16,}/],
	["a GitHub token", /(?:ghp|gho|ghu|ghs|ghr)_[A-Za-z0-9]{20,}|github_pat_[A-Za-z0-9_]{20,}/],
	["a Slack token", /xox[bp]-[A-Za-z0-9-]{10,}/],
	["a JWT", /(?<![A-Za-z0-9_-])eyJ[A-Za-z0-9_-]{5,}\.[A-Za-z0-9_-]{5,}\.[A-Za-z0-9_-]{5,}/],
	["a long hex string", /(?<![0-9a-fA-F])[0-9a-fA-F]{32,}/],
];
/** Base64-like run; flagged only with a digit and a letter in it, so plain words pass. */
const LONG_RUN = /(?<![A-Za-z0-9+/=_-])[A-Za-z0-9+/=_-]{32,}/g;
/** Web links; their paths are left out of the long-run and the long-hex check (the other token shapes, and the query and fragment, still apply). */
const WEB_URL = /https?:\/\/[^\s"'<>()[\]]*/g;
const LONG_HEX = "a long hex string";

/** `text` with each web link reduced to its query and fragment: page addresses carry hex ids (e.g. a dictionary entry's hash). */
function withoutUrlPaths(text: string): string {
	return text.replace(WEB_URL, (url) => {
		const rest = url.search(/[?#]/);
		return rest < 0 ? " " : ` ${url.slice(rest)}`;
	});
}

function pathFinding(text: string): string[] {
	const match = ABSOLUTE_PATH.exec(text);
	return match === null ? [] : [`absolute path ${JSON.stringify(match[0])}`];
}

/**
 * Every pair of adjacent path segments (`owner/repo`) of the web links in
 * `text`. A link text that repeats such a pair (`[owner/repo](https://host/owner/repo/…)`)
 * is part of its link, whose path the long-run rule already leaves out.
 */
function linkedPairs(text: string): Set<string> {
	const pairs = new Set<string>();
	for (const [url] of text.matchAll(WEB_URL)) {
		const segments = url.replace(/^https?:\/\/[^/]*\/?/, "").split(/[?#]/, 1)[0]?.split("/") ?? [];
		for (let i = 1; i < segments.length; i++) pairs.add(`${segments[i - 1]}/${segments[i]}`);
	}
	return pairs;
}

function tokenFinding(text: string): string[] {
	const shape = TOKEN_SHAPES.find(([name, re]) => re.test(name === LONG_HEX ? withoutUrlPaths(text) : text));
	if (shape !== undefined) return [`looks like ${shape[0]}`];
	const linked = linkedPairs(text);
	const run = [...text.replace(WEB_URL, " ").matchAll(LONG_RUN)].some((m) => /[0-9]/.test(m[0]) && /[A-Za-z]/.test(m[0]) && !linked.has(m[0]));
	return run ? ["looks like an encoded secret (32+ characters without spaces)"] : [];
}

/**
 * What a shipped text must not hold: an absolute or `file://` path (the first
 * one is quoted), an e-mail address, or a string shaped like a token. Each kind
 * is reported once, in that order; the caller adds where it was found.
 */
export function textFindings(text: string): string[] {
	return [...pathFinding(text), ...(EMAIL.test(text) ? ["email address"] : []), ...tokenFinding(text)];
}
