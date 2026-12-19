import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join, resolve } from "node:path";
import { summarizeSpecVersions } from "./versions.ts";

function isDirectory(path) {
    try {
        return statSync(path).isDirectory();
    } catch {
        return false;
    }
}

// The site is normally run from `site/`, with the spec sources in `../versions`.
export function getVersionsDir() {
    const candidates = [resolve(process.cwd(), "../versions"), resolve(process.cwd(), "versions")];
    return candidates.find(isDirectory) ?? candidates[0];
}

export function listVersionAssets() {
    const versionsDir = getVersionsDir();
    const assets = [];

    for (const version of readdirSync(versionsDir)) {
        const versionDir = join(versionsDir, version);
        if (!isDirectory(versionDir)) {
            continue;
        }

        for (const entry of readdirSync(versionDir, { withFileTypes: true })) {
            if (!entry.isFile() || entry.name.endsWith(".md")) {
                continue;
            }

            assets.push({
                version,
                file: entry.name,
                filePath: join(versionDir, entry.name),
            });
        }
    }

    return assets;
}

// Every spec markdown file in versions/, with its path relative to the version folder, such as "spec.md" or
// "fr/spec.md". Used by the `/resources/<version>/<path>` route so files are served byte-for-byte.
export function listVersionMarkdown(versionsDir = getVersionsDir()) {
    const files = [];

    function walk(version, dir, prefix) {
        for (const entry of readdirSync(dir, { withFileTypes: true })) {
            const filePath = join(dir, entry.name);
            const relativePath = prefix ? `${prefix}/${entry.name}` : entry.name;
            if (entry.isDirectory()) {
                walk(version, filePath, relativePath);
            } else if (entry.isFile() && entry.name.endsWith(".md")) {
                files.push({ version, path: relativePath, filePath });
            }
        }
    }

    for (const version of readdirSync(versionsDir).toSorted()) {
        const versionDir = join(versionsDir, version);
        if (isDirectory(versionDir)) {
            walk(version, versionDir, "");
        }
    }

    return files.toSorted((a, b) => a.version.localeCompare(b.version) || a.path.localeCompare(b.path));
}

export function readVersionAsset(filePath) {
    return readFileSync(filePath);
}

// Returns the grammar from the newest released version that has one, falling
// back to `draft`. Used by both astro.config.mjs (Shiki) and the home page.
export function findBconfGrammarPath() {
    const assets = listVersionAssets().filter((asset) => asset.file === "bconf.tmLanguage.json");
    const summary = summarizeSpecVersions(assets.map((asset) => asset.version));
    const selectedVersion = summary.released[0] ?? (summary.draft ? "draft" : undefined);
    if (!selectedVersion) {
        return undefined;
    }

    return assets.find((asset) => asset.version === selectedVersion)?.filePath;
}

export function loadBconfGrammar() {
    const grammarPath = findBconfGrammarPath();
    if (!grammarPath || !existsSync(grammarPath)) {
        throw new Error("Could not find a bconf.tmLanguage.json file in versions/");
    }

    return JSON.parse(readFileSync(grammarPath, "utf8"));
}
