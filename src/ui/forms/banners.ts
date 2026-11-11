/**
 * Form banners (mockups/index.html: duplicate, template error, write failed,
 * index loading, conflict, handsoff, type change): a message with buttons,
 * rebuilt only when its content changes so focus on a banner button survives
 * unrelated refreshes. One delegated click listener per list, registered on
 * the owner, runs the action of the banner currently shown.
 */

import type { Component } from "obsidian";
import { elementOf } from "./input-guard";

export type BannerTone = "info" | "warning" | "error";

export interface BannerButton {
	label: string;
	/** `warning` = mod-warning button (Create anyway, Overwrite). */
	style?: "warning";
	run: () => void;
}

export interface Banner {
	tone: BannerTone;
	message: string;
	buttons?: BannerButton[];
}

function signature(banners: readonly Banner[]): string {
	return JSON.stringify(banners.map((b) => [b.tone, b.message, b.buttons?.map((x) => x.label)]));
}

/** Builds one banner; `data-action` = "<banner>:b:<index>" for the delegated listener. */
export function renderBanner(parent: HTMLElement, banner: Banner, at = 0): void {
	const el = parent.createDiv({ cls: `mnb-banner mod-${banner.tone}`, attr: { role: banner.tone === "info" ? "status" : "alert" } });
	el.createEl("p", { text: banner.message });
	(banner.buttons ?? []).forEach((b, i) => {
		const cls = `mnb-target${b.style === "warning" ? " mod-warning" : ""}`;
		el.createEl("button", { text: b.label, cls, attr: { type: "button", "data-action": `${at}:b:${i}` } });
	});
}

export class BannerList {
	private shown: readonly Banner[] = [];
	private key = "";

	constructor(
		private readonly el: HTMLElement,
		owner: Component,
	) {
		owner.registerDomEvent(el, "click", (e) => this.onClick(e));
	}

	/** Shows `banners`; the DOM is rebuilt only when their content changed, actions always follow the latest list. */
	render(banners: readonly Banner[]): void {
		this.shown = banners;
		const key = signature(banners);
		if (key === this.key) return;
		this.key = key;
		this.el.empty();
		banners.forEach((banner, i) => renderBanner(this.el, banner, i));
	}

	private onClick(e: MouseEvent): void {
		const action = elementOf(e.target)?.closest<HTMLElement>("[data-action]")?.dataset.action;
		if (action === undefined) return;
		const [at, , index] = action.split(":");
		const target = this.shown[Number(at)]?.buttons?.[Number(index)];
		if (target === undefined) return;
		e.preventDefault();
		target.run();
	}
}
