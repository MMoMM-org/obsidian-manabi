/**
 * `npm run demo:build`: builds the committed demo vault `manabi-demo/` from
 * the notes tagged `manabi/demo` in the private vault mirror (read-only).
 * Run through vite-node, like `npm run vault:seed`. See scripts/README.md.
 *
 *   npm run demo:build [-- --vault <private vault> --out <dir> --vendor <dir>]
 *
 * `--vendor` (for the golden fixture) reads plugin releases from another
 * folder without checking them against the pins; the default `vendor/` is
 * always checked.
 */

import path from "node:path";
import { fileURLToPath } from "node:url";
import { buildDemoVault, readSourceVault, writeVault } from "./demo-vault/build";
import { mainCheckout, pathOption } from "./demo-vault/cli";
import { RELEASES, VENDOR_DIR, readVendor } from "./demo-vault/vendor";

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
/** Next to the main checkout, also when this runs in a git worktree. */
const DEFAULT_SOURCE = path.resolve(mainCheckout(REPO), "../manabi-privat/vault");
const DEFAULT_TARGET = path.join(REPO, "manabi-demo");

async function main(argv: readonly string[]): Promise<void> {
	const source = pathOption(argv, "--vault", DEFAULT_SOURCE);
	const target = pathOption(argv, "--out", DEFAULT_TARGET);
	const vendorDir = pathOption(argv, "--vendor", VENDOR_DIR);
	const checked = vendorDir === VENDOR_DIR;
	if (!checked) console.warn(`[demo:build] ${vendorDir}: plugin releases not checked against the pins`);
	const result = buildDemoVault({ ...(await readSourceVault(source)), vendor: await readVendor(vendorDir, RELEASES, checked) });
	await writeVault(target, result.files, source, result.copies, result.assets);
	console.log(`[demo:build] ${target}: ${result.files.size + result.assets.size} files written, ${result.copies.length} copied`);
	console.log(`notes per Manabi kind: ${Object.entries(result.kinds).map(([k, n]) => `${k} ${n}`).join(", ")}`);
	for (const line of result.counts.lines()) console.log(`  ${line}`);
	console.log(`shipped: ${result.components.map((c) => `${c.id} ${c.version}`).join(", ") || "nothing"}`);
	for (const line of result.skipped) console.log(`  not shipped: ${line}`);
	console.log("settings adapted:");
	for (const line of result.changes) console.log(`  ${line}`);
}

main(process.argv.slice(2)).catch((error: unknown) => {
	console.error(error instanceof Error ? error.message : String(error));
	process.exitCode = 1;
});
