/**
 * `npm run vault:seed`: the screenshot vault's sample notes into the dev
 * vault test/Manabi-Test (test/manual/checklist.md setup). Run through
 * vite-node, like `npm run live:open`.
 */

import { seedDevVault } from "../test/live/seedVault";

seedDevVault(process.argv.slice(2)).catch((error: unknown) => {
	console.error(error instanceof Error ? error.message : String(error));
	process.exitCode = 1;
});
