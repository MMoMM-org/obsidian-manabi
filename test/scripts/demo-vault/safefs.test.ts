/** Fail-closed file access below the source vault (scripts/demo-vault/safefs.ts). */

import { mkdir, mkdtemp, rm, symlink, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { isPlainRelative, plainFile } from "../../../scripts/demo-vault/safefs";

const temps: string[] = [];
afterEach(async () => {
	for (const d of temps.splice(0)) await rm(d, { recursive: true, force: true });
});

async function vault(): Promise<string> {
	const dir = await mkdtemp(path.join(os.tmpdir(), "manabi-safefs-"));
	temps.push(dir);
	await mkdir(path.join(dir, ".obsidian/plugins/translate"), { recursive: true });
	await writeFile(path.join(dir, ".obsidian/plugins/translate/data.json"), '{"apiKey":"x"}');
	await mkdir(path.join(dir, ".obsidian/plugins/homepage"), { recursive: true });
	await writeFile(path.join(dir, ".obsidian/plugins/homepage/main.js"), "code");
	return dir;
}

describe("isPlainRelative", () => {
	it("refuses absolute paths, empty, . and .. segments and backslashes", () => {
		expect(isPlainRelative(".obsidian/plugins/homepage/main.js")).toBe(true);
		for (const bad of ["", "/etc/passwd", "a/../b", "../x.png", "a//b", "./a", "C:/x", "a\\..\\b", ".obsidian/plugins/../plugins/translate/data.json"]) {
			expect(isPlainRelative(bad)).toBe(false);
		}
	});
});

describe("plainFile", () => {
	it("returns a regular file reached without symlinks and null for a missing one", async () => {
		const dir = await vault();
		expect(await plainFile(dir, ".obsidian/plugins/homepage/main.js")).toBe(path.join(dir, ".obsidian/plugins/homepage/main.js"));
		expect(await plainFile(dir, ".obsidian/plugins/homepage/data.json")).toBeNull();
		expect(await plainFile(dir, ".obsidian/plugins/obsidian-style-settings/main.js")).toBeNull();
	});

	it("refuses a symlinked plugin folder, a symlinked file and a symlinked config folder", async () => {
		const dir = await vault();
		await symlink(path.join(dir, ".obsidian/plugins/translate"), path.join(dir, ".obsidian/plugins/obsidian-style-settings"));
		await expect(plainFile(dir, ".obsidian/plugins/obsidian-style-settings/data.json")).rejects.toThrow(/plugins\/obsidian-style-settings is a symbolic link/);
		await symlink(path.join(dir, ".obsidian/plugins/translate/data.json"), path.join(dir, ".obsidian/plugins/homepage/data.json"));
		await expect(plainFile(dir, ".obsidian/plugins/homepage/data.json")).rejects.toThrow(/homepage\/data.json is a symbolic link/);
		const other = await vault();
		await rm(path.join(other, ".obsidian"), { recursive: true });
		await symlink(path.join(dir, ".obsidian"), path.join(other, ".obsidian"));
		await expect(plainFile(other, ".obsidian/plugins/homepage/main.js")).rejects.toThrow(/\.obsidian is a symbolic link/);
	});

	it("refuses paths that escape the root", async () => {
		const dir = await vault();
		await expect(plainFile(dir, "../x.png")).rejects.toThrow(/unsafe path/);
		await expect(plainFile(dir, "/etc/hosts")).rejects.toThrow(/unsafe path/);
		await expect(plainFile(dir, ".obsidian/plugins/../plugins/translate/data.json")).rejects.toThrow(/unsafe path/);
	});
});
