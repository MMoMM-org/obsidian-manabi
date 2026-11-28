/**
 * `npm run docs:screenshots [-- --only <name>[,<name>…]]` (spec 004, ADR-1):
 * the user docs' pictures in real Obsidian on a copy of the demo vault named
 * "Manabi demo" (file times kept), written to docs/images/<name>.png; the
 * report and failed shots' diagnosis go to test/live/output/docs-shots/
 * (docs/live-testing.md, "Docs screenshots"). Exit code 1 when a shot
 * failed or Obsidian could not be launched. Run through vite-node.
 */

import path from "node:path";
import { fileURLToPath } from "node:url";
import { DOC_SHOTS } from "../test/live/docScenes";
import { driverStage, parseShotArgs, prepareDocWindow, runDocShots } from "../test/live/docShots";
import { Driver } from "../test/live/driver";
import { DEMO_VAULT_DIR, LIVE_OUTPUT_DIR, copyVault, launchObsidian, liveConfig } from "../test/live/harness";

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const IMAGES_DIR = path.join(REPO_ROOT, "docs", "images");
const REPORT_DIR = path.join(LIVE_OUTPUT_DIR, "docs-shots");

async function main(argv: readonly string[]): Promise<number> {
	// Before any launch: an unknown name fails at once.
	const { only } = parseShotArgs(argv, DOC_SHOTS.map((s) => s.name));
	if (!liveConfig.available) throw new Error(`Obsidian not found at ${liveConfig.bin}; set OBSIDIAN_BIN.`);
	const vault = await copyVault(DEMO_VAULT_DIR, { name: "Manabi demo", keepTimes: true });
	const session = await launchObsidian(vault);
	try {
		console.log(`[docs:screenshots] Obsidian ${session.appVersion}, ${only?.length ?? DOC_SHOTS.length} shot(s) into ${path.relative(REPO_ROOT, IMAGES_DIR)}`);
		const ui = new Driver(session);
		await prepareDocWindow(ui);
		const run = await runDocShots(driverStage(ui), DOC_SHOTS, { images: IMAGES_DIR, report: REPORT_DIR, obsidian: session.appVersion, log: (line) => console.log(line), only: only ?? undefined });
		console.log(run.summary());
		console.log(`[docs:screenshots] report: ${path.relative(REPO_ROOT, path.join(REPORT_DIR, "report.json"))}`);
		return run.failed() ? 1 : 0;
	} finally {
		await session.close();
	}
}

main(process.argv.slice(2)).then(
	(code) => {
		process.exitCode = code;
	},
	(error: unknown) => {
		console.error(error instanceof Error ? error.message : String(error));
		process.exitCode = 1;
	},
);
