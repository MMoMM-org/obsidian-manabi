/**
 * External link check of the demo vault (`npm run demo:check-links`,
 * scripts/README.md): every http(s) link in the notes, checked with HEAD,
 * falling back to GET, with a timeout and a few requests in parallel. It only
 * reports; it is not part of the build, which stays offline. Dev-only.
 */

import { fenceMask } from "./markdown";

const URL = /https?:\/\/[^\s<>"'`\]()]+(?:\([^\s<>"'`()]*\)[^\s<>"'`\]()]*)*/g;
const INLINE_CODE = /(`+)[^`]*?\1/g;
const TRAILING = /[.,;:!?*_~]+$/;

/** The http(s) links of a note outside code, in order, each once. */
export function externalLinks(text: string): string[] {
	const lines = text.split("\n");
	const mask = fenceMask(lines);
	const found = lines.flatMap((line, i) => (mask[i] ? [] : [...line.replace(INLINE_CODE, "").matchAll(URL)].map((m) => m[0].replace(TRAILING, ""))));
	return [...new Set(found)];
}

export type LinkStatus = "ok" | "redirect" | "dead";

export interface LinkResult {
	url: string;
	status: LinkStatus;
	/** HTTP status of the last request; absent after a network error or timeout. */
	code?: number;
	/** Target of a redirect, absolute. */
	location?: string;
	/** Network error or timeout. */
	error?: string;
}

/** The subset of `fetch` the check uses. */
export type Fetch = (
	url: string,
	init: { method: "HEAD" | "GET"; redirect: "manual"; signal: AbortSignal; headers: Record<string, string> },
) => Promise<{
	status: number;
	headers: { get(name: string): string | null };
	body?: { cancel(): Promise<void> } | null;
}>;

/** Sent with every request; no contact address. */
export const USER_AGENT = "manabi-demo-link-check/1.0";

export interface CheckOptions {
	timeoutMs: number;
	concurrency: number;
}

export const DEFAULT_OPTIONS: CheckOptions = { timeoutMs: 10000, concurrency: 4 };

async function request(url: string, method: "HEAD" | "GET", fetchFn: Fetch, timeoutMs: number): Promise<LinkResult> {
	const controller = new AbortController();
	const timer = setTimeout(() => controller.abort(), timeoutMs);
	try {
		const res = await fetchFn(url, { method, redirect: "manual", signal: controller.signal, headers: { "User-Agent": USER_AGENT } });
		// Only the status matters; release the connection instead of downloading the body.
		await res.body?.cancel().catch(() => undefined);
		if (res.status >= 300 && res.status < 400) {
			const to = res.headers.get("location");
			return { url, status: "redirect", code: res.status, ...(to === null ? {} : { location: new globalThis.URL(to, url).href }) };
		}
		return { url, status: res.status < 300 ? "ok" : "dead", code: res.status };
	} catch (e) {
		const error = controller.signal.aborted ? `timeout after ${timeoutMs} ms` : e instanceof Error ? e.message : String(e);
		return { url, status: "dead", error };
	} finally {
		clearTimeout(timer);
	}
}

/** HEAD first; GET when HEAD fails or is refused (many servers reject HEAD). */
export async function checkUrl(url: string, fetchFn: Fetch, timeoutMs = DEFAULT_OPTIONS.timeoutMs): Promise<LinkResult> {
	const head = await request(url, "HEAD", fetchFn, timeoutMs);
	return head.status === "dead" ? request(url, "GET", fetchFn, timeoutMs) : head;
}

/** Checks each URL once, `concurrency` at a time; results by URL. */
export async function checkAll(urls: readonly string[], fetchFn: Fetch, options: CheckOptions = DEFAULT_OPTIONS): Promise<Map<string, LinkResult>> {
	const queue = [...new Set(urls)];
	const results = new Map<string, LinkResult>();
	const worker = async (): Promise<void> => {
		for (let url = queue.shift(); url !== undefined; url = queue.shift()) results.set(url, await checkUrl(url, fetchFn, options.timeoutMs));
	};
	await Promise.all(Array.from({ length: Math.max(1, options.concurrency) }, worker));
	return results;
}

function describe(r: LinkResult): string {
	if (r.status === "redirect") return `redirect ${r.code ?? ""} → ${r.location ?? "(no location)"}`;
	return r.error !== undefined ? `dead (${r.error})` : `dead (${r.code ?? "?"})`;
}

/** Report lines: dead and redirected links per note (notes sorted), then a summary. */
export function reportLines(links: ReadonlyMap<string, readonly string[]>, results: ReadonlyMap<string, LinkResult>): string[] {
	const lines: string[] = [];
	const notes = [...links.keys()].sort();
	for (const note of notes) {
		const bad = (links.get(note) ?? []).map((u) => results.get(u)).filter((r): r is LinkResult => r !== undefined && r.status !== "ok");
		if (bad.length === 0) continue;
		lines.push(note);
		for (const r of bad) lines.push(`  ${describe(r)}: ${r.url}`);
	}
	const all = [...results.values()];
	const count = (s: LinkStatus): number => all.filter((r) => r.status === s).length;
	lines.push(`${all.length} links in ${notes.filter((n) => (links.get(n) ?? []).length > 0).length} notes: ${count("ok")} ok, ${count("redirect")} redirected, ${count("dead")} dead`);
	return lines;
}
