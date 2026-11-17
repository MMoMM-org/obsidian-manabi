/** External link check of the demo vault (scripts/demo-vault/links.ts), with a fake fetch. */

import { describe, expect, it } from "vitest";
import { USER_AGENT, checkAll, checkUrl, externalLinks, reportLines, type Fetch } from "../../../scripts/demo-vault/links";

type Reply = number | [number, string] | Error | "hang";

/** A fetch answering per method and URL; records the calls. */
function fakeFetch(replies: Record<string, Reply>): { fetch: Fetch; calls: string[] } {
	const calls: string[] = [];
	const fetch: Fetch = (url, init) => {
		calls.push(`${init.method} ${url}`);
		const reply = replies[`${init.method} ${url}`] ?? replies[url] ?? 200;
		if (reply === "hang") return new Promise((_ok, fail) => init.signal.addEventListener("abort", () => fail(new Error("aborted"))));
		if (reply instanceof Error) return Promise.reject(reply);
		const [status, location] = Array.isArray(reply) ? reply : [reply, null];
		return Promise.resolve({ status, headers: { get: (name: string) => (name.toLowerCase() === "location" ? location : null) } });
	};
	return { fetch, calls };
}

describe("externalLinks", () => {
	it("finds Markdown, angle-bracket and bare links outside code, once each, without trailing punctuation", () => {
		const text = [
			"See [Site](https://example.org/a_(b)) and <https://example.org/x>.",
			"Bare https://example.org/y, again https://example.org/y.",
			"`https://example.org/code` and [[Note]]",
			"```",
			"https://example.org/fenced",
			"```",
			"file:///Users/x and http://plain.example.org/p?q=1",
		].join("\n");
		expect(externalLinks(text)).toEqual(["https://example.org/a_(b)", "https://example.org/x", "https://example.org/y", "http://plain.example.org/p?q=1"]);
	});
});

describe("checkUrl", () => {
	it("reports ok, a redirect with its absolute target, and a dead link", async () => {
		const { fetch } = fakeFetch({ "https://a.org/": 200, "https://b.org/": [301, "/new"], "https://c.org/": 404 });
		expect(await checkUrl("https://a.org/", fetch)).toEqual({ url: "https://a.org/", status: "ok", code: 200 });
		expect(await checkUrl("https://b.org/", fetch)).toEqual({ url: "https://b.org/", status: "redirect", code: 301, location: "https://b.org/new" });
		expect(await checkUrl("https://c.org/", fetch)).toEqual({ url: "https://c.org/", status: "dead", code: 404 });
	});

	it("falls back to GET when HEAD is refused or fails", async () => {
		const { fetch, calls } = fakeFetch({ "HEAD https://a.org/": 405, "GET https://a.org/": 200, "HEAD https://b.org/": new Error("reset"), "GET https://b.org/": 200 });
		expect((await checkUrl("https://a.org/", fetch)).status).toBe("ok");
		expect((await checkUrl("https://b.org/", fetch)).status).toBe("ok");
		expect(calls).toEqual(["HEAD https://a.org/", "GET https://a.org/", "HEAD https://b.org/", "GET https://b.org/"]);
	});

	it("sends a descriptive User-Agent without an address and cancels each response body", async () => {
		const agents: string[] = [];
		let cancelled = 0;
		const fetch: Fetch = (_url, init) => {
			agents.push(init.headers["User-Agent"] ?? "");
			return Promise.resolve({ status: init.method === "HEAD" ? 405 : 200, headers: { get: () => null }, body: { cancel: () => Promise.resolve(void cancelled++) } });
		};
		expect((await checkUrl("https://a.org/", fetch)).status).toBe("ok");
		expect(agents).toEqual([USER_AGENT, USER_AGENT]);
		expect(USER_AGENT).toBe("manabi-demo-link-check/1.0");
		expect(cancelled).toBe(2);
	});

	it("gives up after the timeout", async () => {
		const { fetch } = fakeFetch({ "https://slow.org/": "hang" });
		expect(await checkUrl("https://slow.org/", fetch, 20)).toEqual({ url: "https://slow.org/", status: "dead", error: "timeout after 20 ms" });
	});
});

describe("checkAll", () => {
	it("checks each URL once with at most `concurrency` requests at a time", async () => {
		let open = 0;
		let peak = 0;
		const fetch: Fetch = async () => {
			open++;
			peak = Math.max(peak, open);
			await new Promise((r) => setTimeout(r, 5));
			open--;
			return { status: 200, headers: { get: () => null } };
		};
		const urls = ["https://a.org/1", "https://a.org/2", "https://a.org/3", "https://a.org/1", "https://a.org/4", "https://a.org/5"];
		const results = await checkAll(urls, fetch, { timeoutMs: 1000, concurrency: 2 });
		expect([...results.keys()].sort()).toEqual(["https://a.org/1", "https://a.org/2", "https://a.org/3", "https://a.org/4", "https://a.org/5"]);
		expect(peak).toBe(2);
	});
});

describe("reportLines", () => {
	it("lists dead and redirected links per note, sorted by note, then a summary", () => {
		const links = new Map([
			["B.md", ["https://ok.org/", "https://gone.org/"]],
			["A.md", ["https://moved.org/"]],
			["C.md", []],
		]);
		const results = new Map([
			["https://ok.org/", { url: "https://ok.org/", status: "ok" as const, code: 200 }],
			["https://gone.org/", { url: "https://gone.org/", status: "dead" as const, error: "timeout after 10 ms" }],
			["https://moved.org/", { url: "https://moved.org/", status: "redirect" as const, code: 301, location: "https://new.org/" }],
		]);
		expect(reportLines(links, results)).toEqual([
			"A.md",
			"  redirect 301 → https://new.org/: https://moved.org/",
			"B.md",
			"  dead (timeout after 10 ms): https://gone.org/",
			"3 links in 2 notes: 1 ok, 1 redirected, 1 dead",
		]);
	});
});
