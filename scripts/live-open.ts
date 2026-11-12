/**
 * `npm run live:open`: a throw-away Obsidian with the built plugin for
 * inspecting by hand (docs/live-testing.md, "Inspect by hand"). Run through
 * vite-node, which resolves the live harness's TypeScript like vitest does.
 */

import { openForInspection } from "../test/live/openSession";

openForInspection(process.argv.slice(2)).catch((error: unknown) => {
	console.error(error instanceof Error ? error.message : String(error));
	process.exitCode = 1;
});
