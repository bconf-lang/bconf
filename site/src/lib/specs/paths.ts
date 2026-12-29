import type { SiteLocales } from "../../../plugins/astro/bconfSite";
import { isDraftSpecVersion, isReleasedSpecVersion } from "./versions";

export const ROOT_PAGE = "spec";
export const GRAMMAR_PAGE = "grammar";
export const GRAMMAR_FILE = "bconf.abnf";
export const TEXTMATE_GRAMMAR_FILE = "bconf.tmLanguage.json";
/** The folder in a version with its test suite, and the page about it. Each folder in it has a page under that one. */
export const TESTS_FOLDER = "tests";
export const TESTS_PAGE = "tests";

export function testFolderPage(folder: string): string {
    return `${TESTS_PAGE}/${folder}`;
}

export type SpecMeta = {
    version: string;
    lang: string;
    page: string;
};

/**
 * Reads the version, language and page from a path relative to the versions folder, with or without `.md`, such as
 * `v0.5.2/spec.md` or `v0.5.2/fr/spec.md`. Returns undefined for any other path.
 */
export function parseSpecPath(relativePath: string, { locales, defaultLocale }: SiteLocales): SpecMeta | undefined {
    const parts = relativePath.split("/");
    const version = parts[0];
    if (!version || (!isDraftSpecVersion(version) && !isReleasedSpecVersion(version))) {
        return undefined;
    }

    if (parts.length === 2) {
        return { version, lang: defaultLocale, page: parts[1].replace(/\.md$/, "") };
    }

    if (parts.length === 3 && locales.includes(parts[1])) {
        return { version, lang: parts[1], page: parts[2].replace(/\.md$/, "") };
    }

    return undefined;
}

/** The page's Markdown file path relative to its version folder, such as `spec.md` or `fr/spec.md`. */
export function specPagePath(
    spec: Pick<SpecMeta, "lang" | "page">,
    { defaultLocale }: Pick<SiteLocales, "defaultLocale">
): string {
    return spec.lang === defaultLocale ? `${spec.page}.md` : `${spec.lang}/${spec.page}.md`;
}

/**
 * Whether a path relative to the versions folder, such as `draft/notes.md`, is left out of the site. An ignored path
 * without a version, such as `notes.md`, applies to every version, and an ignored folder to everything in it.
 */
export function isIgnoredVersionPath(relativePath: string, ignoredPaths: readonly string[]): boolean {
    const pathInVersion = relativePath.split("/").slice(1).join("/");
    return ignoredPaths.some((ignored) =>
        [relativePath, pathInVersion].some((path) => path === ignored || path.startsWith(`${ignored}/`))
    );
}

/** The same rule as `isIgnoredVersionPath`, as negated glob patterns for the content collection. */
export function ignoredVersionGlobs(ignoredPaths: readonly string[]): string[] {
    return ignoredPaths.flatMap((ignored) => [ignored, `*/${ignored}`].flatMap((path) => [`!${path}`, `!${path}/**`]));
}
