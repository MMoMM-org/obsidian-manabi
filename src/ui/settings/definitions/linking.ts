/**
 * "Linking" group (mockup states vlinker / vlinker-on): `linker.enabled = null`
 * means automatic, which is off while Virtual Linker is enabled; the user can
 * still turn links on and then sees the double-linking warning.
 */

import { VIRTUAL_LINKER_ID, isVirtualLinkerEnabled } from "../../../adapters/PluginShim";
import { nfc, nfcEquals } from "../../../core/text";
import { effectiveLinkerEnabled } from "../../../services/Linker";
import { FolderPickModal } from "../../suggest/FolderPickModal";
import { bannerItem, helpItem, type Item, type Row, type SettingsContext } from "../context";

/** Automatic links as the toggle shows them: the stored choice, or off while Virtual Linker is enabled. */
export function effectiveLinking(ctx: SettingsContext): boolean {
	return effectiveLinkerEnabled(ctx.settings().linker, ctx.deps.shim);
}

function bothLinkersOn(ctx: SettingsContext): boolean {
	return isVirtualLinkerEnabled(ctx.deps.shim) && ctx.settings().linker.enabled === true;
}

function linksDesc(ctx: SettingsContext): string {
	if (bothLinkersOn(ctx)) return "On. Virtual Linker is enabled too, so words may be linked twice.";
	if (isVirtualLinkerEnabled(ctx.deps.shim)) return "Off by default because Virtual Linker is enabled. You can turn it on.";
	return "Link words, forms and readings to their notes while reading.";
}

function doubleLinkingWarning(ctx: SettingsContext): Row {
	return bannerItem("Double linking", "warn", () => bothLinkersOn(ctx), (el) => {
		el.createEl("p", { text: "Both this plugin and the virtual linker plugin add links. Turn off linking in the virtual linker plugin, or turn the automatic links here off again." });
		if (!ctx.deps.shim.canOpenPluginSettings()) return;
		const open = el.createEl("button", { text: "Open virtual linker settings" });
		open.addEventListener("click", () => ctx.deps.shim.openPluginSettings(VIRTUAL_LINKER_ID));
	});
}

async function addExcluded(ctx: SettingsContext, path: string): Promise<void> {
	const list = ctx.settings().linker.excludedFolders;
	if (ctx.deps.readOnly() || list.some((p) => nfcEquals(p, path))) return;
	list.push(nfc(path));
	await ctx.save();
	ctx.refresh();
}

async function removeExcluded(ctx: SettingsContext, index: number): Promise<void> {
	if (ctx.deps.readOnly()) return;
	ctx.settings().linker.excludedFolders.splice(index, 1);
	await ctx.save();
	ctx.refresh();
}

function excludedFolders(ctx: SettingsContext): Item {
	return {
		type: "list",
		heading: "Excluded folders",
		emptyState: "No excluded folders.",
		addItem: {
			name: "Add folder",
			action: () => {
				if (!ctx.deps.readOnly()) new FolderPickModal(ctx.app, (path) => void addExcluded(ctx, path)).open();
			},
		},
		onDelete: (index) => void removeExcluded(ctx, index),
		items: ctx.settings().linker.excludedFolders.map((path) => ({ name: path })),
	};
}

export function linkingItems(ctx: SettingsContext): Item[] {
	return [
		{
			type: "group",
			heading: "Linking",
			items: [
				{ name: "Automatic links", desc: linksDesc(ctx), control: { type: "toggle", key: "linker.enabled" } },
				doubleLinkingWarning(ctx),
				// Always shown above the list (decision 2026-11-11 D3): exclusion works both ways.
				helpItem("Excluded folders help", (el) =>
					el.setText("Notes in excluded folders get no automatic links and are not linked to from other notes."),
				),
			],
		},
		excludedFolders(ctx),
	];
}
