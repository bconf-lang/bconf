import path from "node:path";
import type { SiteLocales } from "../astro/bconfSite.ts";
import { parseSpecPath } from "../../src/lib/specs/paths.ts";
import type { HastFile } from "./types.ts";

export function toPosix(filePath: string): string {
    return filePath.split(path.sep).join("/");
}

// The options every spec rehype plugin takes, to tell which spec file, and so which language, it is working on.
export type SpecFileOptions = SiteLocales & { versionsDir: string };

/**
 * The language of a Markdown file being processed, from its path in the versions folder. Any other file, or one
 * without a path, is in the default language.
 */
export function fileLang(file: HastFile | undefined, { versionsDir, locales, defaultLocale }: SpecFileOptions): string {
    if (!file?.path) {
        return defaultLocale;
    }
    const relativePath = toPosix(path.relative(path.resolve(versionsDir), path.resolve(String(file.path))));
    return parseSpecPath(relativePath, { locales, defaultLocale })?.lang ?? defaultLocale;
}
