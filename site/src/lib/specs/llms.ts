import { DEFAULT_LOCALE } from "../config";
import { getMessages } from "../locale/messages";
import { absoluteUrl, versionFileUrl } from "../urls";
import { getPageMarkdownUrl, getVersionPages, type SpecPage } from "./pages";
import { GRAMMAR_FILE, GRAMMAR_PAGE, ROOT_PAGE } from "./paths";
import { getMainVersion, listVersionsForDisplay, summarizeSpecVersions } from "./versions";

export type LlmsTxtInput = {
    pages: readonly SpecPage[];
    site: URL;
    lang?: string;
};

// The index for LLMs (https://llmstxt.org) of the raw Markdown specification files. English only, using the
// default locale.
export function buildLlmsTxt({ pages, site, lang = DEFAULT_LOCALE }: LlmsTxtInput): string {
    const messages = getMessages(lang);
    const versions = [...new Set(pages.filter((page) => page.lang === lang).map((page) => page.version))];
    const summary = summarizeSpecVersions(versions);
    const mainVersion = getMainVersion(summary);

    const blocks = [
        "# bconf",
        `> ${messages.footer.tagline} The specification is written in Markdown; fetch the .md files below instead of the HTML pages. Links inside each file are relative and resolve against its URL.`,
    ];

    if (summary.latest) {
        blocks.push(`Latest release: ${summary.latest}`);
    }

    if (mainVersion) {
        const specLines = [`## Specification (${mainVersion})`];
        for (const page of getVersionPages(pages, lang, mainVersion)) {
            if (page.kind === "markdown") {
                const label = page.page === ROOT_PAGE ? messages.footer.columns.specification : page.label;
                specLines.push(`- [${label}](${absoluteUrl(getPageMarkdownUrl(page)!, site)})`);
            } else if (page.kind === "grammar" && page.page === GRAMMAR_PAGE) {
                const url = absoluteUrl(versionFileUrl(page.version, GRAMMAR_FILE), site);
                specLines.push(`- [${page.label} (ABNF)](${url})`);
            }
        }
        blocks.push(specLines.join("\n"));
    }

    const otherLines = ["## Other versions"];
    const otherVersions = listVersionsForDisplay(summary).filter((version) => version !== mainVersion);
    for (const version of otherVersions) {
        const versionPages = getVersionPages(pages, lang, version).filter((page) => page.kind === "markdown");
        const specPage = versionPages.find((page) => page.page === ROOT_PAGE) ?? versionPages[0];
        if (!specPage) {
            continue;
        }

        const url = absoluteUrl(getPageMarkdownUrl(specPage)!, site);
        const note = version === "draft" ? ": unreleased, may change" : "";
        otherLines.push(`- [${version}](${url})${note}`);
    }

    if (otherLines.length > 1) {
        blocks.push(otherLines.join("\n"));
    }

    return `${blocks.join("\n\n")}\n`;
}
