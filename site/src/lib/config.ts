// Shared site configuration for the specification pages.
// `astro.config.mjs` imports this file too, so keep it free of Node-only imports.

export const SPECS_BASE = "../versions";

export const REPO_URL = "https://github.com/bconf-lang/bconf";
export const ISSUES_URL = `${REPO_URL}/issues`;

export const AUTHOR = {
    name: "Brody Neumann",
    url: "https://brodz.dev",
};

// The order of this list controls the order of pages in the sidebar and
// previous/next navigation. Unknown pages are appended alphabetically.
// The "grammar" page is built from the version's bconf.abnf file, not from markdown.
// Page labels live in the `specPages` message group.
export const SPEC_PAGE_ORDER: readonly string[] = ["spec", "builtins", "types", "grammar"];
