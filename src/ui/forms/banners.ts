/**
 * Form banners (mockups/index.html: duplicate, template error, write failed,
 * index loading, conflict, handsoff, type change): a message with buttons,
 * rebuilt only when its content changes so focus on a banner button survives
 * unrelated refreshes.
 */

export type BannerTone = "info" | "warning" | "error";

export interface BannerButton {
	label: string;
	/** `warning` = mod-warning button (Create anyway, Overwrite). */
	style?: "warning";
	run: () => void;
}

export interface BannerLink {
	text: string;
	run: () => void;
}

export interface Banner {
	tone: BannerTone;
	message: string;
	buttons?: BannerButton[];
	/** E.g. leftover files after a partial rollback. */
	links?: BannerLink[];
}

function signature(banners: readonly Banner[]): string {
	return JSON.stringify(banners.map((b) => [b.tone, b.message, b.buttons?.map((x) => x.label), b.links?.map((l) => l.text)]));
}

function renderBanner(parent: HTMLElement, banner: Banner): void {
	const el = parent.createDiv({ cls: `mnb-banner mod-${banner.tone}`, attr: { role: banner.tone === "info" ? "status" : "alert" } });
	el.createEl("p", { text: banner.message });
	if (banner.links && banner.links.length > 0) {
		const list = el.createEl("ul", { cls: "mnb-banner-links" });
		for (const link of banner.links) {
			const a = list.createEl("li").createEl("a", { text: link.text, href: "#" });
			a.addEventListener("click", (e) => {
				e.preventDefault();
				link.run();
			});
		}
	}
	for (const b of banner.buttons ?? []) {
		const button = el.createEl("button", { text: b.label, cls: `mnb-target${b.style === "warning" ? " mod-warning" : ""}`, attr: { type: "button" } });
		button.addEventListener("click", () => b.run());
	}
}

/** Keeps `el` showing `banners`; returns whether it was rebuilt. */
export function renderBanners(el: HTMLElement, banners: readonly Banner[]): boolean {
	const key = signature(banners);
	if (el.dataset.signature === key) return false;
	el.dataset.signature = key;
	el.empty();
	for (const banner of banners) renderBanner(el, banner);
	return true;
}

/**
 * Leftovers of a partial rollback, each with an Open link. T5.2 replaces this
 * with the RollbackReport modal; callers use only this function.
 */
export function rollbackBanner(message: string, leftovers: readonly string[], open: (path: string) => void): Banner {
	return {
		tone: "error",
		message: `${message} These files could not be removed:`,
		links: leftovers.map((path) => ({ text: path, run: () => open(path) })),
	};
}
