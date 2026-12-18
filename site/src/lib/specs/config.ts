// Shared site configuration for the specification pages.
// `astro.config.mjs` imports this file too, so keep it free of Node-only imports.

export const SPECS_BASE = "../versions";

export const DEFAULT_LOCALE = "en";
export const LOCALES = ["en"];
export const LOCALE_LABELS: Record<string, string> = {
    en: "English",
};

// The order of this list controls the order of pages in the sidebar and
// previous/next navigation. Unknown pages are appended alphabetically.
export const SPEC_PAGE_CONFIG = [
    { page: "spec", label: "Language" },
    { page: "builtins", label: "Built-ins" },
    { page: "types", label: "Types" },
    // Built from the version's bconf.abnf file, not from markdown.
    { page: "grammar", label: "Grammar" },
] as const;

export const SPEC_PAGE_ORDER: readonly string[] = SPEC_PAGE_CONFIG.map((entry) => entry.page);
export const SPEC_PAGE_LABELS: Record<string, string> = Object.fromEntries(
    SPEC_PAGE_CONFIG.map((entry) => [entry.page, entry.label])
);
