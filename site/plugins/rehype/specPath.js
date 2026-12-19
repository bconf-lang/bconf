import path from "node:path";

export function toPosix(filePath) {
    return filePath.split(path.sep).join("/");
}

/**
 * Reads the version, language and page from a spec Markdown path relative to the versions folder, such as
 * `v0.5.2/spec.md` or `v0.5.2/fr/spec.md`. Returns undefined for any other path.
 */
export function parseSpecMarkdownPath(relativePath, locales, defaultLocale) {
    const parts = relativePath.split("/");
    const version = parts[0];
    if (!version) {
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
