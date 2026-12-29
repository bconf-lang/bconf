import { execFileSync } from "node:child_process";
import { siteConfig } from "../config";
import { getMessages } from "../locale/messages";
import type { SpecPage } from "./pages";
import { getRepoRoot, getVersionsRepoPath } from "./source";
import { isDraftSpecVersion } from "./versions";

// Dates are ISO 8601 strings with the offset git recorded, such as "2026-12-14T21:03:11-05:00". They are shown as the
// calendar date in that offset, so a release does not move to another day depending on where the site is built.

const repoRoot = getRepoRoot(siteConfig);

const releaseDateCache = new Map<string, string | undefined>();
const lastUpdatedCache = new Map<string, string | undefined>();
const versionLastUpdatedCache = new Map<string, string | undefined>();

let warned = false;

function warnOnce(error: unknown): void {
    if (warned) {
        return;
    }

    warned = true;
    const message = error instanceof Error ? error.message : String(error);
    console.warn(`Could not read git history for spec dates: ${message}`);
}

function git(args: string[]): string | undefined {
    try {
        return execFileSync("git", args, {
            cwd: repoRoot,
            encoding: "utf8",
            stdio: ["ignore", "pipe", "ignore"],
        }).trim();
    } catch (error) {
        warnOnce(error);
        return undefined;
    }
}

function parseDate(value: string | undefined): string | undefined {
    return value && /^\d{4}-\d{2}-\d{2}T/.test(value) ? value : undefined;
}

// The release date of a version: the tag's tagger date, or the tagged commit's committer date for lightweight tags.
export function getReleaseDate(version: string): string | undefined {
    if (releaseDateCache.has(version)) {
        return releaseDateCache.get(version);
    }

    // %(creatordate) is the tagger date for annotated tags and the committer date for lightweight tags.
    const output = git(["for-each-ref", "--format=%(creatordate:iso-strict)", `refs/tags/${version}`]);
    const date = parseDate(output);
    releaseDateCache.set(version, date);
    return date;
}

// The author date of the last commit touching a file, relative to the repository root.
export function getLastUpdated(sourcePath: string): string | undefined {
    if (lastUpdatedCache.has(sourcePath)) {
        return lastUpdatedCache.get(sourcePath);
    }

    const output = git(["log", "-1", "--format=%aI", "--", sourcePath]);
    if (output !== undefined && !output) {
        warnOnce(new Error(`no git history for ${sourcePath}`));
    }

    const date = parseDate(output);
    lastUpdatedCache.set(sourcePath, date);
    return date;
}

// The author date of the last commit touching the version's directory.
export function getVersionLastUpdated(version: string): string | undefined {
    if (versionLastUpdatedCache.has(version)) {
        return versionLastUpdatedCache.get(version);
    }

    const versionPath = `${getVersionsRepoPath(siteConfig)}/${version}/`;
    const output = git(["log", "-1", "--format=%aI", "--", versionPath]);
    if (output !== undefined && !output) {
        warnOnce(new Error(`no git history for ${versionPath}`));
    }

    const date = parseDate(output);
    versionLastUpdatedCache.set(version, date);
    return date;
}

// Formats a date from this module as a long calendar date, such as "December 14, 2026".
export function formatSpecDate(iso: string, lang: string): string {
    const [year, month, day] = iso.slice(0, 10).split("-").map(Number);
    return new Intl.DateTimeFormat(lang, { dateStyle: "long", timeZone: "UTC" }).format(
        new Date(Date.UTC(year, month - 1, day))
    );
}

// The date shown for a page: when its version was released, or for the draft when the page's file last changed.
export function getPageDate(page: SpecPage): { label: string; iso: string; text: string } | undefined {
    const messages = getMessages(page.lang);
    const isDraft = isDraftSpecVersion(page.version);
    const iso = isDraft ? getLastUpdated(page.sourcePath) : getReleaseDate(page.version);
    if (!iso) {
        return undefined;
    }

    return {
        label: isDraft ? messages.spec.lastUpdated : messages.spec.released,
        iso,
        text: formatSpecDate(iso, page.lang),
    };
}
