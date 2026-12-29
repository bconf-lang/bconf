// Shared site configuration for the specification pages.
// `astro.config.mjs` imports this file too, so keep it free of Node-only imports.

export const SPECS_BASE = "../versions";

export const REPO_URL = "https://github.com/bconf-lang/bconf";
export const ISSUES_URL = `${REPO_URL}/issues`;

// The order of this list controls the order of pages in the sidebar and
// previous/next navigation. The build fails if a page in versions/ is missing from it.
// The "grammar" page is built from the version's bconf.abnf file, not from markdown.
// Page labels live in the `specPages` message group.
export const SPEC_PAGE_ORDER: readonly string[] = ["spec", "builtins", "types", "type-structure", "grammar"];

// Files and folders in versions/ that are not part of the site: they get no page, are not served as a resource, and
// are not listed anywhere. A path such as "notes.md" or "examples" applies to every version, and one that starts with
// a version folder, such as "draft/notes.md", only to that version. Hidden files are always left out.
export const IGNORED_VERSION_PATHS: readonly string[] = [];
