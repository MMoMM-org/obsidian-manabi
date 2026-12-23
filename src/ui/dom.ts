/**
 * The window a DOM node belongs to, typed with its DOM constructors, for
 * popout-safe type checks: `node instanceof ownWindow(node).HTMLElement`.
 * A popout window has its own `HTMLElement`, so a check against the global
 * one fails there. Not `Node.instanceOf`, deprecated in Obsidian 1.16, nor
 * plain `instanceof`, which crosses windows only from 1.16 on (minAppVersion
 * is 1.15). `Node.win` is Obsidian's, in every window.
 */
export function ownWindow(node: Node): Window & typeof globalThis {
	return node.win as Window & typeof globalThis;
}
