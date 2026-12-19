// Shared site configuration for the specification pages.
// `astro.config.mjs` imports this file too, so keep it free of Node-only imports.

export const SPECS_BASE = "../versions";

export const REPO_URL = "https://github.com/bconf-lang/bconf";
export const ISSUES_URL = `${REPO_URL}/issues`;

export const DEFAULT_LOCALE = "en";
export const LOCALES = ["en"];
export const LOCALE_LABELS: Record<string, string> = {
    en: "English",
};
// Open Graph locale values (language_TERRITORY). Unknown locales fall back to their bare code.
export const OG_LOCALES: Record<string, string> = {
    en: "en_US",
};

// The order of this list controls the order of pages in the sidebar and
// previous/next navigation. Unknown pages are appended alphabetically.
// The "grammar" page is built from the version's bconf.abnf file, not from markdown.
// Page labels live in the `specPages` message group.
export const SPEC_PAGE_ORDER: readonly string[] = ["spec", "builtins", "types", "grammar"];
