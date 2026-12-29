// Shared site configuration for the specification pages.
// `astro.config.mjs` imports this file too, so keep it free of Node-only imports.

export const SPECS_BASE = "../versions";

export const REPO_URL = "https://github.com/bconf-lang/bconf";
export const ISSUES_URL = `${REPO_URL}/issues`;

// The pages of a version, in the order of the sidebar and previous/next navigation. Subpages come right after their
// page and are indented under it in the sidebar. The build fails if a page in versions/ is missing from this list.
// The "grammar" page is built from the version's bconf.abnf file, not from markdown.
// Page labels live in the `specPages` message group.
export const SPEC_PAGES: readonly { page: string; subpages?: readonly string[] }[] = [
    { page: "spec", subpages: ["grammar"] },
    { page: "builtins" },
    { page: "types", subpages: ["type-structure"] },
];

// Files and folders in versions/ that are not part of the site: they get no page, are not served as a resource, and
// are not listed anywhere. A path such as "notes.md" or "examples" applies to every version, and one that starts with
// a version folder, such as "draft/notes.md", only to that version. Hidden files are always left out.
export const IGNORED_VERSION_PATHS: readonly string[] = [];
