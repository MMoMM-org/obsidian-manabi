/**
 * CDP client of the live harness (SDD ADR-14, plan T7.2): request framing,
 * `Runtime.evaluate` results and exceptions, timeouts, a closed socket, and
 * target discovery against a fake `/json/list` server.
 */

import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { afterEach, describe, expect, it } from "vitest";
import { CdpClient, CdpError, listTargets, pickWorkspaceTarget, type CdpTarget, type CdpTransport } from "../live/cdp";

interface Sent {
	id: number;
	method: string;
	params?: Record<string, unknown>;
}

/** An in-memory transport: `reply` maps each request to a response body (or nothing, to stay silent). */
function fakeTransport(reply: (msg: Sent) => Record<string, unknown> | undefined) {
	const sent: Sent[] = [];
	let onMessage: (text: string) => void = () => undefined;
	let onClose: (reason: string) => void = () => undefined;
	let closed = false;
	const transport: CdpTransport = {
		send(text) {
			const msg = JSON.parse(text) as Sent;
			sent.push(msg);
			const body = reply(msg);
			if (body !== undefined) queueMicrotask(() => onMessage(JSON.stringify({ id: msg.id, ...body })));
		},
		onMessage(cb) {
			onMessage = cb;
		},
		onClose(cb) {
			onClose = cb;
		},
		close() {
			closed = true;
		},
	};
	return {
		transport,
		sent,
		isClosed: () => closed,
		emit: (text: string) => onMessage(text),
		drop: (reason: string) => onClose(reason),
	};
}

describe("CdpClient", () => {
	it("sends Runtime.evaluate with awaitPromise and returnByValue and resolves the value", async () => {
		const fake = fakeTransport(() => ({ result: { result: { type: "number", value: 42 } } }));
		const cdp = new CdpClient(fake.transport);

		await expect(cdp.evaluate<number>("6 * 7")).resolves.toBe(42);
		expect(fake.sent).toEqual([
			{ id: 1, method: "Runtime.evaluate", params: { expression: "6 * 7", awaitPromise: true, returnByValue: true } },
		]);
	});

	it("resolves undefined for an expression without a value", async () => {
		const fake = fakeTransport(() => ({ result: { result: { type: "undefined" } } }));
		await expect(new CdpClient(fake.transport).evaluate("void 0")).resolves.toBeUndefined();
	});

	it("rejects with the exception description when the expression throws", async () => {
		const fake = fakeTransport(() => ({
			result: {
				result: { type: "object", subtype: "error" },
				exceptionDetails: { text: "Uncaught", exception: { description: "Error: boom\n    at <anonymous>:1:7" } },
			},
		}));

		const failure = new CdpClient(fake.transport).evaluate("throw new Error('boom')");

		await expect(failure).rejects.toThrow(CdpError);
		await expect(failure).rejects.toThrow(/Error: boom/);
	});

	it("rejects with the exception text when no description is given", async () => {
		const fake = fakeTransport(() => ({ result: { result: { type: "undefined" }, exceptionDetails: { text: "Uncaught (in promise)" } } }));
		await expect(new CdpClient(fake.transport).evaluate("Promise.reject()")).rejects.toThrow(/Uncaught \(in promise\)/);
	});

	it("rejects on a protocol error naming the method", async () => {
		const fake = fakeTransport(() => ({ error: { code: -32601, message: "'Foo.bar' wasn't found" } }));
		await expect(new CdpClient(fake.transport).send("Foo.bar")).rejects.toThrow(/Foo\.bar.*wasn't found/);
	});

	it("matches responses to requests by id when they arrive out of order", async () => {
		const fake = fakeTransport(() => undefined);
		const cdp = new CdpClient(fake.transport);
		const first = cdp.send<{ n: number }>("A.one");
		const second = cdp.send<{ n: number }>("A.two");

		fake.emit(JSON.stringify({ id: 2, result: { n: 2 } }));
		fake.emit(JSON.stringify({ method: "Runtime.consoleAPICalled", params: {} }));
		fake.emit(JSON.stringify({ id: 1, result: { n: 1 } }));

		await expect(first).resolves.toEqual({ n: 1 });
		await expect(second).resolves.toEqual({ n: 2 });
	});

	it("rejects a call that gets no answer within its timeout", async () => {
		const fake = fakeTransport(() => undefined);
		await expect(new CdpClient(fake.transport).evaluate("new Promise(() => {})", { timeoutMs: 20 })).rejects.toThrow(/timed out after 20 ms/);
	});

	it("rejects pending calls when the socket closes and refuses new ones", async () => {
		const fake = fakeTransport(() => undefined);
		const cdp = new CdpClient(fake.transport);
		const pending = cdp.send("A.wait");

		fake.drop("socket closed by peer");

		await expect(pending).rejects.toThrow(/socket closed by peer/);
		await expect(cdp.send("A.after")).rejects.toThrow(/closed/);
	});

	it("rejects at once, without a pending entry or timer, when the transport cannot send", async () => {
		const fake = fakeTransport(() => ({ result: {} }));
		const throwing: CdpTransport = {
			...fake.transport,
			send() {
				throw new Error("InvalidStateError: still CONNECTING");
			},
		};
		const cdp = new CdpClient(throwing, 60_000);

		await expect(cdp.send("A.early")).rejects.toThrow(/A\.early: send failed: InvalidStateError: still CONNECTING/);
		cdp.close();
		expect(fake.isClosed()).toBe(true);
	});

	it("keeps the socket's close reason when close() follows", async () => {
		const fake = fakeTransport(() => undefined);
		const cdp = new CdpClient(fake.transport);
		fake.drop("code 1006");

		cdp.close();

		await expect(cdp.send("A.after")).rejects.toThrow(/CDP socket closed: code 1006/);
	});

	it("close() rejects pending calls and closes the transport", async () => {
		const fake = fakeTransport(() => undefined);
		const cdp = new CdpClient(fake.transport);
		const pending = cdp.send("A.wait");

		cdp.close();

		await expect(pending).rejects.toThrow(/closed/);
		expect(fake.isClosed()).toBe(true);
	});

	it("screenshot() returns the decoded PNG bytes", async () => {
		const png = Buffer.from([0x89, 0x50, 0x4e, 0x47]);
		const fake = fakeTransport(() => ({ result: { data: png.toString("base64") } }));

		const bytes = await new CdpClient(fake.transport).screenshot();

		expect(Buffer.compare(bytes, png)).toBe(0);
		expect(fake.sent[0]).toEqual({ id: 1, method: "Page.captureScreenshot", params: { format: "png" } });
	});

	it("screenshot({ clip }) captures only that rectangle, in CSS pixels at scale 1", async () => {
		const fake = fakeTransport(() => ({ result: { data: "" } }));

		await new CdpClient(fake.transport).screenshot({ clip: { x: 10, y: 20, width: 300, height: 150 } });

		expect(fake.sent[0]).toEqual({ id: 1, method: "Page.captureScreenshot", params: { format: "png", clip: { x: 10, y: 20, width: 300, height: 150, scale: 1 } } });
	});

	it("imeSetComposition() and pressKey() send the Input domain events", async () => {
		const fake = fakeTransport(() => ({ result: {} }));
		const cdp = new CdpClient(fake.transport);

		await cdp.imeSetComposition("にほんご");
		await cdp.pressKey({ key: "Enter", code: "Enter", keyCode: 13, text: "\r" });

		expect(fake.sent.map((m) => [m.method, m.params])).toEqual([
			["Input.imeSetComposition", { text: "にほんご", selectionStart: 4, selectionEnd: 4 }],
			["Input.dispatchKeyEvent", { type: "keyDown", key: "Enter", code: "Enter", windowsVirtualKeyCode: 13, text: "\r", modifiers: 0 }],
			["Input.dispatchKeyEvent", { type: "keyUp", key: "Enter", code: "Enter", windowsVirtualKeyCode: 13, modifiers: 0 }],
		]);
	});

	it("pressKey() sends a shortcut (Ctrl, Meta or Alt held) as rawKeyDown without text, so no character is typed", async () => {
		const fake = fakeTransport(() => ({ result: {} }));
		const cdp = new CdpClient(fake.transport);

		await cdp.pressKey({ key: "Enter", code: "Enter", keyCode: 13, text: "\r", modifiers: 4 });
		await cdp.pressKey({ key: "Enter", code: "Enter", keyCode: 13, text: "\r", modifiers: 8 });

		expect(fake.sent.map((m) => [m.method, m.params])).toEqual([
			["Input.dispatchKeyEvent", { type: "rawKeyDown", key: "Enter", code: "Enter", windowsVirtualKeyCode: 13, modifiers: 4 }],
			["Input.dispatchKeyEvent", { type: "keyUp", key: "Enter", code: "Enter", windowsVirtualKeyCode: 13, modifiers: 4 }],
			["Input.dispatchKeyEvent", { type: "keyDown", key: "Enter", code: "Enter", windowsVirtualKeyCode: 13, text: "\r", modifiers: 8 }],
			["Input.dispatchKeyEvent", { type: "keyUp", key: "Enter", code: "Enter", windowsVirtualKeyCode: 13, modifiers: 8 }],
		]);
	});

	it("pressKey() sends a raw key as rawKeyDown, the type Chromium opens a keyboard context menu on", async () => {
		const fake = fakeTransport(() => ({ result: {} }));
		const cdp = new CdpClient(fake.transport);

		await cdp.pressKey({ key: "ContextMenu", code: "ContextMenu", keyCode: 93, raw: true });

		expect(fake.sent.map((m) => [m.method, m.params])).toEqual([
			["Input.dispatchKeyEvent", { type: "rawKeyDown", key: "ContextMenu", code: "ContextMenu", windowsVirtualKeyCode: 93, modifiers: 0 }],
			["Input.dispatchKeyEvent", { type: "keyUp", key: "ContextMenu", code: "ContextMenu", windowsVirtualKeyCode: 93, modifiers: 0 }],
		]);
	});
});

const target = (over: Partial<CdpTarget>): CdpTarget => ({
	id: "t",
	type: "page",
	title: "Vault - Obsidian",
	url: "app://obsidian.md/index.html",
	webSocketDebuggerUrl: "ws://127.0.0.1:1/devtools/page/t",
	...over,
});

describe("pickWorkspaceTarget", () => {
	it("picks the vault window page, not workers, the vault chooser or devtools", () => {
		const vault = target({ id: "vault" });
		const picked = pickWorkspaceTarget([
			target({ id: "worker", type: "service_worker" }),
			target({ id: "starter", url: "app://obsidian.md/starter.html" }),
			target({ id: "devtools", url: "devtools://devtools/bundled/inspector.html" }),
			vault,
		]);
		expect(picked).toBe(vault);
	});

	it("returns null while no vault window is attachable", () => {
		expect(pickWorkspaceTarget([target({ webSocketDebuggerUrl: undefined }), target({ url: "app://obsidian.md/starter.html" })])).toBeNull();
	});
});

describe("listTargets", () => {
	let server: Server | null = null;
	afterEach(() => new Promise<void>((resolve) => (server ? server.close(() => resolve()) : resolve())));

	function serve(handler: (url: string) => [number, string]): Promise<number> {
		server = createServer((req, res) => {
			const [status, body] = handler(req.url ?? "");
			res.writeHead(status, { "content-type": "application/json" });
			res.end(body);
		});
		return new Promise((resolve) => server?.listen(0, "127.0.0.1", () => resolve((server?.address() as AddressInfo).port)));
	}

	it("reads the targets from /json/list", async () => {
		const targets = [target({ id: "a" })];
		const port = await serve((url) => (url === "/json/list" ? [200, JSON.stringify(targets)] : [404, "{}"]));
		await expect(listTargets(port)).resolves.toEqual(targets);
	});

	it("rejects on a non-200 answer", async () => {
		const port = await serve(() => [500, "{}"]);
		await expect(listTargets(port)).rejects.toThrow(/HTTP 500/);
	});

	it("rejects when nothing listens on the port", async () => {
		const port = await serve(() => [200, "[]"]);
		await new Promise<void>((resolve) => server?.close(() => resolve()));
		server = null;
		await expect(listTargets(port)).rejects.toThrow();
	});
});
