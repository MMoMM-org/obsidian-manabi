/** Pinned plugin releases of the demo vault (scripts/demo-vault/vendor.ts). */

import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { RELEASES, readVendor, releaseUrl, sha256, type Release } from "../../../scripts/demo-vault/vendor";

const temps: string[] = [];
afterEach(async () => {
	for (const d of temps.splice(0)) await rm(d, { recursive: true, force: true });
});

async function vendorDir(files: Record<string, string>): Promise<string> {
	const dir = await mkdtemp(path.join(os.tmpdir(), "manabi-vendor-"));
	temps.push(dir);
	await mkdir(path.join(dir, "demo-plugin"));
	for (const [name, text] of Object.entries(files)) await writeFile(path.join(dir, "demo-plugin", name), text);
	return dir;
}

const release = (files: Record<string, string>): Release => ({
	id: "demo-plugin",
	repo: "owner/demo-plugin",
	version: "1.0.0",
	files: Object.fromEntries(Object.entries(files).map(([n, t]) => [n, sha256(new TextEncoder().encode(t))])),
});

describe("RELEASES", () => {
	it("pins Notebook Navigator 3.5.1 with a SHA-256 per file", () => {
		const nn = RELEASES.find((r) => r.id === "notebook-navigator");
		expect(nn?.version).toBe("3.5.1");
		expect(Object.keys(nn?.files ?? {})).toEqual(["main.js", "manifest.json", "styles.css", "languages.json"]);
		for (const hash of Object.values(nn?.files ?? {})) expect(hash).toMatch(/^[0-9a-f]{64}$/);
		expect(nn === undefined ? "" : releaseUrl(nn, "main.js")).toBe("https://github.com/johansan/notebook-navigator/releases/download/3.5.1/main.js");
	});
});

describe("readVendor", () => {
	it("reads every release file whose hash matches", async () => {
		const files = { "main.js": "// code", "manifest.json": "{}" };
		const out = await readVendor(await vendorDir(files), [release(files)]);
		expect([...(out.get("demo-plugin")?.keys() ?? [])]).toEqual(["main.js", "manifest.json"]);
	});

	it("throws on a missing file or a changed one", async () => {
		const pinned = release({ "main.js": "// code", "manifest.json": "{}" });
		await expect(readVendor(await vendorDir({ "main.js": "// code" }), [pinned])).rejects.toThrow(/manifest\.json is missing: run npm run vendor/);
		await expect(readVendor(await vendorDir({ "main.js": "// changed", "manifest.json": "{}" }), [pinned])).rejects.toThrow(/SHA-256 does not match/);
	});

	it("unchecked, reads the files that exist without comparing hashes and leaves out a plugin without files", async () => {
		const pinned = release({ "main.js": "// code", "manifest.json": "{}" });
		const out = await readVendor(await vendorDir({ "main.js": "// changed" }), [pinned, { ...pinned, id: "absent" }], false);
		expect([...out.keys()]).toEqual(["demo-plugin"]);
		expect(new TextDecoder().decode(out.get("demo-plugin")?.get("main.js"))).toBe("// changed");
	});
});
