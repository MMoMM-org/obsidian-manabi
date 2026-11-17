/**
 * `npm run demo:check-links`: checks the external http(s) links of the demo
 * vault's notes and prints the dead and redirected ones per note. Reports
 * only; always exits 0 unless the vault cannot be read. See scripts/README.md.
 *
 *   npm run demo:check-links [-- --vault <dir>]
 */

import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { checkAll, externalLinks, reportLines, type Fetch } from "./demo-vault/links";

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

async function notes(root: string, rel = ""): Promise<string[]> {
	const out: string[] = [];
	for (const entry of await readdir(path.join(root, rel), { withFileTypes: true })) {
		const child = rel === "" ? entry.name : `${rel}/${entry.name}`;
		if (entry.isDirectory() && !entry.name.startsWith(".")) out.push(...(await notes(root, child)));
		else if (entry.isFile() && entry.name.endsWith(".md")) out.push(child);
	}
	return out;
}

async function main(argv: readonly string[]): Promise<void> {
	const i = argv.indexOf("--vault");
	const vault = i === -1 ? path.join(REPO, "manabi-demo") : path.resolve(argv[i + 1] ?? ".");
	const links = new Map<string, string[]>();
	for (const note of await notes(vault)) links.set(note, externalLinks(await readFile(path.join(vault, note), "utf8")));
	const results = await checkAll([...links.values()].flat(), fetch as unknown as Fetch);
	for (const line of reportLines(links, results)) console.log(line);
}

main(process.argv.slice(2)).catch((error: unknown) => {
	console.error(error instanceof Error ? error.message : String(error));
	process.exitCode = 1;
});
