/**
 * scripts/fetch-obsidian-asar.mjs (plan T7.2): downloads and unpacks an
 * Obsidian app asar into a cache, against a local fake release server. Runs
 * the script as a child process, so the test process's network guard stays on.
 */

import { execFile } from "node:child_process";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import path from "node:path";
import { gzipSync } from "node:zlib";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

const SCRIPT = path.resolve(__dirname, "../../scripts/fetch-obsidian-asar.mjs");

let server: Server;
let base: string;
let cache: string;
let requests: string[];

beforeEach(async () => {
	cache = await mkdtemp(path.join(tmpdir(), "manabi-asar-cache-"));
	requests = [];
	server = createServer((req, res) => {
		const url = req.url ?? "";
		requests.push(url);
		if (url === "/desktop-releases.json") {
			res.writeHead(200, { "content-type": "application/json" });
			res.end(JSON.stringify({ minimumVersion: "1.1.9", latestVersion: "1.15.0" }));
			return;
		}
		const asset = /^\/download\/v(\d+\.\d+\.\d+)\/obsidian-\1\.asar\.gz$/.exec(url);
		if (asset && asset[1] !== "1.13.1") {
			res.writeHead(200, { "content-type": "application/octet-stream" });
			res.end(gzipSync(Buffer.from(`ASAR ${asset[1]}`)));
			return;
		}
		res.writeHead(404);
		res.end("Not Found");
	});
	await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", () => resolve()));
	base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});

afterEach(async () => {
	await new Promise<void>((resolve) => server.close(() => resolve()));
	await rm(cache, { recursive: true, force: true });
});

function run(...args: string[]): Promise<{ code: number; stdout: string; stderr: string }> {
	return new Promise((resolve) => {
		execFile(
			process.execPath,
			[SCRIPT, ...args],
			{
				env: {
					...process.env,
					OBSIDIAN_ASAR_CACHE: cache,
					OBSIDIAN_RELEASES_DOWNLOAD: `${base}/download`,
					OBSIDIAN_RELEASES_JSON: `${base}/desktop-releases.json`,
				},
			},
			(error, stdout, stderr) => resolve({ code: error ? Number(error.code ?? 1) : 0, stdout, stderr }),
		);
	});
}

describe("fetch-obsidian-asar", () => {
	it("downloads, unpacks into the cache and prints only the asar path", async () => {
		const result = await run("1.13.4");

		expect(result.code).toBe(0);
		expect(result.stdout).toBe(`${path.join(cache, "obsidian-1.13.4.asar")}\n`);
		expect(await readFile(result.stdout.trim(), "utf8")).toBe("ASAR 1.13.4");
		expect(requests).toEqual(["/download/v1.13.4/obsidian-1.13.4.asar.gz"]);
	});

	it("serves a cached asar without any request", async () => {
		await writeFile(path.join(cache, "obsidian-1.14.4.asar"), "cached");

		const result = await run("1.14.4");

		expect(result.code).toBe(0);
		expect(result.stdout.trim()).toBe(path.join(cache, "obsidian-1.14.4.asar"));
		expect(requests).toEqual([]);
	});

	it("resolves latest from desktop-releases.json", async () => {
		const result = await run("latest");

		expect(result.code).toBe(0);
		expect(result.stdout.trim()).toBe(path.join(cache, "obsidian-1.15.0.asar"));
		expect(requests).toEqual(["/desktop-releases.json", "/download/v1.15.0/obsidian-1.15.0.asar.gz"]);
		expect(result.stderr).toMatch(/latest = 1\.15\.0.*installer.*1\.1\.9/);
	});

	it("fails with a clear message when no public asar exists, leaving no partial file", async () => {
		const result = await run("1.13.1");

		expect(result.code).toBe(1);
		expect(result.stdout).toBe("");
		expect(result.stderr).toMatch(/No public asar for Obsidian 1\.13\.1.*HTTP 404/s);
		expect(result.stderr).toMatch(/insider/i);
		await expect(readFile(path.join(cache, "obsidian-1.13.1.asar"))).rejects.toThrow();
	});

	it.each([[], ["1.13"], ["v1.13.4"], ["1.13.4", "extra"]])("rejects the arguments %j with usage", async (...args) => {
		const result = await run(...(args as string[]));
		expect(result.code).toBe(2);
		expect(result.stderr).toMatch(/Usage: node scripts\/fetch-obsidian-asar\.mjs <x\.y\.z\|latest>/);
	});
});
