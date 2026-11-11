/** "Languages and translation" group (PRD AC-17.2, AC-17.3; mockup v4.2 states general / notranslate). */

import { nativeLanguageName } from "../../../kinds/shared";
import { TRANSLATE_PLUGIN_URL } from "../links";
import { NEW_NOTES_HINT, externalLink, helpItem, type Item, type Row, type SettingsContext } from "../context";

/** Common native languages; a stored code outside this list is kept as an extra option. */
const NATIVE_LANGUAGES = ["de", "fr", "es", "it", "nl", "pt", "sv", "da", "nb", "fi", "pl", "cs", "ru", "uk", "tr", "zh", "ko", "vi", "th", "id"];

function nativeOptions(current: string): Record<string, string> {
	const options: Record<string, string> = { "": "None" };
	for (const code of [...NATIVE_LANGUAGES, current]) if (code !== "") options[code] = nativeLanguageName(code);
	return options;
}

const SUGGESTIONS_HINT = "Applies to new notes.";

function translateMissing(ctx: SettingsContext): boolean {
	return !ctx.deps.translate.isAvailable();
}

function suggestionItem(ctx: SettingsContext, name: string, key: "translate.english" | "translate.native", what: string): Row {
	const desc = translateMissing(ctx)
		? "Available when Translate is installed and configured."
		: `Suggest ${what} through the Translate plugin. ${SUGGESTIONS_HINT}`;
	return { name, desc, control: { type: "toggle", key, disabled: () => translateMissing(ctx) } };
}

function installTranslateHelp(ctx: SettingsContext): Row {
	const item = helpItem("Translate plugin missing", (el) => {
		el.appendText("Install and configure the ");
		externalLink(el, "Translate plugin ↗", TRANSLATE_PLUGIN_URL);
		el.appendText(" (opens its community plugin page) to get suggestions.");
	});
	return { ...item, visible: () => translateMissing(ctx) };
}

export function languageItems(ctx: SettingsContext): Item[] {
	return [
		{
			type: "group",
			heading: "Languages and translation",
			items: [
				{
					name: "Native language",
					desc: NEW_NOTES_HINT,
					control: { type: "dropdown", key: "languages.native", options: nativeOptions(ctx.settings().languages.native) },
				},
				{ name: "English", desc: "Show English meaning fields.", control: { type: "toggle", key: "languages.english" } },
				{
					name: "Native description first",
					desc: `Use the native-language meaning as the note description when both exist. ${NEW_NOTES_HINT}`,
					control: { type: "toggle", key: "languages.preferNativeDescription" },
				},
				installTranslateHelp(ctx),
				suggestionItem(ctx, "English suggestions", "translate.english", "English meanings"),
				suggestionItem(ctx, "Native-language suggestions", "translate.native", "native-language meanings"),
			],
		},
	];
}
