/**
 * The CDP client over a real WebSocket (SDD ADR-14, plan T7.2): Node's global
 * WebSocket against a fake DevTools endpoint (`/json/list` plus a minimal
 * RFC 6455 server). Runs in `npm run test:live` without Obsidian, because the
 * unit projects replace the global WebSocket with the zero-network guard.
 */

import { createHash } from "node:crypto";
import { createServer, type Server } from "node:http";
import type { AddressInfo, Socket } from "node:net";
import { afterEach, describe, expect, it } from "vitest";
import { CdpClient, connectWebSocket, listTargets, pickWorkspaceTarget } from "./cdp";

const WS_GUID = "258EAFA5-E914-47DA-95CA-C5AB0DC85B11";

/** Server → client text frame (unmasked). */
function encodeFrame(text: string): Buffer {
	const payload = Buffer.from(text, "utf8");
	const length = payload.length;
	if (length < 126) return Buffer.concat([Buffer.from([0x81, length]), payload]);
	if (length < 65_536) {
		const header = Buffer.from([0x81, 126, 0, 0]);
		header.writeUInt16BE(length, 2);
		return Buffer.concat([header, payload]);
	}
	const header = Buffer.alloc(10);
	header[0] = 0x81;
	header[1] = 127;
	header.writeBigUInt64BE(BigInt(length), 2);
	return Buffer.concat([header, payload]);
}

/** Client → server frames (always masked); returns the decoded text messages and the unread rest. */
function decodeFrames(buffer: Buffer): { messages: { opcode: number; text: string }[]; rest: Buffer } {
	const messages: { opcode: number; text: string }[] = [];
	let offset = 0;
	while (buffer.length - offset >= 2) {
		const opcode = (buffer[offset] ?? 0) & 0x0f;
		let length = (buffer[offset + 1] ?? 0) & 0x7f;
		let head = offset + 2;
		if (length === 126) {
			if (buffer.length < head + 2) break;
			length = buffer.readUInt16BE(head);
			head += 2;
		} else if (length === 127) {
			if (buffer.length < head + 8) break;
			length = Number(buffer.readBigUInt64BE(head));
			head += 8;
		}
		if (buffer.length < head + 4 + length) break;
		const mask = buffer.subarray(head, head + 4);
		const payload = Buffer.from(buffer.subarray(head + 4, head + 4 + length));
		for (let i = 0; i < payload.length; i++) payload[i] = (payload[i] ?? 0) ^ (mask[i % 4] ?? 0);
		messages.push({ opcode, text: payload.toString("utf8") });
		offset = head + 4 + length;
	}
	return { messages, rest: buffer.subarray(offset) };
}

interface FakeDevtools {
	port: number;
	sockets: Socket[];
}

/** A DevTools endpoint answering Runtime.evaluate of `<n> * <m>` and throwing for anything else. */
function startFakeDevtools(server: Server): Promise<FakeDevtools> {
	const sockets: Socket[] = [];
	server.on("request", (req, res) => {
		const port = (server.address() as AddressInfo).port;
		const targets = [
			{ id: "chooser", type: "page", title: "Obsidian", url: "app://obsidian.md/starter.html", webSocketDebuggerUrl: `ws://127.0.0.1:${port}/devtools/page/chooser` },
			{ id: "vault", type: "page", title: "Vault - Obsidian", url: "app://obsidian.md/index.html", webSocketDebuggerUrl: `ws://127.0.0.1:${port}/devtools/page/vault` },
		];
		res.writeHead(req.url === "/json/list" ? 200 : 404, { "content-type": "application/json" });
		res.end(JSON.stringify(req.url === "/json/list" ? targets : {}));
	});
	server.on("upgrade", (req, socket: Socket) => {
		sockets.push(socket);
		const accept = createHash("sha1").update(`${String(req.headers["sec-websocket-key"])}${WS_GUID}`).digest("base64");
		socket.write(`HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ${accept}\r\n\r\n`);
		let pending: Buffer = Buffer.alloc(0);
		socket.on("data", (chunk: Buffer) => {
			const { messages, rest } = decodeFrames(Buffer.concat([pending, chunk]));
			pending = rest;
			for (const { opcode, text } of messages) {
				if (opcode === 0x8) {
					socket.end(Buffer.from([0x88, 0]));
					continue;
				}
				if (opcode !== 0x1) continue;
				const msg = JSON.parse(text) as { id: number; method: string; params: { expression: string } };
				const product = /^(\d+) \* (\d+)$/.exec(msg.params.expression);
				const result = product
					? { result: { type: "number", value: Number(product[1]) * Number(product[2]) } }
					: { result: { type: "object" }, exceptionDetails: { text: "Uncaught", exception: { description: "ReferenceError: nope is not defined" } } };
				socket.write(encodeFrame(JSON.stringify({ method: "Runtime.executionContextCreated", params: {} })));
				socket.write(encodeFrame(JSON.stringify({ id: msg.id, result })));
			}
		});
	});
	return new Promise((resolve) => server.listen(0, "127.0.0.1", () => resolve({ port: (server.address() as AddressInfo).port, sockets })));
}

describe("CDP over a real WebSocket", () => {
	let server: Server;
	let devtools: FakeDevtools;
	let cdp: CdpClient | null = null;

	afterEach(async () => {
		cdp?.close();
		for (const s of devtools?.sockets ?? []) s.destroy();
		await new Promise<void>((resolve) => server.close(() => resolve()));
	});

	async function connect(): Promise<CdpClient> {
		server = createServer();
		devtools = await startFakeDevtools(server);
		const target = pickWorkspaceTarget(await listTargets(devtools.port));
		expect(target?.id).toBe("vault");
		cdp = new CdpClient(await connectWebSocket(target?.webSocketDebuggerUrl ?? ""));
		return cdp;
	}

	it("discovers the vault window and evaluates in it", async () => {
		const client = await connect();
		await expect(client.evaluate<number>("6 * 7")).resolves.toBe(42);
		await expect(client.evaluate<number>("300 * 300")).resolves.toBe(90_000);
	});

	it("rejects an evaluation that throws in the page", async () => {
		const client = await connect();
		await expect(client.evaluate("nope")).rejects.toThrow(/ReferenceError: nope is not defined/);
	});

	it("rejects pending calls when the endpoint drops the socket", async () => {
		const client = await connect();
		for (const s of devtools.sockets) s.destroy();
		await expect(client.evaluate("6 * 7", { timeoutMs: 5_000 })).rejects.toThrow(/closed/);
	});

	it("fails to connect to a port where nothing listens", async () => {
		server = createServer();
		devtools = await startFakeDevtools(server);
		const dead = devtools.port;
		await new Promise<void>((resolve) => server.close(() => resolve()));
		server = createServer();
		server.listen(0);
		await expect(connectWebSocket(`ws://127.0.0.1:${dead}/devtools/page/x`, 2_000)).rejects.toThrow();
	});
});
