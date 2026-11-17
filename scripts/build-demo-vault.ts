/**
 * `npm run demo:build`: builds the committed demo vault `manabi-demo/` from
 * the notes tagged `kinko/demo` in the private vault mirror (read-only).
 * Run through vite-node, like `npm run vault:seed`. See scripts/README.md.
 *
 *   npm run demo:build [-- --vault <private vault> --out <dir>]
 */

import path from "node:path";
import { fileURLToPath } from "node:url";
import { buildDemoVault, readSourceVault, writeVault } from "./demo-vault/build";

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const DEFAULT_SOURCE = path.resolve(REPO, "../manabi-privat/vault");
const DEFAULT_TARGET = path.join(REPO, "manabi-demo");

function option(argv: readonly string[], name: string, fallback: string): string {
	const i = argv.indexOf(name);
	if (i === -1) return fallback;
	const value = argv[i + 1];
	if (value === undefined || value.startsWith("--")) throw new Error(`${name} needs a path`);
	return path.resolve(value);
}

async function main(argv: readonly string[]): Promise<void> {
	const source = option(argv, "--vault", DEFAULT_SOURCE);
	const target = option(argv, "--out", DEFAULT_TARGET);
	const result = buildDemoVault(await readSourceVault(source));
	await writeVault(target, result.files, source, result.copies);
	console.log(`[demo:build] ${target}: ${result.files.size} files written, ${result.copies.length} copied`);
	console.log(`notes per kind: ${Object.entries(result.kinds).map(([k, n]) => `${k} ${n}`).join(", ")}`);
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
