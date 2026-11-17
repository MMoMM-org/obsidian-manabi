/**
 * Fail-closed file access below a root (the source vault): a relative path
 * without `..`, absolute or empty segments, no symbolic link on any segment
 * (the root itself included), and a real path that is the root's real path
 * plus the relative path. Used for every allowlisted config file and every
 * copied file, so a symlink cannot widen the allowlist. Dev-only.
 */

import { lstat, realpath } from "node:fs/promises";
import path from "node:path";

/** True for a `/`-separated relative path with no empty, `.` or `..` segment. */
export function isPlainRelative(rel: string): boolean {
	return rel !== "" && !rel.startsWith("/") && !/^[A-Za-z]:/.test(rel) && rel.split("/").every((s) => s !== "" && s !== "." && s !== ".." && !s.includes("\\"));
}

async function lstatOrNull(p: string): Promise<Awaited<ReturnType<typeof lstat>> | null> {
	try {
		return await lstat(p);
	} catch (e) {
		if ((e as NodeJS.ErrnoException).code === "ENOENT") return null;
		throw e;
	}
}

/**
 * The absolute path of `rel` below `root` when it is a regular file reached
 * without symlinks; null when it (or a segment) does not exist. Throws on a
 * symlink, a non-file, an unsafe `rel` or a real path outside `root`.
 */
export async function plainFile(root: string, rel: string): Promise<string | null> {
	if (!isPlainRelative(rel)) throw new Error(`Refusing unsafe path “${rel}”`);
	const rootStat = await lstat(root);
	if (rootStat.isSymbolicLink()) throw new Error(`Refusing ${root}: it is a symbolic link`);
	const segments = rel.split("/");
	let current = root;
	for (let i = 0; i < segments.length; i++) {
		current = path.join(current, segments[i] ?? "");
		const stat = await lstatOrNull(current);
		if (stat === null) return null;
		if (stat.isSymbolicLink()) throw new Error(`Refusing ${rel}: ${segments.slice(0, i + 1).join("/")} is a symbolic link`);
		if (i < segments.length - 1 ? !stat.isDirectory() : !stat.isFile()) throw new Error(`Refusing ${rel}: not a ${i < segments.length - 1 ? "folder" : "file"}`);
	}
	const expected = path.join(await realpath(root), ...segments);
	if ((await realpath(current)) !== expected) throw new Error(`Refusing ${rel}: its real path is outside ${root}`);
	return current;
}
