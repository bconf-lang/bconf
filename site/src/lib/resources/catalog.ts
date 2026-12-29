import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import type { SiteFiles } from "../../../plugins/astro/bconfSite";
import { TESTS_FOLDER } from "../specs/paths";
import { getRepoRoot, listVersionFiles } from "../specs/source";
import { createTestArchive, testArchiveName } from "../tests/archive";
import { listTestVersions } from "../tests/suite";
import { resourceUrl } from "../urls";

// Creates the content of a file that is not in the repository. `url` and `lang` are for links to the site.
type CreateContents = (url: URL, lang: string) => Uint8Array;

type ServedFile = {
    // The path under `/resources/`, such as `LICENSE.txt`, `logos/bconf.svg` or `v0.6.0/spec.md`.
    urlPath: string;
    // The file in the repository, or what the file is created from.
    filePath: string;
    create?: CreateContents;
};

export type ResourceFile = ServedFile & {
    contentType: string;
};

// Where served files come from. `file` and `folder` sources also say which URL path they serve, so a general
// resource can list them (see sources.ts).
export type ResourceSource =
    | { kind: "version-files"; files(site: SiteFiles): ServedFile[] }
    | { kind: "test-archives"; files(site: SiteFiles): ServedFile[] }
    | FileSource
    | FolderSource;

export type FileSource = { kind: "file"; urlPath: string; files(site: SiteFiles): ServedFile[] };
export type FolderSource = { kind: "folder"; urlPath: string; files(site: SiteFiles): ServedFile[] };

// A path segment matching any of these patterns is not served. Extend this list to ignore more files or folders.
const IGNORE_PATTERNS: readonly RegExp[] = [/^\./];

const CONTENT_TYPES: Record<string, string> = {
    abnf: "text/plain; charset=utf-8",
    bconf: "text/plain; charset=utf-8",
    json: "application/json; charset=utf-8",
    md: "text/markdown; charset=utf-8",
    png: "image/png",
    svg: "image/svg+xml",
    txt: "text/plain; charset=utf-8",
    zip: "application/zip",
};

// Serves every file in every version folder under `versions/` at `/resources/<version>/<path>`, except the ignored ones
// and the test suites.
export function versionFiles(): ResourceSource {
    return {
        kind: "version-files",
        files: (site) =>
            listVersionFiles(site)
                .filter((file) => file.kind !== "test")
                .map((file) => ({
                    urlPath: `${file.version}/${file.path}`,
                    filePath: file.filePath,
                })),
    };
}

// Serves the test suite of every version that has one as a zip archive, in the folder of the version.
export function testArchives(): ResourceSource {
    return {
        kind: "test-archives",
        files: (site) =>
            listTestVersions(site).map((version) => ({
                urlPath: `${version}/${testArchiveName(version)}`,
                filePath: join(site.versionsDir, version, TESTS_FOLDER),
                create: (url, lang) => createTestArchive(site, version, url, lang),
            })),
    };
}

// Serves one repository file, optionally under a different name, such as LICENSE as LICENSE.txt. The content type
// comes from the served name's extension, so give an extensionless file a name with one.
export function file(repoPath: string, urlPath = repoPath): FileSource {
    return {
        kind: "file",
        urlPath,
        files: (site) => [{ urlPath, filePath: join(getRepoRoot(site), repoPath) }],
    };
}

// Serves every file inside a repository folder, recursively, under the folder's path.
export function folder(repoPath: string): FolderSource {
    return {
        kind: "folder",
        urlPath: repoPath,
        files: (site) => {
            const root = join(getRepoRoot(site), repoPath);
            const files: ServedFile[] = [];

            function walk(dir: string, prefix: string): void {
                for (const entry of readdirSync(dir, { withFileTypes: true })) {
                    const filePath = join(dir, entry.name);
                    const relativePath = prefix ? `${prefix}/${entry.name}` : entry.name;
                    if (entry.isDirectory()) {
                        walk(filePath, relativePath);
                    } else if (entry.isFile()) {
                        files.push({ urlPath: `${repoPath}/${relativePath}`, filePath });
                    }
                }
            }

            walk(root, "");
            return files;
        },
    };
}

function extensionOf(file: string): string {
    return file.split(".").pop()?.toLowerCase() ?? "";
}

export function hasResourceContentType(file: string): boolean {
    return Object.hasOwn(CONTENT_TYPES, extensionOf(file));
}

export function getResourceContentType(file: string): string {
    return hasResourceContentType(file) ? CONTENT_TYPES[extensionOf(file)] : "application/octet-stream";
}

function isIgnored(urlPath: string): boolean {
    return urlPath.split("/").some((segment) => IGNORE_PATTERNS.some((pattern) => pattern.test(segment)));
}

// Every file the given sources serve under `/resources/`. The site's sources are in sources.ts.
export function listResources(sources: readonly ResourceSource[], site: SiteFiles): ResourceFile[] {
    const resources = new Map<string, ResourceFile>();

    for (const source of sources) {
        for (const file of source.files(site)) {
            if (isIgnored(file.urlPath)) {
                continue;
            }

            const existing = resources.get(file.urlPath);
            if (existing) {
                throw new Error(
                    `Duplicate resource URL "${resourceUrl(file.urlPath)}": served by both "${existing.filePath}" and "${file.filePath}"`
                );
            }

            resources.set(file.urlPath, {
                ...file,
                contentType: getResourceContentType(file.urlPath),
            });
        }
    }

    return [...resources.values()].toSorted((a, b) => a.urlPath.localeCompare(b.urlPath));
}

export function readResource({ filePath, create }: ResourceFile, url: URL, lang: string): ArrayBuffer {
    const contents: Uint8Array = create ? create(url, lang) : readFileSync(filePath);
    const bytes = new Uint8Array(contents.byteLength);
    bytes.set(contents);
    return bytes.buffer;
}
