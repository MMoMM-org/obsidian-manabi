/** Command-line helpers of the demo-vault scripts. Dev-only. */

import { execFileSync } from "node:child_process";
import path from "node:path";

/** The value of `--name <path>` resolved, `fallback` without the option; throws when the value is missing. */
export function pathOption(argv: readonly string[], name: string, fallback: string): string {
	const i = argv.indexOf(name);
	if (i === -1) return fallback;
	const value = argv[i + 1];
	if (value === undefined || value === "" || value.startsWith("--")) throw new Error(`${name} needs a path`);
	return path.resolve(value);
}

/**
 * The main checkout of the repository at `repo`, also from a git worktree
 * (the parent of `git rev-parse --git-common-dir`); `repo` when git cannot tell.
 */
export function mainCheckout(repo: string): string {
	try {
		const common = execFileSync("git", ["rev-parse", "--path-format=absolute", "--git-common-dir"], { cwd: repo, encoding: "utf8" }).trim();
		return path.basename(common) === ".git" ? path.dirname(common) : repo;
	} catch {
		return repo;
	}
}
