/**
 * "Linking" page (spec 005 ADR-5, mockup states linking-page / -off / -vlinker;
 * spec 001 states vlinker / vlinker-on): `linker.enabled = null` means
 * automatic, which is off while Virtual Linker is enabled; the user can still
 * turn links on and then sees the double-linking warning. The main page keeps
 * one entry whose value tells whether links are on. Target order, numbered
 * targets and the word type colours (spec 006, mockup states
 * linking-page-word-types*) only matter while links are on and are disabled
 * otherwise.
 */

import { debounce } from "obsidian";
import { VIRTUAL_LINKER_ID, isVirtualLinkerEnabled } from "../../../adapters/PluginShim";
import { nfc, nfcEquals } from "../../../core/text";
import type { LinkKind } from "../../../core/linker/trie";
import { WORD_TYPES, type WordType } from "../../../core/linker/wordType";
import { effectiveLinkerEnabled } from "../../../services/Linker";
import { FolderPickModal } from "../../suggest/FolderPickModal";
import { bannerItem, helpItem, type Item, type Row, type SettingsContext } from "../context";
import { cssColourToHex } from "../cssColour";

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

const KIND_LABELS: Record<LinkKind, string> = { vocab: "Vocab", grammar: "Grammar", kanji: "Kanji" };

/** The page entry's value (spec 005 AC-4.2): "Off — Virtual Linker" only while Virtual Linker turned links off. */
function linkingState(ctx: SettingsContext): string {
	if (effectiveLinking(ctx)) return "On";
	return ctx.settings().linker.enabled === null && isVirtualLinkerEnabled(ctx.deps.shim) ? "Off — Virtual Linker" : "Off";
}

async function moveKind(ctx: SettingsContext, from: number, to: number): Promise<void> {
	if (ctx.deps.readOnly() || !effectiveLinking(ctx)) return;
	const order = ctx.settings().linker.kindOrder;
	const [moved] = order.splice(from, 1);
	if (moved !== undefined) order.splice(to, 0, moved);
	await ctx.save();
	ctx.refresh();
}

/** Lists have no disabled state: while links are off the list loses its drag handles and is dimmed. */
function targetOrder(ctx: SettingsContext): Item[] {
	const on = effectiveLinking(ctx);
	return [
		helpItem("Target order help", (el) =>
			el.setText("Which note a word with several targets opens first. A note whose title is the word always comes first. Drag to reorder."),
		),
		{
			type: "list",
			heading: "Target order",
			...(on ? { onReorder: (from: number, to: number) => void moveKind(ctx, from, to) } : { cls: "mnb-settings-disabled" }),
			items: ctx.settings().linker.kindOrder.map((kind) => ({ name: KIND_LABELS[kind], searchable: false })),
		},
	];
}

const WORD_TYPE_ROWS: Record<WordType, { name: string; theme: string }> = {
	verb: { name: "Verbs", theme: "blue" },
	noun: { name: "Nouns", theme: "orange" },
	adjective: { name: "Adjectives", theme: "purple" },
	adverb: { name: "Adverbs", theme: "cyan" },
};

/** Code, not UI text: the per-note opt-out class (styles.css `.manabi-plain`) and the property that sets it. */
const PLAIN_CSS_CLASS = "manabi-plain";
const CSS_CLASSES_PROPERTY = "cssclasses";

const colourKey = (type: WordType): string => `linker.wordTypes.${type}.color`;

/**
 * Quiet time after the last colour picker onChange before the colour is saved;
 * reset cancels a pending save. Obsidian's ColorComponent calls onChange on
 * `change`, once per pick, and on `setValue` (both observed live, Obsidian
 * 1.15.0); the delay stays so a picker that reported every `input` would
 * still save once.
 */
export const COLOUR_SAVE_DELAY_MS = 400;

/**
 * Animation frames (about a second) to wait for Obsidian to attach a rendered
 * row before the theme colour is given up; Obsidian 1.15 may attach a row
 * several frames after rendering it (live run).
 */
export const THEME_COLOUR_FRAMES = 60;

/** Legend spans use the links' CSS (scoped to `.mnb-word-type-legend`), so they show the effective colours (SDD-10). */
function wordTypesToggle(ctx: SettingsContext): Row {
	const desc = createFragment((f) => {
		f.appendText("Colour linked words by the word type of their vocab note.");
		const legend = f.createDiv({ cls: "mnb-word-type-legend" });
		WORD_TYPES.forEach((type, index) => {
			if (index > 0) legend.appendText(" · ");
			const span = legend.createSpan({ text: type, attr: { "data-mnb-word-type": type } });
			const show = (colour: unknown): void => span.setCssProps({ "--mnb-word-type-color": typeof colour === "string" ? colour : "" });
			show(ctx.settings().linker.wordTypes[type].color);
			ctx.onValueChange(colourKey(type), show);
		});
	});
	return {
		name: "Word type colours",
		desc,
		control: { type: "toggle", key: "linker.wordTypes.enabled", disabled: () => !effectiveLinking(ctx) },
	};
}

/**
 * The theme colour of a type as `#rrggbb`: a hidden span styled like a legend
 * entry without a custom colour, read through `getComputedStyle`; null while
 * the row is not in the document (Obsidian renders rows before attaching
 * them) or the value cannot be read.
 */
function themeColourReader(parent: HTMLElement, type: WordType): () => string | null {
	const probe = parent.createSpan({ cls: "mnb-word-type-legend", attr: { hidden: true } }).createSpan({ attr: { "data-mnb-word-type": type } });
	return () => cssColourToHex(probe.win.getComputedStyle(probe).color);
}

/**
 * Calls `show` now and on each following animation frame of `win` until it
 * reports a shown value, at most `THEME_COLOUR_FRAMES` times more, so a row
 * that is never attached stops by itself. Returns a cancel for a row torn down earlier.
 */
function retryEachFrame(win: Window, show: () => boolean): () => void {
	let frame = 0;
	const attempt = (framesLeft: number): void => {
		if (show() || framesLeft <= 0) return;
		frame = win.requestAnimationFrame(() => attempt(framesLeft - 1));
	};
	attempt(THEME_COLOUR_FRAMES);
	return () => win.cancelAnimationFrame(frame);
}

/**
 * One row per type with toggle, colour picker and reset, as in the mockup: the
 * declarative API allows one control per row, so the row is a render item that
 * saves through the tab's control path, once per pick (debounced). A null colour shows the theme colour
 * without saving it; reset writes null (SDD Implementation Gotchas "Colour control").
 */
function wordTypeRow(ctx: SettingsContext, type: WordType): Row {
	const { name, theme } = WORD_TYPE_ROWS[type];
	const desc = `Theme colour (${theme}), toned for contrast.`;
	return {
		name,
		desc,
		render: (setting) => {
			const wordTypes = ctx.settings().linker.wordTypes;
			setting.setName(name).setDesc(desc);
			const themeColour = themeColourReader(setting.controlEl, type);
			let stopThemeColour = (): void => {};
			setting.addToggle((toggle) =>
				toggle.setValue(wordTypes[type].enabled).onChange((on) => void ctx.setControlValue(`linker.wordTypes.${type}.enabled`, on)),
			);
			setting.addColorPicker((picker) => {
				// Obsidian's setValue fires onChange too (observed live, 1.15.0): a shown colour is not a pick.
				let showing = false;
				/** True once a value is shown: the stored colour, else the theme colour once it can be read. */
				const show = (): boolean => {
					const hex = ctx.settings().linker.wordTypes[type].color ?? themeColour();
					if (hex === null) return false;
					showing = true;
					try {
						picker.setValue(hex);
					} finally {
						showing = false;
					}
					return true;
				};
				// Obsidian calls onChange once per pick on `change` (observed live, 1.15.0); the debounce is a guard.
				const save = debounce((hex: string) => void ctx.setControlValue(colourKey(type), hex), COLOUR_SAVE_DELAY_MS, true);
				const reset = async (): Promise<void> => {
					save.cancel();
					await ctx.setControlValue(colourKey(type), null);
					show();
				};
				// Obsidian attaches the row only after render: read the theme colour again each frame until it is in the document.
				stopThemeColour = retryEachFrame(setting.settingEl.win, show);
				picker.onChange((hex) => {
					if (!showing) save(hex);
				});
				setting.addExtraButton((button) => button.setIcon("rotate-ccw").setTooltip("Restore default").onClick(() => void reset()));
			});
			// ColorComponent's input is not in the public typings: name it through the row's DOM.
			setting.controlEl.querySelector("input[type=color]")?.setAttr("aria-label", `${name} colour`);
			setting.setDisabled(ctx.deps.readOnly() || !effectiveLinking(ctx) || !wordTypes.enabled);
			return () => stopThemeColour();
		},
	};
}

/** Spec 006 SDD-10, SDD-12: below Numbered targets; the whole section is disabled while links are off. */
function wordTypeColours(ctx: SettingsContext): Item {
	return {
		type: "group",
		heading: "Word type colours",
		...(effectiveLinking(ctx) ? {} : { cls: "mnb-settings-disabled" }),
		items: [
			wordTypesToggle(ctx),
			...WORD_TYPES.map((type) => wordTypeRow(ctx, type)),
			helpItem("Word type colours tip", (el) => {
				el.appendText("Tip: add ");
				el.createEl("code", { text: PLAIN_CSS_CLASS });
				el.appendText(" to a note's ");
				el.createEl("code", { text: CSS_CLASSES_PROPERTY });
				el.appendText(" to turn colours off there.");
			}),
		],
	};
}

export function linkingItems(ctx: SettingsContext): Item[] {
	return [
		{
			type: "page",
			name: "Linking",
			desc: "Automatic links, excluded folders, target order, numbered targets and word type colours.",
			displayValue: () => linkingState(ctx),
			items: [
				{ name: "Automatic links", desc: linksDesc(ctx), control: { type: "toggle", key: "linker.enabled" } },
				doubleLinkingWarning(ctx),
				// Always shown above the list (decision 2026-11-11 D3): exclusion works both ways.
				helpItem("Excluded folders help", (el) =>
					el.setText("Notes in excluded folders get no automatic links and are not linked to from other notes."),
				),
				excludedFolders(ctx),
				...targetOrder(ctx),
				{
					name: "Numbered targets",
					desc: "Show numbers after words with several targets, like さん[1|2], so every target is one click away.",
					control: { type: "toggle", key: "linker.numberedTargets", disabled: () => !effectiveLinking(ctx) },
				},
				wordTypeColours(ctx),
			],
		},
	];
}
