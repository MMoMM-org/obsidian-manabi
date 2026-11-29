/**
 * `npm run demo:package`: writes `build/manabi-demo.zip`, the demo vault with
 * Manabi from `build/` installed (scripts/demo-vault/package.ts). The release
 * runs it after `npm run build` and attaches the ZIP to the GitHub release.
 * Needs `git` and `python3` (its zipfile module).
 */

import { execFileSync } from "node:child_process";
import { copyFile, mkdir, mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { DEMO_ZIP_FOLDER, demoZipEntries } from "./demo-vault/package";

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const ZIP = path.join(REPO, "build", "manabi-demo.zip");

async function main(): Promise<void> {
	const tracked = execFileSync("git", ["ls-files", "-z", "manabi-demo"], { cwd: REPO, encoding: "utf8" }).split("\0").filter((p) => p !== "");
	const stage = await mkdtemp(path.join(tmpdir(), "manabi-demo-zip-"));
	try {
		for (const { from, to } of demoZipEntries(tracked, "build")) {
			const target = path.join(stage, to);
			await mkdir(path.dirname(target), { recursive: true });
			await copyFile(path.join(REPO, from), target);
		}
		await rm(ZIP, { force: true });
		execFileSync("python3", ["-m", "zipfile", "-c", ZIP, DEMO_ZIP_FOLDER], { cwd: stage });
		console.log(`[demo:package] ${path.relative(REPO, ZIP)}`);
	} finally {
		await rm(stage, { recursive: true, force: true });
	}
}

main().catch((e: unknown) => {
	console.error(`[demo:package] ${e instanceof Error ? e.message : String(e)}`);
	process.exit(1);
});
