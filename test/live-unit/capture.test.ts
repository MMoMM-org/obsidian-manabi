/**
 * Finding the window to capture (plan T7.3): the CDP page targets that may
 * hold an Obsidian window, the mark tokens they are matched by, growing and
 * resetting the captured window's viewport, and the image theme check.
 */

import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { afterEach, describe, expect, it } from "vitest";
import { CaptureWindow, SHOT_ATTEMPTS, captureCandidates, connectMarkedTarget, markToken, verifiedShot } from "../live/capture";
import { CdpClient } from "../live/cdp";
import type { LiveSession } from "../live/harness";
import { CAPTURE_MARK, runningAnimationsSnippet, scrollOverflowSnippet, twoFramesSnippet, unmarkWindowSnippet, type ScrollOverflow } from "../live/page";
import { CONTENT_MARGIN_PX, viewportCap } from "../live/viewport";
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

describe("CaptureWindow", () => {
	const METRICS = { width: 1280, height: 800, deviceScaleFactor: 1, mobile: false };
	let server: Server | null = null;

	afterEach(() => new Promise<void>((resolve) => (server ? server.close(() => resolve()) : resolve())));

	/** A CDP page that records metric overrides and screenshot requests, answers the mark probe with `mark()`, and fails overrides while `failEmulation` is set. */
	function fakePage(mark: () => string | null = () => null) {
		const heights: number[] = [];
		const shots: Record<string, unknown>[] = [];
		const state = { failEmulation: false, closed: false };
		let onMessage: (text: string) => void = () => undefined;
		const transport: CdpTransport = {
			send(text) {
				const { id, method, params } = JSON.parse(text) as { id: number; method: string; params?: { height?: number } & Record<string, unknown> };
				let body: Record<string, unknown> = { result: {} };
				if (method === "Emulation.setDeviceMetricsOverride") {
					if (state.failEmulation) body = { error: { message: "target closed" } };
					else heights.push(params?.height ?? -1);
				} else if (method === "Page.captureScreenshot") {
					shots.push(params ?? {});
					body = { result: { data: Buffer.from("png").toString("base64") } };
				} else if (method === "Runtime.evaluate") body = { result: { result: { type: "string", value: mark() } } };
				queueMicrotask(() => onMessage(JSON.stringify({ id, ...body })));
			},
			onMessage(cb) {
				onMessage = cb;
			},
			onClose() {},
			close() {
				state.closed = true;
			},
		};
		return { transport, heights, shots, state };
	}

	/**
	 * A Driver stand-in: answers the mark snippet with `where` (keeping the
	 * token), each overflow probe with the next scripted one, frames at once,
	 * and logs unmarks.
	 */
	function stubUi(where: "main" | "other", probes: ScrollOverflow[], port = 0, animations: number[] = []) {
		const page = fakePage();
		const log: string[] = [];
		let token = "";
		let next = 0;
		const ui = {
			cdp: new CdpClient(page.transport),
			session: { port } as LiveSession,
			eval: <T>(expression: string): Promise<T> => {
				const marked = new RegExp(`setAttribute\\(${JSON.stringify(CAPTURE_MARK)}, "([^"]+)"\\)`).exec(expression);
				if (marked !== null) {
					token = marked[1] ?? "";
					return Promise.resolve({ where, title: where === "other" ? "Settings" : "" } as T);
				}
				if (expression === scrollOverflowSnippet()) {
					const probe = probes[Math.min(next++, probes.length - 1)];
					return Promise.resolve(probe as T);
				}
				if (expression === twoFramesSnippet()) return Promise.resolve(true as T);
				if (expression === runningAnimationsSnippet()) {
					log.push("animations");
					return Promise.resolve((animations.shift() ?? 0) as T);
				}
				const scrolled = /el\.scrollTop = (\d+);/.exec(expression);
				if (scrolled !== null) {
					log.push(`scroll ${scrolled[1] ?? ""}`);
					return Promise.resolve((expression.includes('"9"') ? null : Number(scrolled[1])) as T);
				}
				if (expression === unmarkWindowSnippet()) log.push("unmark");
				return Promise.resolve(true as T);
			},
		};
		return { ui, page, log, token: () => token };
	}

	/** A measurement whose scrollers (40 px less than the viewport) overflow by `overflows` px. */
	const probe = (viewport: number, ...overflows: number[]): ScrollOverflow => ({
		viewport,
		scrollers: overflows.map((overflow, index) => ({ el: "div.view-content", index, content: overflow > 0 ? viewport - 40 + overflow - CONTENT_MARGIN_PX : viewport - 40, client: viewport - 40, scrollable: true, clips: true, parent: null })),
	});
	const CAP = viewportCap(METRICS);

	it("grows the main window to fit the scrollers, measures again, and resets to the base on close", async () => {
		const { ui, page, log } = stubUi("main", [probe(800, 540), probe(1340, 60), probe(1400)]);
		const shot = await CaptureWindow.open(ui, METRICS, CAP);
		await expect(shot.fit()).resolves.toEqual({ height: 1400, capped: false });
		expect(page.heights).toEqual([800, 1340, 1400]); // base first: every capture starts at the base size
		await shot.close();
		expect(page.heights).toEqual([800, 1340, 1400, 800]);
		expect(log).toEqual(["animations", "unmark"]);
		expect(page.state.closed).toBe(false); // the driver's own client stays open
	});

	it("measures only after running animations have ended (a settings sub-page slides in)", async () => {
		const { ui, page, log } = stubUi("main", [probe(800, 200), probe(1000)], 0, [2, 1, 0]);
		const shot = await CaptureWindow.open(ui, METRICS, CAP);
		await expect(shot.fit()).resolves.toEqual({ height: 1000, capped: false });
		expect(log.filter((l) => l === "animations")).toHaveLength(3);
		expect(page.heights).toEqual([800, 1000]);
	});

	it("does not resize when nothing overflows", async () => {
		const { ui, page } = stubUi("main", [probe(800)]);
		const shot = await CaptureWindow.open(ui, METRICS, CAP);
		await expect(shot.fit()).resolves.toEqual({ height: 800, capped: false });
		expect(page.heights).toEqual([800]);
	});

	it("stops at the cap and says so", async () => {
		const { ui, page } = stubUi("main", [probe(800, 500_000), probe(CAP, 496_000)]);
		const shot = await CaptureWindow.open(ui, METRICS, CAP);
		await expect(shot.fit()).resolves.toEqual({ height: CAP, capped: true });
		expect(page.heights).toEqual([800, CAP]);
	});

	it("plans no tiles when the content shows after fitting", async () => {
		const { ui } = stubUi("main", [probe(1400, 0)]);
		const shot = await CaptureWindow.open(ui, METRICS, CAP);
		await expect(shot.tilePlan()).resolves.toBeNull();
	});

	it("plans tiles over the scroller the cap cut, and scrolls it for each tile", async () => {
		const { ui, log } = stubUi("main", [probe(CAP, 20_000)]);
		const shot = await CaptureWindow.open(ui, METRICS, CAP);
		const plan = await shot.tilePlan();
		const client = CAP - 40;
		expect(plan).toEqual({ index: 0, el: "div.view-content", offsets: [0, client, 20_000], others: [] });
		await shot.scrollTo(0, client);
		expect(log).toEqual([`scroll ${client}`]);
	});

	it("fails a tile whose scroller is gone", async () => {
		const { ui } = stubUi("main", [probe(800)]);
		const shot = await CaptureWindow.open(ui, METRICS, CAP);
		await expect(shot.scrollTo(9, 100)).rejects.toThrow(/scroller to capture in tiles \(#9\) is gone/);
	});

	it("sizes the settings' own window over its own client, and on close unmarks and closes that client even when the reset fails", async () => {
		server = createServer((_req, res) => {
			res.writeHead(200, { "content-type": "application/json" });
			res.end(JSON.stringify([target({ id: "settings", webSocketDebuggerUrl: "ws://fake/settings" })]));
		});
		const port = await new Promise<number>((resolve) => server?.listen(0, "127.0.0.1", () => resolve((server?.address() as AddressInfo).port)));
		const stub = stubUi("other", [probe(800, 300), probe(1100)], port);
		const settings = fakePage(() => stub.token());
		const shot = await CaptureWindow.open(stub.ui, METRICS, CAP, () => Promise.resolve(settings.transport));
		await shot.fit();
		expect(settings.heights).toEqual([800, 1100]);
		expect(stub.page.heights).toEqual([]);
		settings.state.failEmulation = true;
		await shot.close();
		expect(settings.state.closed).toBe(true);
		expect(stub.log).toEqual(["animations", "unmark"]);
	});

	it("shoot(clip) takes the clipped picture from the main window's client, and the whole window without a clip", async () => {
		const { ui, page } = stubUi("main", [probe(800)]);
		const shot = await CaptureWindow.open(ui, METRICS, CAP);
		const png = await shot.shoot({ x: 4, y: 8, width: 200, height: 100 });
		await shot.shoot();
		expect(png.toString()).toBe("png");
		expect(page.shots).toEqual([{ format: "png", clip: { x: 4, y: 8, width: 200, height: 100, scale: 1 } }, { format: "png" }]);
	});

	it("shoot(clip) takes the picture from the settings' own window over its second client", async () => {
		server = createServer((_req, res) => {
			res.writeHead(200, { "content-type": "application/json" });
			res.end(JSON.stringify([target({ id: "settings", webSocketDebuggerUrl: "ws://fake/settings" })]));
		});
		const port = await new Promise<number>((resolve) => server?.listen(0, "127.0.0.1", () => resolve((server?.address() as AddressInfo).port)));
		const stub = stubUi("other", [probe(800)], port);
		const settings = fakePage(() => stub.token());
		const shot = await CaptureWindow.open(stub.ui, METRICS, CAP, () => Promise.resolve(settings.transport));
		await shot.shoot({ x: 0, y: 0, width: 640, height: 320 });
		expect(settings.shots).toEqual([{ format: "png", clip: { x: 0, y: 0, width: 640, height: 320, scale: 1 } }]);
		expect(stub.page.shots).toEqual([]);
		await shot.close();
	});
});
