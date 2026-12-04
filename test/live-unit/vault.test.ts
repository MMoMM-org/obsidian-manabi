/**
 * Fixture vault builder and isolated Obsidian profile of the live harness
 * (SDD ADR-14, plan T7.2).
 */

import { mkdtemp, readFile, readdir, rm, stat, utimes, writeFile, mkdir } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { symlink } from "node:fs/promises";
import { copyTempVault, createTempVault, newVaultId, ownedVaultDir, writeProfile } from "../live/vault";

let scratch: string;
let pluginDir: string;

beforeEach(async () => {
	scratch = await mkdtemp(path.join(tmpdir(), "manabi-live-unit-"));
	pluginDir = path.join(scratch, "build");
	await mkdir(pluginDir);
	await writeFile(path.join(pluginDir, "main.js"), "module.exports = {};");
	await writeFile(path.join(pluginDir, "manifest.json"), JSON.stringify({ id: "manabi" }));
	await writeFile(path.join(pluginDir, "styles.css"), ".manabi {}");
});

afterEach(async () => {
	await rm(scratch, { recursive: true, force: true });
});

const read = (vault: string, rel: string) => readFile(path.join(vault, rel), "utf8");

describe("createTempVault", () => {
	it("writes each file at its vault-relative path, creating folders", async () => {
		const vault = await createTempVault({ "Notes/日本語.md": "# 日本語\n", "top.md": "x" }, { pluginDir, tmpRoot: scratch });

		expect(await read(vault, "Notes/日本語.md")).toBe("# 日本語\n");
		expect(await read(vault, "top.md")).toBe("x");
		expect(path.dirname(vault)).toBe(scratch);
		expect(path.basename(vault)).toMatch(/^manabi-live-vault-/);
	});

	it("installs the built plugin enabled and community plugins configured", async () => {
		const vault = await createTempVault({}, { pluginDir, tmpRoot: scratch });

		expect(JSON.parse(await read(vault, ".obsidian/community-plugins.json"))).toEqual(["manabi"]);
		// DOM menus, not the OS's: CDP sees and clicks only a menu drawn in the page.
		expect(JSON.parse(await read(vault, ".obsidian/app.json"))).toEqual({ nativeMenus: false });
		expect((await readdir(path.join(vault, ".obsidian/plugins/manabi"))).sort()).toEqual(["main.js", "manifest.json", "styles.css"]);
		expect(await read(vault, ".obsidian/plugins/manabi/main.js")).toBe("module.exports = {};");
	});

	it("lets fixture files override the generated Obsidian config", async () => {
		const vault = await createTempVault({ ".obsidian/app.json": '{"livePreview":false}' }, { pluginDir, tmpRoot: scratch });
		expect(await read(vault, ".obsidian/app.json")).toBe('{"livePreview":false}');
	});

	it("installs without styles.css when the build has none", async () => {
		await rm(path.join(pluginDir, "styles.css"));
		const vault = await createTempVault({}, { pluginDir, tmpRoot: scratch });
		expect((await readdir(path.join(vault, ".obsidian/plugins/manabi"))).sort()).toEqual(["main.js", "manifest.json"]);
	});

	it("fails with the build command when the plugin build is missing, leaving nothing behind", async () => {
		await rm(path.join(pluginDir, "main.js"));

		await expect(createTempVault({}, { pluginDir, tmpRoot: scratch })).rejects.toThrow(/npm run build/);
		expect((await readdir(scratch)).filter((n) => n.startsWith("manabi-live-vault-"))).toEqual([]);
	});

	it.each(["../escape.md", "/abs.md", "a/../../b.md", ""])("rejects the unsafe path %j", async (bad) => {
		await expect(createTempVault({ [bad]: "x" }, { pluginDir, tmpRoot: scratch })).rejects.toThrow(/vault-relative/);
		expect((await readdir(scratch)).filter((n) => n.startsWith("manabi-live-vault-"))).toEqual([]);
	});
});

describe("copyTempVault", () => {
	async function sourceVault(): Promise<string> {
		const source = path.join(scratch, "demo");
		const put = async (rel: string, text: string): Promise<void> => {
			await mkdir(path.dirname(path.join(source, rel)), { recursive: true });
			await writeFile(path.join(source, rel), text);
		};
		await put(".obsidian/community-plugins.json", JSON.stringify(["manabi", "homepage"]));
		await put(".obsidian/plugins/manabi/data.json", "{}");
		await put(".obsidian/plugins/manabi/main.js", "old build");
		await put(".obsidian/plugins/homepage/main.js", "homepage");
		await put(".obsidian/workspace.json", "{}");
		await put(".obsidian/workspace-mobile.json", "{}");
		await put(".trash/old.md", "x");
		await put("Notes/A.md", "# A");
		return source;
	}

	it("copies the vault with its own config and plugins, installs the build over Manabi's files and leaves the source alone", async () => {
		const source = await sourceVault();
		const vault = await copyTempVault(source, { pluginDir, tmpRoot: scratch });
		expect(await read(vault, "Notes/A.md")).toBe("# A");
		expect(JSON.parse(await read(vault, ".obsidian/community-plugins.json"))).toEqual(["manabi", "homepage"]);
		expect(await read(vault, ".obsidian/plugins/homepage/main.js")).toBe("homepage");
		expect(await read(vault, ".obsidian/plugins/manabi/main.js")).toBe("module.exports = {};");
		expect(await read(vault, ".obsidian/plugins/manabi/data.json")).toBe("{}");
		expect(await read(source, ".obsidian/plugins/manabi/main.js")).toBe("old build");
	});

	it("copies the vault's start layout and leaves out the mobile workspace state and the trash", async () => {
		const vault = await copyTempVault(await sourceVault(), { pluginDir, tmpRoot: scratch });
		expect((await readdir(path.join(vault, ".obsidian"))).sort()).toEqual(["community-plugins.json", "plugins", "workspace.json"]);
		expect((await readdir(vault)).sort()).toEqual([".obsidian", "Notes"]);
	});

	it("refuses a folder without .obsidian and a symbolic link, leaving nothing behind", async () => {
		await expect(copyTempVault(path.join(scratch, "build"), { pluginDir, tmpRoot: scratch })).rejects.toThrow(/Not a vault/);
		const source = await sourceVault();
		await symlink(path.join(scratch, "build"), path.join(source, "Linked"));
		const before = await readdir(scratch);
		await expect(copyTempVault(source, { pluginDir, tmpRoot: scratch })).rejects.toThrow(/symbolic link/);
		expect(await readdir(scratch)).toEqual(before);
	});

	it("puts a named copy at <tmp>/<random>/<name>, so no temp folder name shows as the vault name", async () => {
		const vault = await copyTempVault(await sourceVault(), { pluginDir, tmpRoot: scratch, name: "Manabi demo" });
		expect(path.basename(vault)).toBe("Manabi demo");
		expect(path.dirname(path.dirname(vault))).toBe(scratch);
		expect(path.basename(path.dirname(vault))).toMatch(/^manabi-live-vault-/);
		expect(await readdir(path.dirname(vault))).toEqual(["Manabi demo"]);
		expect(await read(vault, "Notes/A.md")).toBe("# A");
		expect(await read(vault, ".obsidian/plugins/manabi/main.js")).toBe("module.exports = {};");
	});

	it("keeps a note's modification time with keepTimes and gives it a fresh one without", async () => {
		const source = await sourceVault();
		const fixed = new Date("2024-03-01T09:30:00Z");
		await utimes(path.join(source, "Notes/A.md"), fixed, fixed);

		const kept = await copyTempVault(source, { pluginDir, tmpRoot: scratch, keepTimes: true });
		expect((await stat(path.join(kept, "Notes/A.md"))).mtime.getTime()).toBe(fixed.getTime());
		const fresh = await copyTempVault(source, { pluginDir, tmpRoot: scratch });
		expect((await stat(path.join(fresh, "Notes/A.md"))).mtime.getTime()).not.toBe(fixed.getTime());
	});

	it("leaves nothing behind, the random parent included, when a named copy fails", async () => {
		const source = await sourceVault();
		await symlink(path.join(scratch, "build"), path.join(source, "Linked"));
		const before = await readdir(scratch);
		await expect(copyTempVault(source, { pluginDir, tmpRoot: scratch, name: "Manabi demo" })).rejects.toThrow(/symbolic link/);
		expect(await readdir(scratch)).toEqual(before);
	});

	it.each(["", ".", "..", "a/b", "a\\b"])("rejects the vault name %j", async (bad) => {
		const source = await sourceVault();
		const before = await readdir(scratch);
		await expect(copyTempVault(source, { pluginDir, tmpRoot: scratch, name: bad })).rejects.toThrow(/vault name/);
		expect(await readdir(scratch)).toEqual(before);
	});
});

describe("ownedVaultDir", () => {
	it("is the vault itself for an unnamed copy and its random parent for a named one", () => {
		expect(ownedVaultDir("/tmp/manabi-live-vault-ab12")).toBe("/tmp/manabi-live-vault-ab12");
		expect(ownedVaultDir("/tmp/manabi-live-vault-ab12/Manabi demo", "Manabi demo")).toBe("/tmp/manabi-live-vault-ab12");
	});
});

describe("writeProfile", () => {
	it("registers only the temp vault as open and disables updates", async () => {
		const profile = path.join(scratch, "profile");
		await mkdir(profile);

		await writeProfile(profile, { vaultPath: "/tmp/v", vaultId: "0123456789abcdef", now: 1700000000000 });

		expect(JSON.parse(await readFile(path.join(profile, "obsidian.json"), "utf8"))).toEqual({
			updateDisabled: true,
			vaults: { "0123456789abcdef": { path: "/tmp/v", ts: 1700000000000, open: true } },
		});
		expect((await stat(profile)).isDirectory()).toBe(true);
		expect(await readdir(profile)).toEqual(["obsidian.json"]);
	});

	it("copies OBSIDIAN_ASAR into the profile under the loader's file name", async () => {
		const profile = path.join(scratch, "profile");
		await mkdir(profile);
		const asar = path.join(scratch, "obsidian-1.13.4.asar");
		await writeFile(asar, "app bundle");

		await writeProfile(profile, { vaultPath: "/tmp/v", vaultId: "0123456789abcdef", asarPath: asar });

		expect((await readdir(profile)).sort()).toEqual(["obsidian-1.13.4.asar", "obsidian.json"]);
		expect(await readFile(path.join(profile, "obsidian-1.13.4.asar"), "utf8")).toBe("app bundle");
		expect(JSON.parse(await readFile(path.join(profile, "obsidian.json"), "utf8"))).toMatchObject({ updateDisabled: true });
		expect(await readFile(asar, "utf8")).toBe("app bundle");
	});

	it("rejects an asar whose name carries no version, and a missing asar", async () => {
		const profile = path.join(scratch, "profile");
		await mkdir(profile);
		const unnamed = path.join(scratch, "app.asar");
		await writeFile(unnamed, "x");

		await expect(writeProfile(profile, { vaultPath: "/tmp/v", vaultId: "0123456789abcdef", asarPath: unnamed })).rejects.toThrow(/obsidian-<x\.y\.z>\.asar/);
		await expect(
			writeProfile(profile, { vaultPath: "/tmp/v", vaultId: "0123456789abcdef", asarPath: path.join(scratch, "obsidian-9.9.9.asar") }),
		).rejects.toThrow(/OBSIDIAN_ASAR not found/);
	});
});

describe("newVaultId", () => {
	it("is 16 lowercase hex characters and differs per call", () => {
		const a = newVaultId();
		expect(a).toMatch(/^[0-9a-f]{16}$/);
		expect(newVaultId()).not.toBe(a);
	});
});
