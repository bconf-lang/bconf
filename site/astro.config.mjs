// @ts-check
import { defineConfig } from "astro/config";
import { unified } from "@astrojs/markdown-remark";
import { rehypeHeadingIds } from "@astrojs/markdown-remark";
import tailwindcss from "@tailwindcss/vite";
import { rehypeRemoveLeadingH1 } from "./plugins/rehype/removeLeadingH1.ts";
import { rehypeSelfLinkHeadings } from "./plugins/rehype/selfLinkHeadings.ts";
import { rehypeRewriteLinks } from "./plugins/rehype/rewriteLinks.ts";
import { rehypeCodeCopy } from "./plugins/rehype/codeCopy.ts";
import { DEFAULT_LOCALE, LOCALES } from "./src/lib/locale/locales.ts";
import { format } from "./src/lib/locale/format.ts";
import { getMessages } from "./src/lib/locale/messages/index.ts";
import { getVersionsDir, loadBconfGrammar } from "./src/lib/specs/source.ts";
import { bconfThemes } from "./src/lib/code/themes.ts";

const bconfTmLang = loadBconfGrammar();
const versionsDir = getVersionsDir();
// Tells the rehype plugins which spec file, and so which language, they are working on.
const specFiles = { versionsDir, locales: LOCALES, defaultLocale: DEFAULT_LOCALE };

// https://astro.build/config
export default defineConfig({
    site: "https://bconf-lang.org",
    output: "static",
    trailingSlash: "never",
    markdown: {
        processor: unified({
            rehypePlugins: [
                rehypeHeadingIds,
                rehypeRemoveLeadingH1,
                [rehypeRewriteLinks, specFiles],
                [
                    rehypeSelfLinkHeadings,
                    {
                        ...specFiles,
                        label: (/** @type {string} */ lang, /** @type {string} */ title) =>
                            format(getMessages(lang).spec.linkTo, { title }),
                    },
                ],
                [
                    rehypeCodeCopy,
                    {
                        ...specFiles,
                        labels: (/** @type {string} */ lang) => getMessages(lang).spec.copy,
                    },
                ],
            ],
        }),
        shikiConfig: {
            themes: bconfThemes,
            defaultColor: false,
            langs: [bconfTmLang],
        },
    },
    i18n: {
        defaultLocale: DEFAULT_LOCALE,
        locales: LOCALES,
        routing: {
            prefixDefaultLocale: true,
            redirectToDefaultLocale: false,
        },
    },
    vite: {
        plugins: [tailwindcss()],
    },
});
