/**
 * Finding the window to capture (plan T7.3): the CDP page targets that may
 * hold an Obsidian window, and the mark tokens they are matched by.
 */

import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { afterEach, describe, expect, it } from "vitest";
import { SHOT_ATTEMPTS, captureCandidates, connectMarkedTarget, markToken, verifiedShot } from "../live/capture";
import { encodePng, solid } from "./pngFixture";
import type { CdpTarget, CdpTransport } from "../live/cdp";
import { takeGuardViolations } from "../helpers/guards";

const target = (over: Partial<CdpTarget>): CdpTarget => ({ id: "x", type: "page", title: "Obsidian", url: "app://obsidian.md/index.html", webSocketDebuggerUrl: "ws://127.0.0.1:1/devtools/page/x", ...over });

describe("captureCandidates", () => {
	it("keeps debuggable pages, the main window and the settings window alike", () => {
		const main = target({ id: "main" });
		const settings = target({ id: "settings", title: "Settings", url: "about:blank" });
		expect(captureCandidates([main, settings])).toEqual([main, settings]);
	});

	it("drops DevTools, workers and pages without a debugger URL", () => {
		const { webSocketDebuggerUrl: _, ...undebuggable } = target({ id: "busy" });
		expect(captureCandidates([target({ id: "dt", url: "devtools://devtools/bundled/inspector.html" }), target({ id: "w", type: "service_worker" }), undebuggable])).toEqual([]);
	});
});

describe("markToken", () => {
	it("gives a fresh token each time", () => {
		const tokens = new Set(Array.from({ length: 50 }, markToken));
		expect(tokens.size).toBe(50);
		for (const t of tokens) expect(t).toMatch(/^mnb-[a-z0-9]+-[a-z0-9]+$/);
	});
});

describe("connectMarkedTarget", () => {
	let server: Server | null = null;

	afterEach(() => new Promise<void>((resolve) => (server ? server.close(() => resolve()) : resolve())));

	/** One fake page per URL: its mark, or "throw" for an evaluate that fails; records which sockets were closed. */
	function fakePages(marks: Record<string, string | null | "throw">) {
		const closed: string[] = [];
		const connect = (url: string): Promise<CdpTransport> => {
			let onMessage: (text: string) => void = () => undefined;
			return Promise.resolve({
				send(text: string) {
					const { id } = JSON.parse(text) as { id: number };
					const mark = marks[url];
					const body = mark === "throw" ? { error: { message: "target crashed" } } : { result: { result: { type: "string", value: mark } } };
					queueMicrotask(() => onMessage(JSON.stringify({ id, ...body })));
				},
				onMessage(cb: (text: string) => void) {
					onMessage = cb;
				},
				onClose() {},
				close() {
					closed.push(url);
				},
			});
		};
		return { connect, closed };
	}

	async function serveTargets(targets: CdpTarget[]): Promise<number> {
		server = createServer((_req, res) => {
			res.writeHead(200, { "content-type": "application/json" });
			res.end(JSON.stringify(targets));
		});
		return new Promise<number>((resolve) => server?.listen(0, "127.0.0.1", () => resolve((server?.address() as AddressInfo).port)));
	}

	it("keeps the page carrying the mark, closes the others and gets past one whose evaluate fails", async () => {
		const [main, broken, settings, later] = ["main", "broken", "settings", "later"].map((id) => target({ id, webSocketDebuggerUrl: `ws://fake/${id}` }));
		const pages = fakePages({ "ws://fake/main": null, "ws://fake/broken": "throw", "ws://fake/settings": "mnb-t", "ws://fake/later": "mnb-t" });
		const port = await serveTargets([main, broken, settings, later].filter((t) => t !== undefined));
		const found = await connectMarkedTarget(port, "mnb-t", pages.connect);
		expect(found.client).not.toBeNull();
		expect(pages.closed).toEqual(["ws://fake/main", "ws://fake/broken"]);
		found.client?.close();
		expect(pages.closed).toEqual(["ws://fake/main", "ws://fake/broken", "ws://fake/settings"]);
	});

	it("closes every page and finds nothing when no mark matches", async () => {
		const pages = fakePages({ "ws://fake/a": "mnb-other", "ws://fake/b": null });
		const port = await serveTargets([target({ id: "a", webSocketDebuggerUrl: "ws://fake/a" }), target({ id: "b", webSocketDebuggerUrl: "ws://fake/b" })]);
		const found = await connectMarkedTarget(port, "mnb-t", pages.connect);
		expect(found.client).toBeNull();
		expect(pages.closed).toEqual(["ws://fake/a", "ws://fake/b"]);
	});

	it("finds no window when no target can be reached, and returns the target list for the error message", async () => {
		const targets = [target({ id: "gone", webSocketDebuggerUrl: "ws://127.0.0.1:9/devtools/page/gone" }), target({ id: "dt", url: "devtools://x" })];
		server = createServer((_req, res) => {
			res.writeHead(200, { "content-type": "application/json" });
			res.end(JSON.stringify(targets));
		});
		const port = await new Promise<number>((resolve) => server?.listen(0, "127.0.0.1", () => resolve((server?.address() as AddressInfo).port)));
		await expect(connectMarkedTarget(port, "mnb-t")).resolves.toEqual({ client: null, targets });
		// The one socket it tried, to the unreachable page (DevTools is not tried).
		expect(takeGuardViolations().map((v) => v.detail)).toEqual(["WebSocket(ws://127.0.0.1:9/devtools/page/gone)"]);
	});
});

describe("verifiedShot", () => {
	const DARK_PNG = encodePng(solid(20, 10, 30));
	const LIGHT_PNG = encodePng(solid(20, 10, 250));

	/** Steps that hand out the given images in turn and log what ran. */
	function steps(images: Buffer[]) {
		const log: string[] = [];
		let next = 0;
		return {
			log,
			prepare: () => Promise.resolve(void log.push("prepare")),
			retry: () => Promise.resolve(void log.push("retry")),
			take: () => {
				log.push("take");
				const image = images[Math.min(next++, images.length - 1)];
				if (image === undefined) throw new Error("no image");
				return Promise.resolve(image);
			},
		};
	}

	it("returns the first image that shows the theme, with its brightness", async () => {
		const s = steps([DARK_PNG]);
		const shot = await verifiedShot("dark", s);
		expect(shot).toMatchObject({ png: DARK_PNG, attempt: 1 });
		expect(shot.brightness).toBeCloseTo(30);
		expect(s.log).toEqual(["prepare", "take"]);
	});

	it("retakes a light frame under the dark name after waiting and preparing again", async () => {
		const s = steps([LIGHT_PNG, DARK_PNG]);
		const shot = await verifiedShot("dark", s);
		expect(shot.attempt).toBe(2);
		expect(s.log).toEqual(["prepare", "take", "retry", "prepare", "take"]);
	});

	it("fails with the measured brightness after the last attempt, so no wrong image is written", async () => {
		const s = steps([LIGHT_PNG]);
		await expect(verifiedShot("dark", s)).rejects.toThrow(new RegExp(`dark capture stayed wrong after ${SHOT_ATTEMPTS} attempts: mean brightness 250`));
		expect(s.log.filter((l) => l === "take")).toHaveLength(SHOT_ATTEMPTS);
	});

	it("checks light captures too", async () => {
		await expect(verifiedShot("light", steps([DARK_PNG]))).rejects.toThrow(/too dark for light/);
		await expect(verifiedShot("light", steps([LIGHT_PNG]))).resolves.toMatchObject({ attempt: 1 });
	});
});
