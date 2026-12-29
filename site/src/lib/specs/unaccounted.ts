import { readdirSync } from "node:fs";
import { SPEC_PAGES } from "../config";
import { getMessages } from "../locale/messages";
import { hasResourceContentType } from "../resources/catalog";
import { getResources } from "../resources/sources";
import { isIgnoredVersionPath, parseSpecPath } from "./paths";
import { getVersionsDir, listVersionFiles } from "./source";

// Files that share one problem, and how to solve it.
export type UnaccountedGroup = {
    problem: string;
    fix: string;
    files: string[];
};

export type AccountedFor = {
    pages: readonly string[];
    pageLabels: Readonly<Record<string, string>>;
    fileLabels: Readonly<Record<string, string>>;
};

function siteAccountsFor(): AccountedFor {
    const messages = getMessages(undefined);
    return {
        pages: SPEC_PAGES.flatMap(({ page, subpages = [] }) => [page, ...subpages]),
        pageLabels: messages.specPages,
        fileLabels: messages.resources.versionFiles,
    };
}

// Finds the files that the site would publish incompletely, such as a page that nobody gave a place in the navigation.
// `versionPaths` are relative to versions/, and `servedPaths` to /resources/.
export function findUnaccountedFiles(
    versionPaths: readonly string[],
    servedPaths: readonly string[],
    { pages, pageLabels, fileLabels }: AccountedFor = siteAccountsFor()
): UnaccountedGroup[] {
    const misplaced: string[] = [];
    const unordered: string[] = [];
    const unlabelledPages: string[] = [];
    const unlabelledFiles: string[] = [];

    for (const versionPath of versionPaths) {
        const file = `versions/${versionPath}`;
        const pathInVersion = versionPath.split("/").slice(1).join("/");
        if (!pathInVersion) {
            misplaced.push(file);
        } else if (!versionPath.endsWith(".md")) {
            if (!Object.hasOwn(fileLabels, pathInVersion)) {
                unlabelledFiles.push(file);
            }
        } else {
            const page = parseSpecPath(versionPath)?.page;
            if (!page) {
                misplaced.push(file);
                continue;
            }
            if (!pages.includes(page)) {
                unordered.push(file);
            }
            if (!Object.hasOwn(pageLabels, page)) {
                unlabelledPages.push(file);
            }
        }
    }

    return [
        {
            problem: "Not in a place the site reads",
            fix: "Move them directly into a version folder, or into a language folder in it.",
            files: misplaced,
        },
        {
            problem: "Pages with no place in the navigation",
            fix: "Add them to SPEC_PAGES in site/src/lib/config.ts.",
            files: unordered,
        },
        {
            problem: "Pages with no label",
            fix: "Add them to specPages in site/src/lib/locale/messages/en.ts.",
            files: unlabelledPages,
        },
        {
            problem: "Files with no label in the list of resources",
            fix: "Add them to resources.versionFiles in site/src/lib/locale/messages/en.ts.",
            files: unlabelledFiles,
        },
        {
            problem: "Resources with an unknown file type",
            fix: "Add the extension to CONTENT_TYPES in site/src/lib/resources/catalog.ts.",
            files: servedPaths.filter((path) => !hasResourceContentType(path)).map((path) => `/resources/${path}`),
        },
    ].filter((group) => group.files.length > 0);
}

export function formatUnaccountedFiles(groups: readonly UnaccountedGroup[]): string {
    const count = new Set(groups.flatMap((group) => group.files)).size;
    return [
        `${count} ${count === 1 ? "file is" : "files are"} not accounted for. The site could be published without information you want in it.`,
        ...groups.map(({ problem, fix, files }) =>
            [`${problem}:`, ...files.map((file) => `  - ${file}`), `  ${fix}`].join("\n")
        ),
        "To leave a file in versions/ out of the site, add it to IGNORED_VERSION_PATHS in site/src/lib/config.ts.",
    ].join("\n\n");
}

// The message for the files in this repository that are not accounted for, or undefined if there are none.
export function describeUnaccountedFiles(): string | undefined {
    // Files next to the version folders belong to no version, so `listVersionFiles` leaves them out.
    const looseFiles = readdirSync(getVersionsDir(), { withFileTypes: true })
        .filter((entry) => entry.isFile() && !entry.name.startsWith(".") && !isIgnoredVersionPath(entry.name))
        .map((entry) => entry.name);
    const versionPaths = listVersionFiles().map((file) => `${file.version}/${file.path}`);
    const groups = findUnaccountedFiles(
        [...looseFiles, ...versionPaths],
        getResources().map((resource) => resource.urlPath)
    );
    return groups.length > 0 ? formatUnaccountedFiles(groups) : undefined;
}
