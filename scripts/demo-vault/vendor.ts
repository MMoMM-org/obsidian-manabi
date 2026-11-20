/**
 * Third-party plugins the demo vault ships although the source vault lacks
 * them (scripts/README.md, "build-demo-vault"): a pinned GitHub release per
 * plugin, every file checked against its SHA-256. `npm run vendor` downloads
 * them into `vendor/` (gitignored); the build reads them from there and
 * checks the hashes again. Dev-only.
 */

import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

export interface Release {
	/** Plugin id, the folder below `.obsidian/plugins/`. */
	id: string;
	/** GitHub `owner/repo`. */
	repo: string;
	/** Release tag. */
	version: string;
	/** File → SHA-256 (hex). */
	files: Readonly<Record<string, string>>;
}

/** Checked 2026-11-19 (manabi-privat `scripts/vendor-plugins.ts`, same pins). */
export const RELEASES: readonly Release[] = [
	{
		id: "notebook-navigator",
		repo: "johansan/notebook-navigator",
		version: "3.5.1",
		files: {
			"main.js": "64de05f2f0cec9225979956f173a1443e3f041974b7d7845fd81bbf972a13f0c",
			"manifest.json": "a4e2b0358be831dec4e1d662b7bbbf76898328491648c9bbe93351d15de33cb0",
			"styles.css": "0ee78c84fb943cbc246b388464aaa49d7cf1ec8e469be0daa3b9dda8a38f416f",
			"languages.json": "9d840c56d62fe368450d2bd260f27434d4983a99b2d5dcf46e809f6dea979f23",
		},
	},
];

export const VENDOR_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../vendor");

/** Plugin id → file name → content. */
export type VendorPlugins = ReadonlyMap<string, ReadonlyMap<string, Uint8Array>>;

export function sha256(bytes: Uint8Array): string {
	return createHash("sha256").update(bytes).digest("hex");
}

/**
 * The release files below `dir/<id>/`; throws when one is missing or its hash
 * differs. Unchecked (`check: false`, synthetic fixtures only), it reads the
 * files that exist and compares no hash.
 */
export async function readVendor(dir = VENDOR_DIR, releases: readonly Release[] = RELEASES, check = true): Promise<VendorPlugins> {
	const out = new Map<string, Map<string, Uint8Array>>();
	for (const release of releases) {
		const files = new Map<string, Uint8Array>();
		for (const [name, hash] of Object.entries(release.files)) {
			const file = path.join(dir, release.id, name);
			let bytes: Uint8Array;
			try {
				bytes = new Uint8Array(await readFile(file));
			} catch {
				if (!check) continue;
				throw new Error(`${file} is missing: run npm run vendor`);
			}
			if (check && sha256(bytes) !== hash) throw new Error(`${file}: SHA-256 does not match ${release.id} ${release.version}; run npm run vendor`);
			files.set(name, bytes);
		}
		if (files.size === 0) continue;
		out.set(release.id, files);
	}
	return out;
}

/** Download URL of a release file. */
export function releaseUrl(release: Release, name: string): string {
	return `https://github.com/${release.repo}/releases/download/${release.version}/${name}`;
}
