/**
 * Obsidian's DOM helpers (`createEl`, `createDiv`, `setText`, `addClass`, …).
 * `installDomHelpers()` puts them on `HTMLElement.prototype` and defines
 * `activeDocument` / `activeWindow` like Obsidian does globally (called from
 * `test/setup/dom.ts`); `augmentEl()` mounts them on a single element.
 */

export interface DomElementInfo {
	cls?: string | string[];
	text?: string | DocumentFragment;
	attr?: Record<string, string | number | boolean | null>;
	title?: string;
	type?: string;
	placeholder?: string;
	value?: string;
	href?: string;
}

type Callback<T> = (el: T) => void;

function applyInfo(el: HTMLElement, info?: DomElementInfo | string): void {
	if (info === undefined) return;
	if (typeof info === "string") {
		el.className = info;
		return;
	}
	if (info.cls) el.className = Array.isArray(info.cls) ? info.cls.join(" ") : info.cls;
	if (info.text !== undefined) setTextOf(el, info.text);
	if (info.title !== undefined) el.title = info.title;
	if (info.type !== undefined) el.setAttribute("type", info.type);
	if (info.placeholder !== undefined) el.setAttribute("placeholder", info.placeholder);
	if (info.value !== undefined) (el as HTMLInputElement).value = info.value;
	if (info.href !== undefined) el.setAttribute("href", info.href);
	for (const [key, value] of Object.entries(info.attr ?? {})) {
		if (value === null || value === false) el.removeAttribute(key);
		else el.setAttribute(key, String(value));
	}
}

function setTextOf(el: HTMLElement, text: string | DocumentFragment): void {
	if (typeof text === "string") el.textContent = text;
	else el.replaceChildren(text);
}

function createChild<K extends keyof HTMLElementTagNameMap>(
	parent: HTMLElement,
	tag: K,
	info?: DomElementInfo | string,
	callback?: Callback<HTMLElementTagNameMap[K]>,
): HTMLElementTagNameMap[K] {
	const child = parent.ownerDocument.createElement(tag);
	applyInfo(child, info);
	parent.appendChild(child);
	callback?.(child);
	return child;
}

const helpers = {
	createEl(this: HTMLElement, tag: keyof HTMLElementTagNameMap, info?: DomElementInfo | string, callback?: Callback<HTMLElement>) {
		return createChild(this, tag, info, callback);
	},
	createDiv(this: HTMLElement, info?: DomElementInfo | string, callback?: Callback<HTMLDivElement>) {
		return createChild(this, "div", info, callback);
	},
	createSpan(this: HTMLElement, info?: DomElementInfo | string, callback?: Callback<HTMLSpanElement>) {
		return createChild(this, "span", info, callback);
	},
	appendText(this: HTMLElement, text: string) {
		this.append(text);
	},
	empty(this: HTMLElement) {
		this.replaceChildren();
	},
	setText(this: HTMLElement, text: string | DocumentFragment) {
		setTextOf(this, text);
	},
	getText(this: HTMLElement) {
		return this.textContent ?? "";
	},
	addClass(this: HTMLElement, ...classes: string[]) {
		this.classList.add(...classes);
	},
	addClasses(this: HTMLElement, classes: string[]) {
		this.classList.add(...classes);
	},
	removeClass(this: HTMLElement, ...classes: string[]) {
		this.classList.remove(...classes);
	},
	toggleClass(this: HTMLElement, cls: string | string[], force: boolean) {
		for (const c of Array.isArray(cls) ? cls : [cls]) this.classList.toggle(c, force);
	},
	hasClass(this: HTMLElement, cls: string) {
		return this.classList.contains(cls);
	},
	setAttr(this: HTMLElement, name: string, value: string | number | boolean | null) {
		if (value === null || value === false) this.removeAttribute(name);
		else this.setAttribute(name, String(value));
	},
	setAttrs(this: HTMLElement, attrs: Record<string, string | number | boolean | null>) {
		for (const [name, value] of Object.entries(attrs)) helpers.setAttr.call(this, name, value);
	},
	setCssStyles(this: HTMLElement, styles: Partial<CSSStyleDeclaration>) {
		Object.assign(this.style, styles);
	},
	setCssProps(this: HTMLElement, props: Record<string, string>) {
		for (const [name, value] of Object.entries(props)) this.style.setProperty(name, value);
	},
	detach(this: HTMLElement) {
		this.remove();
	},
	show(this: HTMLElement) {
		this.style.display = "";
	},
	hide(this: HTMLElement) {
		this.style.display = "none";
	},
	isShown(this: HTMLElement) {
		return this.style.display !== "none";
	},
};

/** Mount the helpers on one element (works without `installDomHelpers`). */
export function augmentEl<T extends HTMLElement>(el: T): T {
	const target = el as unknown as Record<string, unknown>;
	for (const [name, fn] of Object.entries(helpers)) {
		target[name] = (...args: unknown[]) => (fn as (...a: unknown[]) => unknown).apply(el, args);
	}
	return el;
}

const FRAGMENT_HELPERS = ["createEl", "createDiv", "createSpan", "appendText"] as const;

let installed = false;

export function installDomHelpers(): void {
	if (installed || typeof HTMLElement === "undefined") return;
	installed = true;
	for (const [name, fn] of Object.entries(helpers)) {
		Object.defineProperty(HTMLElement.prototype, name, { value: fn, configurable: true, writable: true });
	}
	// Obsidian gives fragments (createFragment) the element-building helpers too.
	for (const name of FRAGMENT_HELPERS) {
		Object.defineProperty(DocumentFragment.prototype, name, { value: helpers[name], configurable: true, writable: true });
	}
	installInstanceOf(window);
	installDocAndWin(window);
	installDisconnectedComputedStyle(window);
	const g = globalThis as Record<string, unknown>;
	g["activeDocument"] = document;
	g["activeWindow"] = window;
	// Obsidian's global `createEl` (used where no parent exists yet, e.g. CM6 widgets).
	const createEl = (tag: keyof HTMLElementTagNameMap, info?: DomElementInfo | string, callback?: Callback<HTMLElement>) => {
		const el = augmentEl(document.createElement(tag));
		applyInfo(el, info);
		callback?.(el);
		return el;
	};
	g["createEl"] = createEl;
	g["createDiv"] = (info?: DomElementInfo | string, callback?: Callback<HTMLElement>) => createEl("div", info, callback);
	g["createSpan"] = (info?: DomElementInfo | string, callback?: Callback<HTMLElement>) => createEl("span", info, callback);
	g["createFragment"] = (callback?: Callback<DocumentFragment>) => {
		const fragment = document.createDocumentFragment();
		callback?.(fragment);
		return fragment;
	};
}

/**
 * Obsidian's cross-window `instanceof` (`Node.prototype.instanceOf`), which
 * Obsidian also installs in every popout window: a node of another window
 * matches by that window's constructor of the same name.
 */
export function installInstanceOf(win: Window): void {
	const proto = (win as unknown as { Node: typeof Node }).Node.prototype;
	Object.defineProperty(proto, "instanceOf", {
		value(this: Node, type: abstract new (...args: never[]) => unknown) {
			if (this instanceof type) return true;
			const own = (this.ownerDocument?.defaultView ?? null) as unknown as Record<string, unknown> | null;
			const local = own?.[type.name];
			return typeof local === "function" && this instanceof (local as abstract new (...args: never[]) => unknown);
		},
		configurable: true,
		writable: true,
	});
}

/**
 * Browsers compute no style for an element outside the document (every value
 * is ""); jsdom cascades the document's stylesheets anyway. Match the browser,
 * so code that reads styles too early fails here as it does in Obsidian.
 */
function installDisconnectedComputedStyle(win: Window): void {
	const computed = win.getComputedStyle.bind(win);
	win.getComputedStyle = (el: Element, pseudo?: string | null): CSSStyleDeclaration =>
		el.isConnected ? computed(el, pseudo) : win.document.createElement("div").style;
}

/**
 * Obsidian's `Node.doc` / `Node.win`: the node's own document and window,
 * which Obsidian also installs in every popout window.
 */
export function installDocAndWin(win: Window): void {
	const proto = (win as unknown as { Node: typeof Node }).Node.prototype;
	const docOf = (node: Node): Document => node.ownerDocument ?? (node as Document);
	Object.defineProperty(proto, "doc", {
		get(this: Node) {
			return docOf(this);
		},
		configurable: true,
	});
	Object.defineProperty(proto, "win", {
		get(this: Node) {
			return docOf(this).defaultView ?? win;
		},
		configurable: true,
	});
}

export function makeObsidianEl<K extends keyof HTMLElementTagNameMap>(tag: K): HTMLElementTagNameMap[K] {
	return augmentEl(document.createElement(tag));
}
