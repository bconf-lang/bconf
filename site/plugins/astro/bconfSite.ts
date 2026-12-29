import { statSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { rehypeHeadingIds, unified } from "@astrojs/markdown-remark";
import type { AstroIntegration } from "astro";
import { bconfThemes } from "../../src/lib/code/themes.ts";
import type { SiteConfig, SitePage } from "../../src/lib/config.ts";
import { format } from "../../src/lib/locale/format.ts";
import { DEFAULT_LOCALE, LOCALES } from "../../src/lib/locale/locales.ts";
import { getMessages } from "../../src/lib/locale/messages/index.ts";
import { loadBconfGrammar } from "../../src/lib/specs/source.ts";
import { describeUnaccountedFiles } from "../../src/lib/specs/unaccounted.ts";
import { rehypeCodeCopy } from "../rehype/codeCopy.ts";
import { rehypeRewriteLinks } from "../rehype/rewriteLinks.ts";
import { rehypeSelfLinkHeadings } from "../rehype/selfLinkHeadings.ts";

export type BconfSiteOptions = {
    /** The URL of the repository, without a trailing slash. */
    repo: string;
    /** The folder that has one folder per version, relative to the root of the site. */
    versions: string;
    /**
     * The pages of a version, in the order of the sidebar and previous/next navigation. Subpages come right after their
     * page and are indented under it. The `grammar` page is built from a version's bconf.abnf file. Labels are in the
     * `specPages` message group. The build fails if a page in a version is missing here.
     */
    pages: readonly SitePage[];
    /**
     * Files and folders in the versions folder that are not part of the site: they get no page, are not served, and are
     * not listed. `"notes.md"` applies to every version, and `"draft/notes.md"` to one. Hidden files are always left out.
     */
    ignored?: readonly string[];
};

const MODULE_ID = "virtual:bconf-site";
const RESOLVED_MODULE_ID = `\0${MODULE_ID}`;

/**
 * Everything about the site that depends on the spec files: gives its settings to the pages (see src/lib/config.ts),
 * sets up Markdown and highlighting, and checks that every file has a place on the site.
 */
export function bconfSite({ repo, versions, pages, ignored = [] }: BconfSiteOptions): AstroIntegration {
    return {
        name: "bconf-site",
        hooks: {
            "astro:config:setup": ({ command, config, logger, updateConfig }) => {
                const versionsDir = fileURLToPath(new URL(versions, config.root));
                if (!statSync(versionsDir, { throwIfNoEntry: false })?.isDirectory()) {
                    throw new Error(`The versions folder "${versions}" does not exist (${versionsDir})`);
                }

                const site: SiteConfig = { repo, versionsDir, pages, ignored };
                checkFiles(site, command, logger);
                updateConfig({ markdown: markdownConfig(site), vite: { plugins: [settingsModule(site)] } });
            },
        },
    };
}

// Fails the build when a page or resource is not accounted for. The dev server only warns, so a new page can be written
// before it is given a place on the site.
function checkFiles(site: SiteConfig, command: string, logger: { warn(message: string): void }): void {
    if (command !== "build" && command !== "dev") {
        return;
    }

    const message = describeUnaccountedFiles(site);
    if (message && command === "build") {
        throw new Error(message);
    }
    if (message) {
        logger.warn(message);
    }
}

// The module that src/lib/config.ts reads the settings from.
function settingsModule(site: SiteConfig) {
    return {
        name: MODULE_ID,
        resolveId: (id: string) => (id === MODULE_ID ? RESOLVED_MODULE_ID : undefined),
        load: (id: string) => (id === RESOLVED_MODULE_ID ? `export default ${JSON.stringify(site)};` : undefined),
    };
}

function markdownConfig(site: SiteConfig) {
    // Tells the rehype plugins which spec file, and so which language, they are working on.
    const specFiles = { versionsDir: site.versionsDir, locales: LOCALES, defaultLocale: DEFAULT_LOCALE };
    return {
        processor: unified({
            rehypePlugins: [
                rehypeHeadingIds,
                [rehypeRewriteLinks, { ...specFiles, ignored: site.ignored }],
                [
                    rehypeSelfLinkHeadings,
                    {
                        ...specFiles,
                        label: (lang: string, title: string) => format(getMessages(lang).spec.linkTo, { title }),
                    },
                ],
                [rehypeCodeCopy, { ...specFiles, labels: (lang: string) => getMessages(lang).spec.copy }],
            ],
        }),
        shikiConfig: { themes: bconfThemes, defaultColor: false as const, langs: [loadBconfGrammar(site)] },
    };
}
