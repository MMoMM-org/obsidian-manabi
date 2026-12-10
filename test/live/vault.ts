/**
 * Fixture vault builder and isolated Obsidian profile of the live harness
 * (SDD ADR-14, plan T7.2).
 *
 * The profile is a temporary Electron `--user-data-dir` whose `obsidian.json`
 * lists only the temporary vault, as open. Obsidian then opens that vault on
 * start, runs as its own instance next to a running Obsidian, and never reads
 * or writes the user's real profile or vault list. An app asar
 * (`OBSIDIAN_ASAR`, `obsidian-<x.y.z>.asar`) copied into the profile makes
 * the installer run that app version instead of its bundled one.
 */

import { randomBytes } from "node:crypto";
import { constants } from "node:fs";
import { copyFile, cp, lstat, mkdir, mkdtemp, realpath, rm, stat, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { asarVersionOf } from "./version";

export const PLUGIN_ID = "manabi";
const REQUIRED_PLUGIN_FILES = ["main.js", "manifest.json"];
const OPTIONAL_PLUGIN_FILES = ["styles.css"];

/**
 * The generated `.obsidian/app.json`. `nativeMenus: false`: with native menus
 * (the macOS default of Obsidian 1.15) a desktop `Menu` is drawn by the OS,
 * outside the page, so CDP sees no `.menu` element and cannot click its items.
 */
export const LIVE_APP_CONFIG: Readonly<Record<string, unknown>> = { nativeMenus: false };

export interface VaultOptions {
	/** Folder with the plugin build (main.js, manifest.json, optional styles.css). */
	pluginDir: string;
	/** Parent of the temp vault folder (default: the OS temp dir). */
	tmpRoot?: string;
}

function vaultRelative(file: string): string {
	const normal = path.posix.normalize(file.replace(/\\/g, "/"));
	if (file === "" || path.posix.isAbsolute(normal) || normal === ".." || normal.startsWith("../")) {
		throw new Error(`Fixture path must be vault-relative inside the vault: ${JSON.stringify(file)}`);
	}
	return normal;
}

async function exists(file: string): Promise<boolean> {
	return stat(file).then(
		() => true,
		() => false,
	);
}

async function installPlugin(vault: string, pluginDir: string): Promise<void> {
	for (const name of REQUIRED_PLUGIN_FILES) {
		if (!(await exists(path.join(pluginDir, name)))) {
			throw new Error(`Plugin build not found: ${path.join(pluginDir, name)}. Run \`npm run build\` first (or set MANABI_PLUGIN_DIR).`);
		}
	}
	const target = path.join(vault, ".obsidian", "plugins", PLUGIN_ID);
	await mkdir(target, { recursive: true });
	for (const name of [...REQUIRED_PLUGIN_FILES, ...OPTIONAL_PLUGIN_FILES]) {
		const source = path.join(pluginDir, name);
		if (await exists(source)) await copyFile(source, path.join(target, name));
	}
}

/**
 * Writes a temp vault: the generated Obsidian config (community plugins with
 * Manabi enabled, app.json with DOM menus), the plugin build, then `files` at their
 * vault-relative paths (a fixture may override the generated config).
 * Returns the vault's real path; on failure nothing is left behind.
 */
export async function createTempVault(files: Record<string, string>, options: VaultOptions): Promise<string> {
	const entries = Object.entries(files).map(([file, content]) => [vaultRelative(file), content] as const);
	const vault = await realpath(await mkdtemp(path.join(options.tmpRoot ?? tmpdir(), "manabi-live-vault-")));
	try {
		const config = path.join(vault, ".obsidian");
		await mkdir(config, { recursive: true });
		await writeFile(path.join(config, "community-plugins.json"), JSON.stringify([PLUGIN_ID]));
		await writeFile(path.join(config, "app.json"), JSON.stringify(LIVE_APP_CONFIG));
		await installPlugin(vault, options.pluginDir);
		for (const [file, content] of entries) {
			const target = path.join(vault, ...file.split("/"));
			await mkdir(path.dirname(target), { recursive: true });
			await writeFile(target, content);
		}
		return vault;
	} catch (error) {
		await rm(vault, { recursive: true, force: true });
		throw error;
	}
}

/**
 * Per-machine state of a vault, never copied: the mobile workspace and the
 * trash. `workspace.json` is copied: the demo vault ships it as its start layout.
 */
function isLocalState(rel: string): boolean {
	const parts = rel.split(path.sep);
	return parts[0] === ".trash" || (parts[0] === ".obsidian" && parts.length === 2 && parts[1] === "workspace-mobile.json");
}

export interface CopyVaultOptions extends VaultOptions {
	/** The vault folder's name inside the temp dir, which Obsidian shows as the vault name (default: the temp dir itself). */
	name?: string;
	/** Keep the files' access and modification times (time labels then come from the source). */
	keepTimes?: boolean;
}

function checkVaultName(name: string): void {
	if (name === "" || name === "." || name === ".." || /[/\\]/.test(name)) {
		throw new Error(`Invalid vault name (one folder name expected): ${JSON.stringify(name)}`);
	}
}

/**
 * The folder to remove with a copy from `copyTempVault`: the vault itself, or
 * its random temp parent when the copy was `name`d.
 */
export function ownedVaultDir(vault: string, name?: string): string {
	return name === undefined ? vault : path.dirname(vault);
}

/**
 * Copies the vault at `source` (its own config, plugins and start layout,
 * without the mobile workspace and the trash) into a temp vault and installs the plugin build over its
 * Manabi folder, so Obsidian never writes to `source`. Symbolic links are
 * refused. Returns the vault's real path (`<tmp>/<random>/<name>` when
 * named); on failure nothing is left behind.
 */
export async function copyTempVault(source: string, options: CopyVaultOptions): Promise<string> {
	if (options.name !== undefined) checkVaultName(options.name);
	if (!(await exists(path.join(source, ".obsidian")))) throw new Error(`Not a vault (no .obsidian folder): ${source}`);
	const root = await realpath(source);
	const tempDir = await realpath(await mkdtemp(path.join(options.tmpRoot ?? tmpdir(), "manabi-live-vault-")));
	const vault = options.name === undefined ? tempDir : path.join(tempDir, options.name);
	try {
		await cp(root, vault, {
			recursive: true,
			verbatimSymlinks: true,
			preserveTimestamps: options.keepTimes ?? false,
			filter: async (from) => {
				const rel = path.relative(root, from);
				if (rel === "") return true;
				if (isLocalState(rel)) return false;
				if ((await lstat(from)).isSymbolicLink()) throw new Error(`Refusing to copy a symbolic link: ${from}`);
				return true;
			},
		});
		await installPlugin(vault, options.pluginDir);
		return vault;
	} catch (error) {
		await rm(tempDir, { recursive: true, force: true });
		throw error;
	}
}

/** A vault id as Obsidian generates them (16 hex chars); the vault's `app.appId`. */
export function newVaultId(): string {
	return randomBytes(8).toString("hex");
}

export interface ProfileOptions {
	vaultPath: string;
	vaultId: string;
	now?: number;
	/** App asar to run instead of the installer's bundled app (file name `obsidian-<x.y.z>.asar`). */
	asarPath?: string | null;
}

/**
 * Writes the profile's vault registry (only this vault, open; app updates off,
 * so Obsidian neither downloads nor swaps the app during a run) and copies the
 * app asar, if any, under its own name: the loader looks for
 * `obsidian-<x.y.z>.asar` in the user data dir.
 */
export async function writeProfile(profileDir: string, options: ProfileOptions): Promise<void> {
	if (options.asarPath) {
		asarVersionOf(options.asarPath);
		if (!(await exists(options.asarPath))) throw new Error(`OBSIDIAN_ASAR not found: ${options.asarPath}`);
		// A clone where the file system supports it (APFS), else a plain copy.
		await copyFile(options.asarPath, path.join(profileDir, path.basename(options.asarPath)), constants.COPYFILE_FICLONE);
	}
	const registry = {
		updateDisabled: true,
		vaults: { [options.vaultId]: { path: options.vaultPath, ts: options.now ?? Date.now(), open: true } },
	};
	await writeFile(path.join(profileDir, "obsidian.json"), JSON.stringify(registry));
}
