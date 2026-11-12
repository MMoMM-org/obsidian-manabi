/**
 * Finding the window to capture (plan T7.3): the CDP page targets that may
 * hold an Obsidian window, and the mark tokens they are matched by.
 */

import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { afterEach, describe, expect, it } from "vitest";
import { captureCandidates, connectMarkedTarget, markToken } from "../live/capture";
import type { CdpTarget } from "../live/cdp";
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
