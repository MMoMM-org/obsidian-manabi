/** The demo vault ZIP for the release page (scripts/demo-vault/package.ts). */

import { describe, expect, it } from "vitest";
import { DEMO_ZIP_FOLDER, PLUGIN_FILES, demoZipEntries } from "../../../scripts/demo-vault/package";

describe("demoZipEntries", () => {
	const tracked = [
		"manabi-demo/README.md",
		"manabi-demo/.gitignore",
		"manabi-demo/.obsidian/plugins/manabi/data.json",
		"manabi-demo/日本語の柱 - にほんごのはしら (Pillars of Japanese)/語彙 - ごい (Vocabulary)/食べる.md",
	];

	it("puts every tracked demo file under the vault folder, except the repository's .gitignore", () => {
		const entries = demoZipEntries(tracked, "build");
		expect(entries).toContainEqual({ from: "manabi-demo/README.md", to: `${DEMO_ZIP_FOLDER}/README.md` });
		expect(entries).toContainEqual({
			from: "manabi-demo/日本語の柱 - にほんごのはしら (Pillars of Japanese)/語彙 - ごい (Vocabulary)/食べる.md",
			to: `${DEMO_ZIP_FOLDER}/日本語の柱 - にほんごのはしら (Pillars of Japanese)/語彙 - ごい (Vocabulary)/食べる.md`,
		});
		expect(entries.some((e) => e.from === "manabi-demo/.gitignore")).toBe(false);
	});

	it("installs Manabi from the build next to the demo's data.json", () => {
		const entries = demoZipEntries(tracked, "build");
		for (const file of PLUGIN_FILES) expect(entries).toContainEqual({ from: `build/${file}`, to: `${DEMO_ZIP_FOLDER}/.obsidian/plugins/manabi/${file}` });
		expect(entries).toContainEqual({ from: "manabi-demo/.obsidian/plugins/manabi/data.json", to: `${DEMO_ZIP_FOLDER}/.obsidian/plugins/manabi/data.json` });
	});

	it("ignores files outside the demo vault and a tracked copy of Manabi's own files", () => {
		const entries = demoZipEntries(["README.md", "manabi-demo/.obsidian/plugins/manabi/main.js", ...tracked], "build");
		expect(entries.some((e) => e.from === "README.md")).toBe(false);
		expect(entries.filter((e) => e.to.endsWith("/plugins/manabi/main.js"))).toEqual([{ from: "build/main.js", to: `${DEMO_ZIP_FOLDER}/.obsidian/plugins/manabi/main.js` }]);
	});

	it("names the vault folder as in the documentation's screenshots", () => {
		expect(DEMO_ZIP_FOLDER).toBe("Manabi demo");
	});
});
