/**
 * `npm run vendor`: downloads the pinned third-party plugin releases the demo
 * vault ships (scripts/demo-vault/vendor.ts) into `vendor/` (gitignored).
 * A file whose SHA-256 differs from the pin is not saved.
 *
 *   npm run vendor
 */

import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { RELEASES, VENDOR_DIR, releaseUrl, sha256, type Release } from "./demo-vault/vendor";

async function isCurrent(file: string, hash: string): Promise<boolean> {
	try {
		return sha256(await readFile(file)) === hash;
	} catch {
		return false;
	}
}

async function fetchRelease(release: Release): Promise<void> {
	const dir = path.join(VENDOR_DIR, release.id);
	await mkdir(dir, { recursive: true });
	for (const [name, hash] of Object.entries(release.files)) {
		const file = path.join(dir, name);
		if (await isCurrent(file, hash)) continue;
		const url = releaseUrl(release, name);
		const response = await fetch(url);
		if (!response.ok) throw new Error(`${url}: HTTP ${response.status}`);
		const bytes = new Uint8Array(await response.arrayBuffer());
		if (sha256(bytes) !== hash) throw new Error(`${url}: SHA-256 does not match the pinned one; not saved`);
		await writeFile(file, bytes);
	}
	console.log(`[vendor] ${release.id} ${release.version} → ${path.relative(process.cwd(), dir)}`);
}

async function main(): Promise<void> {
	for (const release of RELEASES) await fetchRelease(release);
}

main().catch((error: unknown) => {
	console.error(error instanceof Error ? error.message : String(error));
	process.exitCode = 1;
});
