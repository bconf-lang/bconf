import { statSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { rehypeHeadingIds, unified } from "@astrojs/markdown-remark";
import type { AstroConfig, AstroIntegration } from "astro";
import { bconfThemes } from "../../src/lib/code/themes.ts";
import { format } from "../../src/lib/locale/format.ts";
import { getMessages, hasMessages } from "../../src/lib/locale/messages/index.ts";
import { loadBconfGrammar } from "../../src/lib/specs/source.ts";
import { describeUnaccountedFiles } from "../../src/lib/specs/unaccounted.ts";
import { rehypeCodeCopy } from "../rehype/codeCopy.ts";
import { rehypeRewriteLinks } from "../rehype/rewriteLinks.ts";
import { rehypeSelfLinkHeadings } from "../rehype/selfLinkHeadings.ts";

export type SitePage = { page: string; subpages?: readonly string[] };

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
    playground: {
        /** The version of the spec that the installed bconfjs implements, such as `"v0.7.1"`. */
        version: string;
        /** The version of the installed bconfjs, such as `"v0.4.0"`. */
        bconfjs: string;
    };
};

/** The languages of the site, from Astro's `i18n` option. */
export type SiteLocales = { locales: readonly string[]; defaultLocale: string };

/** The settings that the site gets: the options, with the versions folder resolved, and the languages. */
export type SiteConfig = Required<Omit<BconfSiteOptions, "versions">> &
    SiteLocales & {
        /** The absolute path of the folder that has one folder per version. */
        versionsDir: string;
    };

/** The files that the site is built from. */
export type SiteFiles = Pick<SiteConfig, "versionsDir" | "ignored">;

const MODULE_ID = "virtual:bconf-site";
const RESOLVED_MODULE_ID = `\0${MODULE_ID}`;

/**
 * Everything about the site that depends on the spec files: gives its settings to the pages (see src/lib/config.ts),
 * sets up Markdown and highlighting, and checks that every file has a place on the site.
 */
export function bconfSite({ repo, versions, pages, ignored = [], playground }: BconfSiteOptions): AstroIntegration {
    return {
        name: "bconf-site",
        hooks: {
            "astro:config:setup": ({ command, config, logger, updateConfig }) => {
                const versionsDir = fileURLToPath(new URL(versions, config.root));
                if (!statSync(versionsDir, { throwIfNoEntry: false })?.isDirectory()) {
                    throw new Error(`The versions folder "${versions}" does not exist (${versionsDir})`);
                }

                const site: SiteConfig = { repo, versionsDir, pages, ignored, playground, ...readLocales(config) };
                checkFiles(site, command, logger);
                updateConfig({ markdown: markdownConfig(site), vite: { plugins: [settingsModule(site)] } });
            },
        },
    };
}

// Reads the languages from Astro's `i18n` option.
function readLocales({ i18n }: AstroConfig): SiteLocales {
    if (!i18n) {
        throw new Error("The site needs the `i18n` option in astro.config.mjs");
    }

    const locales = i18n.locales.map((locale) => {
        if (typeof locale !== "string") {
            throw new Error(
                `The language "${locale.path}" in \`i18n.locales\` must be written as a code, such as "en"`
            );
        }
        if (!hasMessages(locale)) {
            throw new Error(
                `The language "${locale}" in \`i18n.locales\` has no messages. Add site/src/lib/locale/messages/${locale}.ts.`
            );
        }
        return locale;
    });
    return { locales, defaultLocale: i18n.defaultLocale };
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

// The module that src/lib/config.ts reads the settings from. Its type is in virtual.d.ts.
function settingsModule(site: SiteConfig) {
    return {
        name: MODULE_ID,
        resolveId: (id: string) => (id === MODULE_ID ? RESOLVED_MODULE_ID : undefined),
        load: (id: string) =>
            id === RESOLVED_MODULE_ID ? `export const siteConfig = ${JSON.stringify(site)};` : undefined,
    };
}

function markdownConfig(site: SiteConfig) {
    // Tells the rehype plugins which spec file, and so which language, they are working on.
    const { versionsDir, locales, defaultLocale } = site;
    const specFiles = { versionsDir, locales, defaultLocale };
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
