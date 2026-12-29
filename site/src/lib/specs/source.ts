import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { basename, join, relative, resolve, sep } from "node:path";
import { IGNORED_VERSION_PATHS, SPECS_BASE } from "../config";
import { isIgnoredVersionPath, TEXTMATE_GRAMMAR_FILE } from "./paths";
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

// The site is normally run from `site/`, with the spec sources in `../versions`.
export function getVersionsDir(): string {
    const candidates = [resolve(process.cwd(), SPECS_BASE), resolve(process.cwd(), basename(SPECS_BASE))];
    return candidates.find(isDirectory) ?? candidates[0];
}

// The repo root is the parent of the versions folder.
export function getRepoRoot(): string {
    return resolve(getVersionsDir(), "..");
}

// The versions folder relative to the repo root, in the POSIX form git paths use.
export function getVersionsRepoPath(): string {
    return relative(getRepoRoot(), getVersionsDir()).split(sep).join("/");
}

export type VersionFile = {
    version: string;
    path: string;
    filePath: string;
    kind: "markdown" | "asset";
};

// Every file in every version folder, with its POSIX path relative to that folder, such as "spec.md", "fr/spec.md"
// or the grammar file. Hidden files and folders and the ones in IGNORED_VERSION_PATHS are skipped.
export function listVersionFiles(
    versionsDir = getVersionsDir(),
    ignoredPaths: readonly string[] = IGNORED_VERSION_PATHS
): VersionFile[] {
    const files: VersionFile[] = [];

    function walk(version: string, dir: string, prefix: string): void {
        for (const entry of readdirSync(dir, { withFileTypes: true })) {
            if (entry.name.startsWith(".")) {
                continue;
            }

            const filePath = join(dir, entry.name);
            const relativePath = prefix ? `${prefix}/${entry.name}` : entry.name;
            if (isIgnoredVersionPath(`${version}/${relativePath}`, ignoredPaths)) {
                continue;
            }

            if (entry.isDirectory()) {
                walk(version, filePath, relativePath);
            } else if (entry.isFile()) {
                files.push({
                    version,
                    path: relativePath,
                    filePath,
                    kind: entry.name.endsWith(".md") ? "markdown" : "asset",
                });
            }
        }
    }

    for (const version of readdirSync(versionsDir)) {
        if (version.startsWith(".") || isIgnoredVersionPath(version, ignoredPaths)) {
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
export function findBconfGrammarPath(): string | undefined {
    const assets = listVersionFiles().filter((file) => file.kind === "asset" && file.path === TEXTMATE_GRAMMAR_FILE);
    const summary = summarizeSpecVersions(assets.map((file) => file.version));
    const selectedVersion = summary.released[0] ?? (summary.draft ? "draft" : undefined);
    if (!selectedVersion) {
        return undefined;
    }

    return assets.find((file) => file.version === selectedVersion)?.filePath;
}

export function loadBconfGrammar() {
    const grammarPath = findBconfGrammarPath();
    if (!grammarPath || !existsSync(grammarPath)) {
        throw new Error("Could not find a bconf.tmLanguage.json file in versions/");
    }

    return JSON.parse(readFileSync(grammarPath, "utf8"));
}
