/**
 * Theme checks of the screenshot run (plan T7.3): `app.changeTheme` loads
 * the theme's CSS asynchronously, and a late switch back (the previous
 * capture's reset to light) can land after a dark switch. A capture is
 * taken only when the window shows the theme by body class and by the
 * luminance of its background, stable over two probes in a row.
 */

import type { Theme } from "./mockups";

/** What the page reports (themeProbeSnippet in page.ts). */
export interface ThemeProbe {
	/** `body.theme-dark`. */
	dark: boolean;
	/** `body.theme-light`. */
	light: boolean;
	/** Computed background colour of the first opaque of `.workspace`, the settings dialog, body; "" when none is. */
	background: string;
}

export const THEME_WAIT = { timeoutMs: 3_000, intervalMs: 150, stableProbes: 2 } as const;

export interface Rgba {
	r: number;
	g: number;
	b: number;
	a: number;
}

const RGB = /^rgba?\(\s*([\d.]+)[\s,]+([\d.]+)[\s,]+([\d.]+)(?:[\s,/]+([\d.]+))?\s*\)$/;

/** `rgb(…)` / `rgba(…)` as `getComputedStyle` reports colours; null for anything else. */
export function parseRgb(css: string): Rgba | null {
	const m = RGB.exec(css.trim());
	if (m === null) return null;
	return { r: Number(m[1]), g: Number(m[2]), b: Number(m[3]), a: m[4] === undefined ? 1 : Number(m[4]) };
}

const channel = (value: number): number => {
	const c = value / 255;
	return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
};

/** WCAG relative luminance, 0 (black) to 1 (white). */
export function luminance({ r, g, b }: { r: number; g: number; b: number }): number {
	return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
}

/** Why the probe does not show `theme`, or null when it does. Without a readable background the class decides alone. */
export function themeMismatch(probe: ThemeProbe, theme: Theme): string | null {
	const dark = theme === "dark";
	if (probe.dark !== dark || probe.light === dark) return `body class is ${[probe.dark && "theme-dark", probe.light && "theme-light"].filter(Boolean).join(" + ") || "neither theme-dark nor theme-light"}, want theme-${theme}`;
	const rgb = parseRgb(probe.background);
	if (rgb === null || rgb.a === 0) return null;
	const isDark = luminance(rgb) < 0.5;
	return isDark === dark ? null : `background ${probe.background} is ${isDark ? "dark" : "light"}, want ${theme}`;
}

export interface ThemeWait {
	/** Matching probes in a row. */
	streak: number;
	matchedOnce: boolean;
	reapplied: boolean;
}

export type ThemeAction = "done" | "wait" | "reapply" | "fail";

/**
 * One step of the theme wait after a probe at `elapsedMs`: done after
 * enough matches in a row; one re-apply when the theme flipped back after
 * matching, or never matched by half the budget; fail when the budget is spent.
 */
export function nextThemeStep(state: ThemeWait, matched: boolean, elapsedMs: number): { action: ThemeAction; state: ThemeWait } {
	if (matched) {
		const next = { ...state, streak: state.streak + 1, matchedOnce: true };
		return { action: next.streak >= THEME_WAIT.stableProbes ? "done" : elapsedMs >= THEME_WAIT.timeoutMs ? "fail" : "wait", state: next };
	}
	const next = { ...state, streak: 0 };
	if (elapsedMs >= THEME_WAIT.timeoutMs) return { action: "fail", state: next };
	if (!state.reapplied && (state.matchedOnce || elapsedMs >= THEME_WAIT.timeoutMs / 2)) return { action: "reapply", state: { ...next, reapplied: true } };
	return { action: "wait", state: next };
}
