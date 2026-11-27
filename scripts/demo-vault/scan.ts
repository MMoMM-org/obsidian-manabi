/**
 * String rules shared by the settings-file scan (`settingsFindings`, config.ts)
 * and the note scan (guards.ts): absolute and `file://` paths, e-mail
 * addresses, token shapes and long encoded runs. One set of rules for JSON
 * values and note text (SDD ADR-5). Dev-only.
 */

/** A `file://` link, or an absolute local path that does not continue a word, URL or relative path. */
const ABSOLUTE_PATH =
	/file:\/\/[^\s"'<>()[\]]*|(?<![\w:/.~-])(?:\/(?:Users|Volumes|home|private|var|tmp|mnt|opt)\/|[A-Za-z]:[\\/]|\\\\\w|~\/)[^\s"'<>()[\]]*/;
const EMAIL = /[\w.+-]+@[\w-]+\.[\w.-]+/;
/** Token shapes; the first that matches names the finding. */
const TOKEN_SHAPES: ReadonlyArray<[string, RegExp]> = [
	["an sk- API key", /(?:^|[^A-Za-z0-9])sk-[A-Za-z0-9_-]{16,}/],
	["a GitHub token", /(?:ghp|gho|ghu|ghs|ghr)_[A-Za-z0-9]{20,}|github_pat_[A-Za-z0-9_]{20,}/],
	["a Slack token", /xox[bp]-[A-Za-z0-9-]{10,}/],
	["a JWT", /eyJ[A-Za-z0-9_-]{5,}\.[A-Za-z0-9_-]{5,}\.[A-Za-z0-9_-]{5,}/],
	["a long hex string", /[0-9a-fA-F]{32,}/],
];
/** Base64-like run; flagged only with a digit and a letter in it, so plain words pass. */
const LONG_RUN = /[A-Za-z0-9+/=_-]{32,}/g;
/** Web links; their paths are left out of the long-run check (token shapes still apply to them). */
const WEB_URL = /https?:\/\/[^\s"'<>()[\]]*/g;

function pathFinding(text: string): string[] {
	const match = ABSOLUTE_PATH.exec(text);
	return match === null ? [] : [`absolute path ${JSON.stringify(match[0])}`];
}

function tokenFinding(text: string): string[] {
	const shape = TOKEN_SHAPES.find(([, re]) => re.test(text));
	if (shape !== undefined) return [`looks like ${shape[0]}`];
	const run = [...text.replace(WEB_URL, " ").matchAll(LONG_RUN)].some((m) => /[0-9]/.test(m[0]) && /[A-Za-z]/.test(m[0]));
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
