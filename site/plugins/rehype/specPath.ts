import path from "node:path";
import { DEFAULT_LOCALE, LOCALES } from "../../src/lib/locale/locales.ts";
import { parseSpecPath } from "../../src/lib/specs/paths.ts";
import type { HastFile } from "./types.ts";

export function toPosix(filePath: string): string {
    return filePath.split(path.sep).join("/");
}

export type FileLangOptions = {
    versionsDir: string;
    locales?: readonly string[];
    defaultLocale?: string;
};

/**
 * The language of a Markdown file being processed, from its path in the versions folder. Any other file, or one
 * without a path, is in the default language.
 */
export function fileLang(
    file: HastFile | undefined,
    { versionsDir, locales = LOCALES, defaultLocale = DEFAULT_LOCALE }: FileLangOptions
): string {
    if (!file?.path) {
        return defaultLocale;
    }
    const relativePath = toPosix(path.relative(path.resolve(versionsDir), path.resolve(String(file.path))));
    return parseSpecPath(relativePath, { locales, defaultLocale })?.lang ?? defaultLocale;
}
