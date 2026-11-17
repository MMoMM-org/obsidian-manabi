/**
 * Build flag replaced by esbuild `define` (esbuild.shared.mjs `devDefine`):
 * true in the dev watch build (`npm run dev`) and in vitest, false in the
 * production build, so code behind `if (__MANABI_DEV__)` is dropped from it.
 */
declare const __MANABI_DEV__: boolean;
