/**
 * Live test harness (SDD ADR-14, plan T7.2): launches real Obsidian on a
 * temporary vault with the built plugin, driven over the Chrome DevTools
 * Protocol. How to run it: docs/live-testing.md.
 *
 * Isolation: each launch gets a temporary Electron `--user-data-dir` profile
 * whose `obsidian.json` registers only the temporary vault. The user's real
 * Obsidian profile, vault list and vaults are never read or written, and a
 * running Obsidian is not affected (the single-instance lock is per profile).
 *
 * Interface used by the live tests (see test/live/perf.smoke.test.ts):
 * `liveAvailable`, `buildVault(files)`, `launchObsidian(vaultPath)` →
 * `{ cdp.evaluate, close }`.
 */

import { spawn, type ChildProcess } from "node:child_process";
import { createWriteStream, existsSync, mkdirSync, rmSync, type WriteStream } from "node:fs";
import { mkdtemp, readFile, realpath, rm } from "node:fs/promises";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { CdpClient, connectWebSocket, listTargets, pickWorkspaceTarget, showsVaultChooser, type CdpTarget } from "./cdp";
import { resolveLiveConfig, type LiveConfig } from "./config";
import { sizeWindow } from "./window";
import { createEmergencyCleanup } from "./emergency";
import { type CopyVaultOptions, copyTempVault, createTempVault, newVaultId, ownedVaultDir, PLUGIN_ID, writeProfile } from "./vault";
import { lit } from "./page";
import { logStamp } from "./runLog";
import { asarVersionOf, versionProblem } from "./version";
import { waitFor } from "./wait";

export { CdpClient } from "./cdp";
export type { KeyPress } from "./cdp";

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
/** Run logs and per-launch Obsidian logs (gitignored). */
export const LIVE_OUTPUT_DIR = path.join(REPO_ROOT, "test", "live", "output");

export const liveConfig: LiveConfig = resolveLiveConfig(process.env, existsSync, REPO_ROOT);
export const liveAvailable: boolean = liveConfig.available;
/** The live perf smoke also needs `MANABI_LIVE_PERF=1` (perf runs only on the user's explicit go). */
export const livePerf: boolean = liveConfig.livePerf;
/** Dev-build checks (syntax-node dump) also need `MANABI_LIVE_DEV=1` and `npm run build:dev`. */
export const liveDev: boolean = liveConfig.liveDev;
/** The mockup screenshot run also needs `MANABI_LIVE_SCREENSHOTS=1`. */
export const liveScreenshots: boolean = liveConfig.liveScreenshots;

/** Time limits of one launch; generous because a cold Electron start on a busy Mac can take a while. */
export const TIMEOUTS = {
	window: 45_000,
	layout: 45_000,
	plugin: 30_000,
	quit: 10_000,
	kill: 5_000,
};

export interface LiveSession {
	cdp: CdpClient;
	vaultPath: string;
	profileDir: string;
	/** Version Obsidian reports in its user agent (`obsidian/x.y.z`). */
	appVersion: string;
	/** Obsidian's own stdout/stderr of this launch (test/live/output/obsidian-*.log). */
	logFile: string;
	/** The remote-debugging port (for `listTargets`). */
	port: number;
	/** Electron and Chromium of the running app (`process.versions` in the window, else the user agent). */
	runtime: { electron: string; chrome: string };
	/** Resolves when the Obsidian process exits (quit by the user, crashed or stopped by close()). */
	exited: Promise<void>;
	/** Quits Obsidian, deletes the temp profile and (if built by `buildVault`) the vault. Safe to call twice. */
	close(): Promise<void>;
}

/** Vaults made by `buildVault` or `copyVault`, each with the folder deleted on close (the vault or its temp parent). */
const ownedVaults = new Map<string, string>();
/**
 * Last resort if the worker exits or gets Ctrl-C (SIGINT/SIGTERM) before
 * close(): kill Obsidian and synchronously remove the launch's own temp dirs.
 * Listeners exist only while a launch is open.
 */
const emergency = createEmergencyCleanup(process, (dir) =>
	rmSync(dir, { recursive: true, force: true }),
);

/** The committed demo vault (`npm run demo:build`). */
export const DEMO_VAULT_DIR = path.join(REPO_ROOT, "manabi-demo");

/**
 * A temporary copy of the vault at `source` with the built plugin installed;
 * removed on close like `buildVault`'s, together with its temp parent when named.
 */
export async function copyVault(source: string, options: Pick<CopyVaultOptions, "name" | "keepTimes"> = {}): Promise<string> {
	const vault = await copyTempVault(source, { ...options, pluginDir: liveConfig.pluginDir });
	ownedVaults.set(vault, ownedVaultDir(vault, options.name));
	return vault;
}

/** Writes a temporary vault with `files`, the built plugin installed and enabled. */
export async function buildVault(files: Record<string, string>): Promise<string> {
	const vault = await createTempVault(files, { pluginDir: liveConfig.pluginDir });
	ownedVaults.set(vault, vault);
	return vault;
}

function freePort(): Promise<number> {
	return new Promise((resolve, reject) => {
		const server = createServer();
		server.once("error", reject);
		server.listen(0, "127.0.0.1", () => {
			const address = server.address();
			const port = typeof address === "object" && address !== null ? address.port : 0;
			server.close(() => (port > 0 ? resolve(port) : reject(new Error("No free port"))));
		});
	});
}

let launches = 0;

/** A new per-launch log file for Obsidian's output. */
function openLaunchLog(): { file: string; stream: WriteStream } {
	mkdirSync(LIVE_OUTPUT_DIR, { recursive: true });
	const file = path.join(LIVE_OUTPUT_DIR, `obsidian-${logStamp(new Date())}-${process.pid}-${++launches}.log`);
	return { file, stream: createWriteStream(file) };
}

/** Writes Obsidian's stdout/stderr to `log` (never the terminal); returns its last lines for launch errors. */
function outputTail(child: ChildProcess, log: WriteStream, maxLines = 40): () => string {
	const lines: string[] = [];
	const push = (chunk: Buffer) => {
		log.write(chunk);
		lines.push(...chunk.toString("utf8").split("\n").filter((l) => l.trim() !== ""));
		lines.splice(0, Math.max(0, lines.length - maxLines));
	};
	child.stdout?.on("data", push);
	child.stderr?.on("data", push);
	return () => (lines.length === 0 ? "(no output)" : lines.join("\n"));
}

function exited(child: ChildProcess): boolean {
	return child.exitCode !== null || child.signalCode !== null;
}

function waitForExit(child: ChildProcess, timeoutMs: number): Promise<boolean> {
	if (exited(child)) return Promise.resolve(true);
	return new Promise((resolve) => {
		const timer = setTimeout(() => resolve(false), timeoutMs);
		child.once("exit", () => {
			clearTimeout(timer);
			resolve(true);
		});
	});
}

async function stopProcess(child: ChildProcess): Promise<void> {
	if (exited(child)) return;
	child.kill("SIGTERM");
	if (await waitForExit(child, TIMEOUTS.quit)) return;
	child.kill("SIGKILL");
	await waitForExit(child, TIMEOUTS.kill);
}

const removeDir = (dir: string) => rm(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });

/** minAppVersion of the plugin build under test. */
async function readMinAppVersion(pluginDir: string): Promise<string> {
	const file = path.join(pluginDir, "manifest.json");
	const manifest = JSON.parse(await readFile(file, "utf8").catch(() => "{}")) as { minAppVersion?: unknown };
	if (typeof manifest.minAppVersion !== "string") throw new Error(`No minAppVersion in ${file}. Run \`npm run build\` first.`);
	return manifest.minAppVersion;
}

/** `evaluate` that answers null while the page reloads or has no `app` yet. */
async function tryEvaluate<T>(cdp: CdpClient, expression: string): Promise<T | null> {
	try {
		return await cdp.evaluate<T>(expression, { timeoutMs: 5_000 });
	} catch {
		return null;
	}
}

const LAYOUT_READY = `typeof app !== "undefined" && app.workspace?.layoutReady === true`;
const PLUGINS_ON = `(${LAYOUT_READY}) && app.plugins.isEnabled() === true`;
const PLUGIN_LOADED = `(${PLUGINS_ON}) && app.plugins.plugins[${lit(PLUGIN_ID)}] !== undefined`;

/**
 * Turns community plugins on for the temp vault. A fresh profile starts in
 * restricted mode (and may show the trust prompt): set Obsidian's per-vault
 * flag and reload, so the vault starts like a trusted one, prompt gone.
 * If the flag name differs in this version, fall back to the plugin API.
 */
async function enableCommunityPlugins(cdp: CdpClient): Promise<void> {
	if (await tryEvaluate<boolean>(cdp, PLUGINS_ON)) return;
	await cdp.evaluate(`localStorage.setItem("enable-plugin-" + app.appId, "true"); setTimeout(() => location.reload(), 50); true`);
	const enabled = await waitFor(() => tryEvaluate<boolean>(cdp, PLUGINS_ON), {
		timeoutMs: TIMEOUTS.layout,
		what: "the workspace to come back with community plugins on after the reload",
	}).catch(() => false);
	if (enabled) return;
	await waitFor(() => tryEvaluate<boolean>(cdp, LAYOUT_READY), { timeoutMs: TIMEOUTS.layout, what: "workspace layout ready" });
	await cdp.evaluate(`app.plugins.setEnable(true).then(() => app.plugins.enablePlugin(${lit(PLUGIN_ID)}))`);
}

async function findWindow(port: number, child: ChildProcess, tail: () => string): Promise<CdpTarget> {
	let lastTargets: CdpTarget[] = [];
	return waitFor(
		async () => {
			if (exited(child)) throw new Error(`Obsidian exited during start (code ${String(child.exitCode)}, signal ${String(child.signalCode)})`);
			lastTargets = await listTargets(port).catch(() => []);
			if (showsVaultChooser(lastTargets) && !pickWorkspaceTarget(lastTargets)) return null;
			return pickWorkspaceTarget(lastTargets);
		},
		{ timeoutMs: TIMEOUTS.window, what: "the vault window's CDP target" },
	).catch((error: unknown) => {
		const chooser = showsVaultChooser(lastTargets) ? " Obsidian shows its vault chooser: the temp profile's vault registry was not used." : "";
		throw new Error(`${error instanceof Error ? error.message : String(error)}.${chooser}\nTargets: ${JSON.stringify(lastTargets)}\nOutput:\n${tail()}`);
	});
}

/**
 * Starts Obsidian with `--remote-debugging-port` on `vaultPath` in a temp
 * profile and resolves once the workspace layout is ready, community plugins
 * are on and Manabi is loaded. On any failure Obsidian is stopped and the
 * temp files are removed before the error is thrown.
 */
export async function launchObsidian(vaultPath: string): Promise<LiveSession> {
	const config = liveConfig;
	if (!config.available) throw new Error(`Obsidian not available at ${config.bin} (set OBSIDIAN_BIN; MANABI_LIVE=0 disables live tests)`);
	const vault = await realpath(vaultPath);
	const profileDir = await realpath(await mkdtemp(path.join(tmpdir(), "manabi-live-profile-")));
	let child: ChildProcess | null = null;
	let cdp: CdpClient | null = null;
	const log = openLaunchLog();
	const ownedDir = ownedVaults.get(vault);
	let closing: Promise<void> | null = null;
	const unregister = emergency.register({
		kill: () => {
			if (child && !exited(child)) child.kill("SIGKILL");
		},
		dirs: ownedDir === undefined ? [profileDir] : [profileDir, ownedDir],
	});

	const close = (): Promise<void> => {
		closing ??= (async () => {
			try {
				cdp?.close();
				if (child) await stopProcess(child);
				log.stream.end();
				await removeDir(profileDir);
				if (ownedDir !== undefined && ownedVaults.delete(vault)) await removeDir(ownedDir);
			} finally {
				unregister();
			}
		})();
		return closing;
	};

	try {
		const minAppVersion = await readMinAppVersion(config.pluginDir);
		const asarVersion = config.asarPath === null ? null : asarVersionOf(config.asarPath);
		await writeProfile(profileDir, { vaultPath: vault, vaultId: newVaultId(), asarPath: config.asarPath });
		const port = await freePort();
		const started = spawn(config.bin, [`--user-data-dir=${profileDir}`, `--remote-debugging-port=${port}`], {
			stdio: ["ignore", "pipe", "pipe"],
		});
		child = started;
		const exitedPromise = new Promise<void>((resolve) => started.once("exit", () => resolve()));
		const tail = outputTail(started, log.stream);
		const spawnError = new Promise<never>((_, reject) => started.once("error", (e) => reject(new Error(`Cannot start ${config.bin}: ${e.message}`))));
		spawnError.catch(() => undefined); // only the race below reports it

		const target = await Promise.race([findWindow(port, started, tail), spawnError]);
		cdp = new CdpClient(await connectWebSocket(target.webSocketDebuggerUrl ?? ""));
		const client = cdp;
		await waitFor(() => tryEvaluate<boolean>(client, LAYOUT_READY), { timeoutMs: TIMEOUTS.layout, what: "workspace layout ready" });

		const opened = await client.evaluate<string>(`app.vault.adapter.basePath`);
		if (path.resolve(opened) !== vault) throw new Error(`Obsidian opened ${opened}, not the temp vault ${vault}`);

		const userAgent = await client.evaluate<string>("navigator.userAgent");
		const appVersion = /obsidian\/([\d.]+)/i.exec(userAgent)?.[1] ?? "unknown";
		const problem = versionProblem({ appVersion, minAppVersion, expectVersion: config.expectVersion, asarVersion });
		if (problem !== null) throw new Error(`${problem} (installer: ${config.bin})`);

		await enableCommunityPlugins(client);
		await waitFor(() => tryEvaluate<boolean>(client, PLUGIN_LOADED), {
			timeoutMs: TIMEOUTS.plugin,
			what: `plugin "${PLUGIN_ID}" to load (check the build in ${config.pluginDir} and the console of the Obsidian window)`,
		});
		// The visible window at the size of the desktop captures (MANABI_LIVE_WINDOW).
		await sizeWindow(client, config.window).catch((e: unknown) => console.warn(`[live] window: sizing failed: ${e instanceof Error ? e.message : String(e)}`));
		const runtime = await client.evaluate<{ electron: string; chrome: string }>(
			`(() => { const v = typeof process !== "undefined" && process.versions ? process.versions : {}; const ua = /Chrome\\/([\\d.]+)/.exec(navigator.userAgent); return { electron: v.electron || "unknown", chrome: v.chrome || (ua ? ua[1] : "unknown") }; })()`,
		);
		console.log(`[live] Obsidian ${appVersion} (${config.label}), Electron ${runtime.electron}, Chromium ${runtime.chrome} on ${vault}; Obsidian log ${log.file}`);
		return { cdp: client, vaultPath: vault, profileDir, appVersion, logFile: log.file, port, runtime, exited: exitedPromise, close };
	} catch (error) {
		await close().catch((cleanupError: unknown) => console.warn("[live] cleanup after a failed launch failed:", cleanupError));
		if (error instanceof Error) error.message += `\nObsidian log: ${log.file}`;
		throw error;
	}
}
