import type { MarkdownHeading } from "astro";
import { render } from "astro:content";
import { getAbnfHeadings } from "@lib/abnf";
import { format } from "@lib/locale/format";
import { getMessages } from "@lib/locale/messages";
import { DEFAULT_LOCALE, SPEC_PAGE_ORDER } from "../config";
import { getConfiguredPageLabel, getSpecPageLabel, getSpecs, getSpecUrl, type Spec } from "./entries";
import { listVersionAssets, readVersionAsset } from "./files";

// The page of a version that shows the version's bconf.abnf file.
export const GRAMMAR_PAGE = "grammar";
export const GRAMMAR_FILE = "bconf.abnf";

// One page of a spec version on the site. Most pages are markdown files from versions/, and the grammar page is
// built from the version's bconf.abnf file.
export type SpecPage = {
    lang: string;
    version: string;
    page: string;
    kind: "markdown" | "grammar";
    // The name of the page in navigation, such as "Built-ins".
    label: string;
    url: string;
    // The document title, such as "bconf draft · Built-ins".
    title: string;
    // The file the page is built from, relative to the repository root, such as "versions/draft/builtins.md".
    sourcePath: string;
    // Set for markdown pages.
    spec?: Spec;
};

function sourcePathOf(spec: Spec): string {
    const folder = spec.lang === DEFAULT_LOCALE ? spec.version : `${spec.version}/${spec.lang}`;
    return `versions/${folder}/${spec.page}.md`;
}

function titleOf(lang: string, version: string, page: string, label: string): string {
    const messages = getMessages(lang);
    return page === "spec"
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
        url: getSpecUrl(spec),
        title: titleOf(spec.lang, spec.version, spec.page, label),
        sourcePath: sourcePathOf(spec),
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
        url: getSpecUrl({ lang, version, page: GRAMMAR_PAGE }),
        title: titleOf(lang, version, GRAMMAR_PAGE, label),
        sourcePath: `versions/${version}/${GRAMMAR_FILE}`,
    };
}

let cachedPages: Promise<SpecPage[]> | undefined;

// Every page of every version and language. A version with a bconf.abnf file gets a grammar page in each language
// that has the version.
export function getAllPages(): Promise<SpecPage[]> {
    cachedPages ??= (async () => {
        const specs = await getSpecs();
        const pages = specs.map(markdownPage);

        const grammarVersions = new Set(
            listVersionAssets()
                .filter((asset) => asset.file === GRAMMAR_FILE)
                .map((asset) => asset.version)
        );
        const versionLangs = new Set(specs.map((spec) => `${spec.lang}\u0000${spec.version}`));
        for (const key of versionLangs) {
            const [lang, version] = key.split("\u0000");
            if (grammarVersions.has(version)) {
                pages.push(grammarPage(lang, version));
            }
        }

        return pages;
    })();
    return cachedPages;
}

function orderOf(page: string): number {
    const index = SPEC_PAGE_ORDER.indexOf(page);
    return index === -1 ? SPEC_PAGE_ORDER.length : index;
}

// The pages of one version in one language, in navigation order.
export function getVersionPages(pages: readonly SpecPage[], lang: string, version: string): SpecPage[] {
    return pages
        .filter((page) => page.lang === lang && page.version === version)
        .toSorted((a, b) => orderOf(a.page) - orderOf(b.page) || a.page.localeCompare(b.page));
}

// The URL of a markdown page's raw source file, mirroring its path under `/resources/`. Grammar pages have no
// markdown source.
export function getPageMarkdownUrl(page: Pick<SpecPage, "kind" | "sourcePath">): string | undefined {
    if (page.kind !== "markdown") {
        return undefined;
    }

    return `/resources/${page.sourcePath.replace(/^versions\//, "")}`;
}

// The text of the version's bconf.abnf file, for a grammar page.
export function readGrammarSource(version: string): string {
    const asset = listVersionAssets().find((entry) => entry.version === version && entry.file === GRAMMAR_FILE);
    if (!asset) {
        throw new Error(`versions/${version} has no ${GRAMMAR_FILE}`);
    }

    return readVersionAsset(asset.filePath).toString("utf8");
}

// The headings of a page, the same ones its table of contents shows.
export async function getPageHeadings(page: SpecPage): Promise<MarkdownHeading[]> {
    if (page.kind === "grammar") {
        return getAbnfHeadings(readGrammarSource(page.version));
    }

    if (!page.spec) {
        throw new Error(`Markdown page ${page.url} has no entry`);
    }

    return (await render(page.spec.entry)).headings;
}
