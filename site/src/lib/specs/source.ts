import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { basename, dirname, join } from "node:path";
import type { SiteFiles } from "../../../plugins/astro/bconfSite";
import { isIgnoredVersionPath, TESTS_FOLDER, TEXTMATE_GRAMMAR_FILE } from "./paths";
import { isDraftSpecVersion, isReleasedSpecVersion, summarizeSpecVersions } from "./versions";

function isDirectory(path: string): boolean {
    try {
        return statSync(path).isDirectory();
    } catch {
        return false;
    }
}

function isVersionName(name: string): boolean {
    return isDraftSpecVersion(name) || isReleasedSpecVersion(name);
}

// The repo root is the parent of the versions folder.
export function getRepoRoot({ versionsDir }: Pick<SiteFiles, "versionsDir">): string {
    return dirname(versionsDir);
}

// The versions folder relative to the repo root, as git paths use it.
export function getVersionsRepoPath({ versionsDir }: Pick<SiteFiles, "versionsDir">): string {
    return basename(versionsDir);
}

export type VersionFile = {
    version: string;
    path: string;
    filePath: string;
    // The files of the test suite are "test", whatever their type is.
    kind: "markdown" | "asset" | "test";
};

function kindOf(path: string): VersionFile["kind"] {
    if (path.startsWith(`${TESTS_FOLDER}/`)) {
        return "test";
    }
    return path.endsWith(".md") ? "markdown" : "asset";
}

// Every file in every version folder, with its POSIX path relative to that folder, such as "spec.md", "fr/spec.md"
// or the grammar file. Hidden and ignored files and folders are skipped.
export function listVersionFiles({ versionsDir, ignored }: SiteFiles): VersionFile[] {
    const files: VersionFile[] = [];

    function walk(version: string, dir: string, prefix: string): void {
        for (const entry of readdirSync(dir, { withFileTypes: true })) {
            if (entry.name.startsWith(".")) {
                continue;
            }

            const filePath = join(dir, entry.name);
            const relativePath = prefix ? `${prefix}/${entry.name}` : entry.name;
            if (isIgnoredVersionPath(`${version}/${relativePath}`, ignored)) {
                continue;
            }

            if (entry.isDirectory()) {
                walk(version, filePath, relativePath);
            } else if (entry.isFile()) {
                files.push({
                    version,
                    path: relativePath,
                    filePath,
                    kind: kindOf(relativePath),
                });
            }
        }
    }

    for (const version of readdirSync(versionsDir)) {
        if (version.startsWith(".") || isIgnoredVersionPath(version, ignored)) {
            continue;
        }

        const versionDir = join(versionsDir, version);
        if (!isDirectory(versionDir)) {
            continue;
        }

        if (!isVersionName(version)) {
            throw new Error(`Spec folder "versions/${version}" must be named "draft" or "v<major>.<minor>.<patch>"`);
        }

        walk(version, versionDir, "");
    }

    return files.toSorted((a, b) => a.version.localeCompare(b.version) || a.path.localeCompare(b.path));
}

export function readVersionAsset(filePath: string): Buffer {
    return readFileSync(filePath);
}

// Returns the grammar from the newest released version that has one, falling
// back to `draft`. Used by both astro.config.mjs (Shiki) and the home page.
export function findBconfGrammarPath(site: SiteFiles): string | undefined {
    const assets = listVersionFiles(site).filter(
        (file) => file.kind === "asset" && file.path === TEXTMATE_GRAMMAR_FILE
    );
    const summary = summarizeSpecVersions(assets.map((file) => file.version));
    const selectedVersion = summary.released[0] ?? (summary.draft ? "draft" : undefined);
    if (!selectedVersion) {
        return undefined;
    }

    return assets.find((file) => file.version === selectedVersion)?.filePath;
}

export function loadBconfGrammar(site: SiteFiles) {
    const grammarPath = findBconfGrammarPath(site);
    if (!grammarPath || !existsSync(grammarPath)) {
        throw new Error("Could not find a bconf.tmLanguage.json file in versions/");
    }

    return JSON.parse(readFileSync(grammarPath, "utf8"));
}
