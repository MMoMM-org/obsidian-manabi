/**
 * Minimal Chrome DevTools Protocol client for the live harness (SDD ADR-14,
 * plan T7.2): target discovery over `/json/list`, request/response matching
 * over a WebSocket, `Runtime.evaluate` and the few Page/Input calls the live
 * tests need. No dependency: Node's `http` and global `WebSocket` (Node 22+).
 */

import { get } from "node:http";

/** The socket under the client; injectable so the framing is unit-tested without Obsidian. */
export interface CdpTransport {
	send(text: string): void;
	onMessage(callback: (text: string) => void): void;
	onClose(callback: (reason: string) => void): void;
	close(): void;
}

export class CdpError extends Error {
	override name = "CdpError";
}

interface Pending {
	method: string;
	resolve(value: unknown): void;
	reject(error: Error): void;
	timer: ReturnType<typeof setTimeout>;
}

interface RemoteObject {
	type: string;
	value?: unknown;
}

interface EvaluateResult {
	result: RemoteObject;
	exceptionDetails?: { text?: string; exception?: { description?: string } };
}

export interface CallOptions {
	timeoutMs?: number;
}

/** A rectangle of the page in CSS pixels (integers), as `Page.captureScreenshot` clips it. */
export interface ScreenshotClip {
	x: number;
	y: number;
	width: number;
	height: number;
}

export interface ScreenshotOptions extends CallOptions {
	clip?: ScreenshotClip;
}

export interface KeyPress {
	key: string;
	code: string;
	keyCode: number;
	/** Inserted text on keyDown (e.g. "\r" for Enter). */
	text?: string;
	/** CDP modifier bit mask: Alt 1, Ctrl 2, Meta 4, Shift 8. */
	modifiers?: number;
	/**
	 * Send `rawKeyDown` (no text), as Chromium's own events for keys without
	 * a character are: Chromium opens a keyboard context menu (Menu key,
	 * Shift+F10 outside macOS) only on a rawKeyDown, never on CDP's keyDown.
	 */
	raw?: boolean;
}

const MODIFIER_ALT = 1;
const MODIFIER_CTRL = 2;
const MODIFIER_META = 4;

/** Long enough for the 5k-note perf smoke's single evaluate (its test timeout is 180 s). */
export const DEFAULT_CALL_TIMEOUT_MS = 170_000;

export class CdpClient {
	private nextId = 1;
	private readonly pending = new Map<number, Pending>();
	private closedReason: string | null = null;

	constructor(
		private readonly transport: CdpTransport,
		private readonly defaultTimeoutMs = DEFAULT_CALL_TIMEOUT_MS,
	) {
		transport.onMessage((text) => this.receive(text));
		transport.onClose((reason) => this.fail(`CDP socket closed: ${reason}`));
	}

	send<T = unknown>(method: string, params?: Record<string, unknown>, options: CallOptions = {}): Promise<T> {
		if (this.closedReason !== null) return Promise.reject(new CdpError(`${method}: ${this.closedReason}`));
		const id = this.nextId++;
		const timeoutMs = options.timeoutMs ?? this.defaultTimeoutMs;
		return new Promise<T>((resolve, reject) => {
			const timer = setTimeout(() => {
				this.pending.delete(id);
				reject(new CdpError(`${method} timed out after ${timeoutMs} ms`));
			}, timeoutMs);
			this.pending.set(id, { method, resolve: resolve as (value: unknown) => void, reject, timer });
			try {
				this.transport.send(JSON.stringify(params === undefined ? { id, method } : { id, method, params }));
			} catch (error) {
				// e.g. the socket is not open (yet / any more)
				clearTimeout(timer);
				this.pending.delete(id);
				reject(new CdpError(`${method}: send failed: ${error instanceof Error ? error.message : String(error)}`));
			}
		});
	}

	/** `Runtime.evaluate` in the page: awaits a returned promise, returns the value as JSON; rejects on an exception. */
	async evaluate<T = unknown>(expression: string, options: CallOptions = {}): Promise<T> {
		const reply = await this.send<EvaluateResult>("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true }, options);
		if (reply.exceptionDetails) {
			const details = reply.exceptionDetails;
			throw new CdpError(`Evaluation failed: ${details.exception?.description ?? details.text ?? "unknown exception"}`);
		}
		return reply.result.value as T;
	}

	/** PNG bytes of the page as rendered (ADR-15 mockup comparison), or of the `clip` rectangle only (spec 004 ADR-5). */
	async screenshot(options: ScreenshotOptions = {}): Promise<Buffer> {
		const { clip, ...call } = options;
		const params = clip === undefined ? { format: "png" } : { format: "png", clip: { ...clip, scale: 1 } };
		const { data } = await this.send<{ data: string }>("Page.captureScreenshot", params, call);
		return Buffer.from(data, "base64");
	}

	/** An uncommitted IME composition with the caret at its end. */
	imeSetComposition(text: string): Promise<unknown> {
		return this.send("Input.imeSetComposition", { text, selectionStart: text.length, selectionEnd: text.length });
	}

	/** Commits text as if typed (ends a composition). */
	insertText(text: string): Promise<unknown> {
		return this.send("Input.insertText", { text });
	}

	/**
	 * keyDown + keyUp. With Ctrl, Meta or Alt held it is a shortcut: sent as
	 * `rawKeyDown` without text, as Chromium's own shortcut events are, so no
	 * character is inserted and the page gets a plain keydown; so is a
	 * `raw` key.
	 */
	async pressKey(key: KeyPress): Promise<void> {
		const base = { key: key.key, code: key.code, windowsVirtualKeyCode: key.keyCode };
		const modifiers = key.modifiers ?? 0;
		const shortcut = (modifiers & (MODIFIER_ALT | MODIFIER_CTRL | MODIFIER_META)) !== 0;
		const down = shortcut || key.raw === true ? { type: "rawKeyDown" } : { type: "keyDown", ...(key.text === undefined ? {} : { text: key.text }) };
		await this.send("Input.dispatchKeyEvent", { ...down, ...base, modifiers });
		await this.send("Input.dispatchKeyEvent", { type: "keyUp", ...base, modifiers });
	}

	close(): void {
		this.fail("CDP client closed");
		this.transport.close();
	}

	private receive(text: string): void {
		let message: { id?: number; result?: unknown; error?: { message?: string } };
		try {
			message = JSON.parse(text) as typeof message;
		} catch {
			return;
		}
		if (message.id === undefined) return; // an event; the harness does not subscribe to any
		const call = this.pending.get(message.id);
		if (!call) return;
		this.pending.delete(message.id);
		clearTimeout(call.timer);
		if (message.error) call.reject(new CdpError(`${call.method} failed: ${message.error.message ?? JSON.stringify(message.error)}`));
		else call.resolve(message.result);
	}

	/** Rejects pending calls; the first reason wins (a later close keeps the socket's reason). */
	private fail(reason: string): void {
		this.closedReason ??= reason;
		for (const [id, call] of this.pending) {
			clearTimeout(call.timer);
			call.reject(new CdpError(`${call.method}: ${reason}`));
			this.pending.delete(id);
		}
	}
}

export interface CdpTarget {
	id: string;
	type: string;
	title: string;
	url: string;
	webSocketDebuggerUrl?: string;
}

/** The targets of a running Chromium/Electron (`GET http://host:port/json/list`). */
export function listTargets(port: number, host = "127.0.0.1", timeoutMs = 2_000): Promise<CdpTarget[]> {
	return new Promise((resolve, reject) => {
		const request = get({ host, port, path: "/json/list", timeout: timeoutMs }, (response) => {
			const chunks: Buffer[] = [];
			response.on("data", (chunk: Buffer) => chunks.push(chunk));
			response.on("end", () => {
				if (response.statusCode !== 200) return reject(new Error(`/json/list answered HTTP ${response.statusCode ?? "?"}`));
				try {
					resolve(JSON.parse(Buffer.concat(chunks).toString("utf8")) as CdpTarget[]);
				} catch (error) {
					reject(error instanceof Error ? error : new Error(String(error)));
				}
			});
		});
		request.on("timeout", () => request.destroy(new Error(`/json/list timed out after ${timeoutMs} ms`)));
		request.on("error", reject);
	});
}

/** The vault window: a page with a debugger URL, not the vault chooser (starter.html) or devtools. */
export function pickWorkspaceTarget(targets: CdpTarget[]): CdpTarget | null {
	return (
		targets.find(
			(t) => t.type === "page" && t.webSocketDebuggerUrl !== undefined && t.url.startsWith("app://") && !t.url.includes("starter"),
		) ?? null
	);
}

/** True when the target list shows Obsidian's vault chooser: the profile's vault registration was not used. */
export function showsVaultChooser(targets: CdpTarget[]): boolean {
	return targets.some((t) => t.type === "page" && t.url.includes("starter"));
}

/** A {@link CdpTransport} over Node's global WebSocket (Node 22+). */
export function connectWebSocket(url: string, timeoutMs = 10_000): Promise<CdpTransport> {
	const Socket = (globalThis as { WebSocket?: typeof WebSocket }).WebSocket;
	if (!Socket) return Promise.reject(new Error("No global WebSocket: the live harness needs Node 22 or newer"));
	return new Promise((resolve, reject) => {
		const socket = new Socket(url);
		const timer = setTimeout(() => {
			socket.close();
			reject(new Error(`Connecting to ${url} timed out after ${timeoutMs} ms`));
		}, timeoutMs);
		const closeListeners: ((reason: string) => void)[] = [];
		socket.addEventListener("close", (event) => {
			for (const listener of closeListeners) listener(`code ${event.code}${event.reason ? ` (${event.reason})` : ""}`);
		});
		socket.addEventListener("error", () => {
			clearTimeout(timer);
			reject(new Error(`WebSocket error on ${url}`));
		});
		socket.addEventListener("open", () => {
			clearTimeout(timer);
			resolve({
				send: (text) => socket.send(text),
				onMessage: (callback) =>
					socket.addEventListener("message", (event) => {
						if (typeof event.data === "string") callback(event.data);
					}),
				onClose: (callback) => closeListeners.push(callback),
				close: () => socket.close(),
			});
		});
	});
}
