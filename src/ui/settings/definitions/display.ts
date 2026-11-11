/**
 * "Display" group (mockup v4.2): sentence icons (text, emoji or a one-line
 * image embed; a vault embed whose file is missing shows a warning, the value
 * is still saved) and the order of the example sentence lines.
 */

import type { SentencePart } from "../../../core/settings";
import { helpItem, type Item, type Row, type SettingsContext } from "../context";

type IconKey = "icons.ja" | "icons.romaji" | "icons.english" | "icons.native";

const ICONS: ReadonlyArray<[string, IconKey]> = [
	["Japanese icon", "icons.ja"],
	["Romaji icon", "icons.romaji"],
	["English icon", "icons.english"],
	["Native-language icon", "icons.native"],
];

const PART_LABELS: Record<SentencePart, string> = {
	ja: "Japanese",
	reading: "Reading",
	native: "Native language",
	en: "English",
	romaji: "Romaji",
};

/** `![[target|size]]` / `![[target#part]]`: the link path of a vault embed, else null. */
const VAULT_EMBED = /^!\[\[([^\]|#^]+)(?:[#^][^\]|]*)?(?:\|[^\]]*)?\]\]$/;

export function embedTarget(icon: string): string | null {
	return VAULT_EMBED.exec(icon.trim())?.[1]?.trim() ?? null;
}

/** One line only; surrounding spaces are dropped on save. */
export function validateIcon(value: string): string | void {
	if (/[\r\n]/.test(value)) return "Use one line only.";
}

/** The warning for an icon that embeds a vault file that cannot be found, else "". */
export function missingEmbedWarning(ctx: SettingsContext, icon: string): string {
	const target = embedTarget(icon);
	if (target === null || ctx.app.metadataCache.getFirstLinkpathDest(target, "") !== null) return "";
	return `“${target}” was not found in the vault.`;
}

function iconItem(ctx: SettingsContext, name: string, key: IconKey): Row {
	const desc = createFragment((f) => {
		f.appendText("Text, emoji or an image embed such as ");
		f.createEl("code", { text: "![[jp.svg|16]]" });
		f.appendText(".");
		const warning = f.createDiv({ cls: "mnb-settings-warning" });
		const show = (value: unknown): void => {
			const text = typeof value === "string" ? missingEmbedWarning(ctx, value) : "";
			warning.setText(text);
			warning.hidden = text === "";
		};
		show(ctx.settings().icons[iconField(key)]);
		ctx.onValueChange(key, show);
	});
	return { name, desc, control: { type: "text", key, validate: validateIcon } };
}

function iconField(key: IconKey): "ja" | "romaji" | "english" | "native" {
	return key.slice("icons.".length) as "ja" | "romaji" | "english" | "native";
}

async function moveLine(ctx: SettingsContext, from: number, to: number): Promise<void> {
	if (ctx.deps.readOnly()) return;
	const order = ctx.settings().sentenceOrder;
	const [moved] = order.splice(from, 1);
	if (moved !== undefined) order.splice(to, 0, moved);
	await ctx.save();
	ctx.refresh();
}

function sentenceOrder(ctx: SettingsContext): Item[] {
	return [
		helpItem("Sentence line order help", (el) => el.setText("Order of the lines added by the example sentence command. Drag to reorder.")),
		{
			type: "list",
			heading: "Sentence line order",
			onReorder: (from, to) => void moveLine(ctx, from, to),
			items: ctx.settings().sentenceOrder.map((part) => ({ name: PART_LABELS[part] })),
		},
		helpItem("Reading line icon", (el) => el.setText("The reading line always uses the icon あ.")),
	];
}

export function displayItems(ctx: SettingsContext): Item[] {
	return [
		{
			type: "group",
			heading: "Display",
			items: [
				{
					name: "Sentence icons",
					desc: "Show an icon in front of each example sentence line. Applies to new lines.",
					control: { type: "toggle", key: "icons.enabled" },
				},
				...ICONS.map(([name, key]) => iconItem(ctx, name, key)),
				helpItem("Icon help", (el) =>
					el.setText(
						"An image embed from your vault also works offline. An image link from the web is loaded every time the note is shown. If an embedded file is missing, the field shows a warning.",
					),
				),
			],
		},
		...sentenceOrder(ctx),
	];
}
