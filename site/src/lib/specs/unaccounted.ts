import { readdirSync } from "node:fs";
import type { SiteConfig, SiteLocales } from "../../../plugins/astro/bconfSite";
import { getMessages } from "../locale/messages";
import { hasResourceContentType, listResources } from "../resources/catalog";
import { RESOURCE_SOURCES } from "../resources/sources";
import { parseTestPath } from "../tests/suite";
import { isIgnoredVersionPath, parseSpecPath, testFolderPage, TESTS_FOLDER, TESTS_PAGE } from "./paths";
import { listVersionFiles } from "./source";

// Files that share one problem, and how to solve it.
export type UnaccountedGroup = {
    problem: string;
    fix: string;
    files: string[];
};

export type AccountedFor = SiteLocales & {
    pages: readonly string[];
    pageLabels: Readonly<Record<string, string>>;
    fileLabels: Readonly<Record<string, string>>;
};

function accountedForBy({ pages, locales, defaultLocale }: SiteConfig): AccountedFor {
    const messages = getMessages(undefined);
    return {
        pages: pages.flatMap(({ page, subpages = [] }) => [page, ...subpages]),
        pageLabels: messages.specPages,
        fileLabels: messages.resources.versionFiles,
        locales,
        defaultLocale,
    };
}

// Finds the files that the site would publish incompletely, such as a page that nobody gave a place in the navigation.
// `versionPaths` are relative to versions/, and `servedPaths` to /resources/.
export function findUnaccountedFiles(
    versionPaths: readonly string[],
    servedPaths: readonly string[],
    { pages, pageLabels, fileLabels, ...locales }: AccountedFor
): UnaccountedGroup[] {
    const misplaced: string[] = [];
    const misplacedTests: string[] = [];
    const unordered: string[] = [];
    const unlabelledPages: string[] = [];
    const unlabelledFiles: string[] = [];

    // The folders with test cases, such as "draft/builtins".
    const testFolders = new Set<string>();

    for (const versionPath of versionPaths) {
        const file = `versions/${versionPath}`;
        const pathInVersion = versionPath.split("/").slice(1).join("/");
        if (pathInVersion.startsWith(`${TESTS_FOLDER}/`)) {
            const pathInSuite = pathInVersion.slice(TESTS_FOLDER.length + 1);
            const folder = parseTestPath(pathInSuite)?.folder;
            if (folder) {
                testFolders.add(`${versionPath.split("/")[0]}/${folder}`);
            } else if (pathInSuite !== "README.md") {
                misplacedTests.push(file);
            }
        } else if (!pathInVersion) {
            misplaced.push(file);
        } else if (!versionPath.endsWith(".md")) {
            if (!Object.hasOwn(fileLabels, pathInVersion)) {
                unlabelledFiles.push(file);
            }
        } else {
            const page = parseSpecPath(versionPath, locales)?.page;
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

    for (const testFolder of testFolders) {
        const [version, name] = testFolder.split("/");
        for (const page of [TESTS_PAGE, testFolderPage(name)]) {
            const folder = `versions/${version}/${page}`;
            if (!pages.includes(page) && !unordered.includes(folder)) {
                unordered.push(folder);
            }
            if (!Object.hasOwn(pageLabels, page) && !unlabelledPages.includes(folder)) {
                unlabelledPages.push(folder);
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
            problem: "Test files that the site does not show",
            fix: "Put cases in a .json file in a folder of the test suite, such as tests/spec/numbers.json.",
            files: misplacedTests,
        },
        {
            problem: "Pages with no place in the navigation",
            fix: "Add them to `pages` in site/astro.config.mjs.",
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
        "To leave a file in versions/ out of the site, add it to `ignored` in site/astro.config.mjs.",
    ].join("\n\n");
}

// The message for the files in this repository that are not accounted for, or undefined if there are none.
export function describeUnaccountedFiles(site: SiteConfig): string | undefined {
    // Files next to the version folders belong to no version, so `listVersionFiles` leaves them out.
    const looseFiles = readdirSync(site.versionsDir, { withFileTypes: true })
        .filter(
            (entry) => entry.isFile() && !entry.name.startsWith(".") && !isIgnoredVersionPath(entry.name, site.ignored)
        )
        .map((entry) => entry.name);
    const versionPaths = listVersionFiles(site).map((file) => `${file.version}/${file.path}`);
    const groups = findUnaccountedFiles(
        [...looseFiles, ...versionPaths],
        listResources(RESOURCE_SOURCES, site).map((resource) => resource.urlPath),
        accountedForBy(site)
    );
    return groups.length > 0 ? formatUnaccountedFiles(groups) : undefined;
}
