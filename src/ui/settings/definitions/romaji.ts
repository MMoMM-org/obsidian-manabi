/** "Romaji" group; kana assist uses wanakana IME mode, so ん before a vowel is typed `nn` (decision 2026-11-08). */

import type { Item } from "../context";

export function romajiItems(): Item[] {
	return [
		{
			type: "group",
			heading: "Romaji",
			items: [
				{ name: "Generate romaji", desc: "Existing romaji is always kept.", control: { type: "toggle", key: "romaji.enabled" } },
				{
					name: "Style",
					desc: "Doubled vowels (toukyou) or macrons (tōkyō).",
					control: { type: "dropdown", key: "romaji.style", options: { doubled: "Doubled vowels", macron: "Macrons" } },
				},
				{
					name: "Romaji-to-kana typing help",
					desc: "In reading fields, romaji you type becomes kana. Type ん before a vowel as nn (kinnenn → きんえん).",
					control: { type: "toggle", key: "romaji.kanaAssist" },
				},
			],
		},
	];
}
