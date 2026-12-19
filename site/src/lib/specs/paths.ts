import { DEFAULT_LOCALE, LOCALES } from "../locale/locales";
import { isDraftSpecVersion, isReleasedSpecVersion } from "./versions";

export const ROOT_PAGE = "spec";
export const GRAMMAR_PAGE = "grammar";
export const GRAMMAR_FILE = "bconf.abnf";
export const TEXTMATE_GRAMMAR_FILE = "bconf.tmLanguage.json";

export type SpecMeta = {
    version: string;
    lang: string;
    page: string;
};

export type SpecPathOptions = {
    locales?: readonly string[];
    defaultLocale?: string;
};

/**
 * Reads the version, language and page from a path relative to the versions folder, with or without `.md`, such as
 * `v0.5.2/spec.md` or `v0.5.2/fr/spec.md`. Returns undefined for any other path.
 */
export function parseSpecPath(
    relativePath: string,
    { locales = LOCALES, defaultLocale = DEFAULT_LOCALE }: SpecPathOptions = {}
): SpecMeta | undefined {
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
export function specPagePath(spec: Pick<SpecMeta, "lang" | "page">): string {
    return spec.lang === DEFAULT_LOCALE ? `${spec.page}.md` : `${spec.lang}/${spec.page}.md`;
}
