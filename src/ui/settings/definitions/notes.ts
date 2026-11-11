/** "Notes" group (mockup v4.2): tag root, open behaviour, copied book properties, template notices, ribbon. */

import { validateTagRoot } from "../../../core/schema";
import { RELOAD_HINT, type Item } from "../context";

const TAG_ROOT_ERRORS = {
	empty: "Enter a tag root.",
	whitespace: "The tag root must not contain spaces.",
	hash: "Leave out the #.",
	slash: "The tag root is one tag segment without /.",
} as const;

function checkTagRoot(value: string): string | void {
	const result = validateTagRoot(value);
	if (!result.ok) return TAG_ROOT_ERRORS[result.reason];
}

/** `copyBookProperties` is edited as one comma-separated text. */
export function parsePrefixes(text: string): string[] {
	return text
		.split(",")
		.map((p) => p.trim())
		.filter((p) => p !== "");
}

export function noteItems(): Item[] {
	return [
		{
			type: "group",
			heading: "Notes",
			items: [
				{
					name: "Tag root",
					desc: `All Manabi tags start with this. Existing notes keep their old root if you change it. ${RELOAD_HINT}`,
					control: { type: "text", key: "tagRoot", placeholder: "manabi", validate: checkTagRoot },
				},
				{
					name: "Open after create",
					desc: "Where a new note opens.",
					control: { type: "dropdown", key: "openAfterCreate", options: { tab: "New tab", split: "Split view", none: "Do not open" } },
				},
				{
					name: "Copy book properties",
					desc: "New chapters and exercises get the book's properties whose names start with these, for example the banner. Separate with commas.",
					control: { type: "text", key: "copyBookProperties", placeholder: "banner, icon" },
				},
				{
					name: "Template update notices",
					desc: "Show a notice when Manabi brings a newer version of a bundled template.",
					control: { type: "toggle", key: "templateNotices" },
				},
				{ name: "Ribbon icon", desc: "Show the ribbon icon that opens the type picker.", control: { type: "toggle", key: "ribbon" } },
			],
		},
	];
}
