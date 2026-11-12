#!/usr/bin/env node
/**
 * Downloads an Obsidian desktop app asar for the live tests (docs/live-testing.md).
 *
 *   node scripts/fetch-obsidian-asar.mjs <x.y.z|latest>
 *
 * Gets `obsidian-<x.y.z>.asar.gz` from the GitHub releases of
 * obsidianmd/obsidian-releases, unpacks it into `.obsidian-cache/` (gitignored)
 * and prints the asar path on stdout, so it can feed OBSIDIAN_ASAR directly.
 * `latest` is resolved from that repo's desktop-releases.json. A cached asar
 * is reused without any request. Messages go to stderr.
 *
 * Only public releases are on GitHub; insider (early access) builds are not.
 *
 * Overrides (used by the tests): OBSIDIAN_ASAR_CACHE, OBSIDIAN_RELEASES_DOWNLOAD,
 * OBSIDIAN_RELEASES_JSON.
 */

import { createWriteStream } from "node:fs";
import { mkdir, rename, rm, stat } from "node:fs/promises";
import path from "node:path";
import process from "node:process";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import { fileURLToPath } from "node:url";
import { createGunzip } from "node:zlib";

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const CACHE = process.env.OBSIDIAN_ASAR_CACHE || path.join(REPO_ROOT, ".obsidian-cache");
const DOWNLOAD = process.env.OBSIDIAN_RELEASES_DOWNLOAD || "https://github.com/obsidianmd/obsidian-releases/releases/download";
const RELEASES_JSON =
	process.env.OBSIDIAN_RELEASES_JSON || "https://raw.githubusercontent.com/obsidianmd/obsidian-releases/master/desktop-releases.json";
const RELEASES_PAGE = "https://github.com/obsidianmd/obsidian-releases/releases";
const VERSION = /^\d+\.\d+\.\d+$/;
const USAGE = "Usage: node scripts/fetch-obsidian-asar.mjs <x.y.z|latest>";

class UsageError extends Error {}

const log = (message) => process.stderr.write(`${message}\n`);

async function latestVersion() {
	const response = await fetch(RELEASES_JSON);
	if (!response.ok) throw new Error(`Cannot read ${RELEASES_JSON}: HTTP ${response.status}`);
	const releases = await response.json();
	if (typeof releases.latestVersion !== "string" || !VERSION.test(releases.latestVersion)) {
		throw new Error(`No latestVersion in ${RELEASES_JSON}`);
	}
	log(`latest = ${releases.latestVersion} (needs installer >= ${releases.minimumVersion ?? "?"})`);
	return releases.latestVersion;
}

async function exists(file) {
	try {
		return (await stat(file)).size > 0;
	} catch {
		return false;
	}
}

async function download(version, target) {
	const url = `${DOWNLOAD}/v${version}/obsidian-${version}.asar.gz`;
	log(`downloading ${url}`);
	const response = await fetch(url);
	if (!response.ok || response.body === null) {
		throw new Error(
			`No public asar for Obsidian ${version} at ${url} (HTTP ${response.status}). ` +
				`Insider builds are not published on GitHub; pick a public version from ${RELEASES_PAGE}.`,
		);
	}
	const partial = `${target}.partial-${process.pid}`;
	try {
		await pipeline(Readable.fromWeb(response.body), createGunzip(), createWriteStream(partial));
		await rename(partial, target);
	} catch (error) {
		await rm(partial, { force: true });
		throw error;
	}
}

async function main(args) {
	if (args.length !== 1 || !(args[0] === "latest" || VERSION.test(args[0]))) throw new UsageError(USAGE);
	const version = args[0] === "latest" ? await latestVersion() : args[0];
	const target = path.join(CACHE, `obsidian-${version}.asar`);
	if (await exists(target)) {
		log(`cached: ${target}`);
	} else {
		await mkdir(CACHE, { recursive: true });
		await download(version, target);
	}
	process.stdout.write(`${target}\n`);
}

main(process.argv.slice(2)).catch((error) => {
	log(error instanceof Error ? error.message : String(error));
	process.exit(error instanceof UsageError ? 2 : 1);
});
