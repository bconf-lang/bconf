import type { MarkdownHeading } from "astro";
import { render } from "astro:content";
import { getAbnfHeadings } from "@lib/abnf";
import { format } from "@lib/locale/format";
import { DEFAULT_LOCALE } from "@lib/locale/locales";
import { getMessages } from "@lib/locale/messages";
import { listTestVersions, readTestSuite, type TestSuite } from "@lib/tests/suite";
import { siteConfig } from "../config";
import { specUrl, versionFileUrl } from "../urls";
import { getConfiguredPageLabel, getSpecPageLabel, getSpecs, type Spec } from "./entries";
import { GRAMMAR_FILE, GRAMMAR_PAGE, ROOT_PAGE, specPagePath, testFolderPage, TESTS_FOLDER, TESTS_PAGE } from "./paths";
import { getVersionsRepoPath, listVersionFiles, readVersionAsset } from "./source";

// One page of a spec version on the site. Most pages are markdown files from versions/, and the grammar page is
// built from the version's bconf.abnf file. A version with a test suite has a page about it, and one for each folder.
export type SpecPage = {
    lang: string;
    version: string;
    page: string;
    kind: "markdown" | "grammar" | "tests" | "test-folder";
    // The name of the page in navigation, such as "Built-ins".
    label: string;
    // A shorter name for the sidebar, where the page is below the one that it belongs to.
    shortLabel?: string;
    url: string;
    // The document title, such as "bconf draft · Built-ins".
    title: string;
    // The file or folder the page is built from, relative to the repository root, such as "versions/draft/builtins.md".
    sourcePath: string;
    // Set for markdown pages.
    spec?: Spec;
};

function titleOf(lang: string, version: string, page: string, label: string): string {
    const messages = getMessages(lang);
    return page === ROOT_PAGE
        ? format(messages.spec.pageTitle, { version })
        : format(messages.spec.pageTitleWithLabel, { version, label });
}

function markdownPage(spec: Spec): SpecPage {
    const label = getSpecPageLabel(spec);
    return {
        lang: spec.lang,
        version: spec.version,
        page: spec.page,
        kind: "markdown",
        label,
        url: specUrl(spec),
        title: titleOf(spec.lang, spec.version, spec.page, label),
        sourcePath: `${getVersionsRepoPath(siteConfig)}/${spec.version}/${specPagePath(spec, siteConfig)}`,
        spec,
    };
}

function grammarPage(lang: string, version: string): SpecPage {
    const label = getConfiguredPageLabel(lang, GRAMMAR_PAGE) ?? GRAMMAR_PAGE;
    return {
        lang,
        version,
        page: GRAMMAR_PAGE,
        kind: "grammar",
        label,
        url: specUrl({ lang, version, page: GRAMMAR_PAGE }),
        title: titleOf(lang, version, GRAMMAR_PAGE, label),
        sourcePath: `${getVersionsRepoPath(siteConfig)}/${version}/${GRAMMAR_FILE}`,
    };
}

// The cases are only in English, so only the default language has these pages. Other languages link to them.
function testPages({ version, folders }: TestSuite): SpecPage[] {
    const lang = DEFAULT_LOCALE;
    const folder = `${getVersionsRepoPath(siteConfig)}/${version}/${TESTS_FOLDER}`;
    const create = (page: string, label: string): Omit<SpecPage, "kind" | "sourcePath"> => ({
        lang,
        version,
        page,
        label,
        url: specUrl({ lang, version, page }),
        title: titleOf(lang, version, page, label),
    });

    return [
        {
            ...create(TESTS_PAGE, getConfiguredPageLabel(lang, TESTS_PAGE) ?? TESTS_PAGE),
            kind: "tests",
            sourcePath: folder,
        },
        ...folders.map(({ name }): SpecPage => {
            const page = testFolderPage(name);
            const shortLabel = getConfiguredPageLabel(lang, page) ?? name;
            const label = format(getMessages(lang).tests.folderLabel, { folder: shortLabel });
            return { ...create(page, label), kind: "test-folder", shortLabel, sourcePath: `${folder}/${name}` };
        }),
    ];
}

let cachedPages: Promise<SpecPage[]> | undefined;

// Every page of every version and language. A version with a bconf.abnf file gets a grammar page in each language
// that has the version.
export function getAllPages(): Promise<SpecPage[]> {
    cachedPages ??= (async () => {
        const specs = await getSpecs();
        const pages = specs.map(markdownPage);

        const grammarVersions = new Set(
            listVersionFiles(siteConfig)
                .filter((file) => file.kind === "asset" && file.path === GRAMMAR_FILE)
                .map((file) => file.version)
        );
        const versionLangs = new Set(specs.map((spec) => `${spec.lang}\u0000${spec.version}`));
        for (const key of versionLangs) {
            const [lang, version] = key.split("\u0000");
            if (grammarVersions.has(version)) {
                pages.push(grammarPage(lang, version));
            }
        }
        for (const version of listTestVersions(siteConfig)) {
            const suite = readTestSuite(siteConfig, version);
            pages.push(...(suite ? testPages(suite) : []));
        }

        return pages;
    })();
    return cachedPages;
}

const PAGE_ORDER = siteConfig.pages.flatMap(({ page, subpages = [] }) => [page, ...subpages]);

function orderOf(page: string): number {
    const index = PAGE_ORDER.indexOf(page);
    return index === -1 ? PAGE_ORDER.length : index;
}

// Whether every language links to the page, because it is not translated.
function isSharedPage(page: SpecPage): boolean {
    return page.kind === "tests" || page.kind === "test-folder";
}

// The pages of one version in one language, in navigation order: each page is followed by its subpages.
export function getVersionPages(pages: readonly SpecPage[], lang: string, version: string): SpecPage[] {
    return pages
        .filter((page) => page.version === version && (page.lang === lang || isSharedPage(page)))
        .toSorted((a, b) => orderOf(a.page) - orderOf(b.page) || a.page.localeCompare(b.page));
}

// A top-level page and the pages under it.
export type PageSection = {
    page: SpecPage;
    subpages: SpecPage[];
};

// Groups the pages of one version, in navigation order, into sections. A subpage is a section of its own in a version
// that does not have the page it belongs to.
export function getPageSections(versionPages: readonly SpecPage[]): PageSection[] {
    const sections: PageSection[] = [];
    for (const page of versionPages) {
        const parent = siteConfig.pages.find(({ subpages }) => subpages?.includes(page.page))?.page;
        const section = sections.find((candidate) => candidate.page.page === parent);
        if (section) {
            section.subpages.push(page);
        } else {
            sections.push({ page, subpages: [] });
        }
    }
    return sections;
}

// The pages to link to at the end of a page. `nextSection` skips the remaining subpages of the page's section, and is
// only set when `next` is one of them.
export function getAdjacentPages(
    versionPages: readonly SpecPage[],
    current: string
): { previous?: SpecPage; next?: SpecPage; nextSection?: SpecPage } {
    const index = versionPages.findIndex((page) => page.page === current);
    if (index === -1) {
        return {};
    }

    const next = versionPages[index + 1];
    const topLevel = new Set(getPageSections(versionPages).map((section) => section.page));
    const nextSection = versionPages.slice(index + 1).find((page) => topLevel.has(page));
    return {
        previous: versionPages[index - 1],
        next,
        nextSection: nextSection === next ? undefined : nextSection,
    };
}

// The URL of a markdown page's raw source file, mirroring its path under the resource route. Generated pages have
// no markdown source.
export function getPageMarkdownUrl(page: Pick<SpecPage, "kind" | "lang" | "version" | "page">): string | undefined {
    if (page.kind !== "markdown") {
        return undefined;
    }

    return versionFileUrl(page.version, specPagePath(page, siteConfig));
}

// The text of the version's bconf.abnf file, for a grammar page.
export function readGrammarSource(version: string): string {
    const asset = listVersionFiles(siteConfig).find(
        (file) => file.kind === "asset" && file.version === version && file.path === GRAMMAR_FILE
    );
    if (!asset) {
        throw new Error(`versions/${version} has no ${GRAMMAR_FILE}`);
    }

    return readVersionAsset(asset.filePath).toString("utf8");
}

const headingsCache = new Map<string, Promise<MarkdownHeading[]>>();

// The headings of a page, the same ones its table of contents shows. The sidebar asks for every page of a version
// on every page render, so the result is cached per page.
export function getPageHeadings(page: SpecPage): Promise<MarkdownHeading[]> {
    const cached = headingsCache.get(page.url);
    if (cached) {
        return cached;
    }

    const headings = (async () => {
        if (page.kind === "grammar") {
            return getAbnfHeadings(readGrammarSource(page.version));
        }

        if (!page.spec) {
            throw new Error(`${page.url} is not a Markdown page, or has no entry`);
        }

        return (await render(page.spec.entry)).headings;
    })();
    // Dev keeps no cache, so edited Markdown shows new headings without a restart. A failed read is not cached.
    if (!import.meta.env.DEV) {
        headingsCache.set(page.url, headings);
        headings.catch(() => headingsCache.delete(page.url));
    }
    return headings;
}
