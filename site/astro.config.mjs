// @ts-check
import { defineConfig } from "astro/config";
import { unified } from "@astrojs/markdown-remark";
import { rehypeHeadingIds } from "@astrojs/markdown-remark";
import tailwindcss from "@tailwindcss/vite";
import { rehypeSelfLinkHeadings } from "./plugins/rehype/selfLinkHeadings.js";
import { rehypeRewriteLinks } from "./plugins/rehype/rewriteLinks.js";
import { rehypeCodeCopy } from "./plugins/rehype/codeCopy.js";
import { DEFAULT_LOCALE, LOCALES } from "./src/lib/config.ts";
import { getMessages } from "./src/lib/locale/messages/index.ts";
import { getVersionsDir, loadBconfGrammar } from "./src/lib/specs/files.js";

const bconfTmLang = loadBconfGrammar();
const versionsDir = getVersionsDir();

// https://astro.build/config
export default defineConfig({
    site: "https://bconf-lang.org",
    output: "static",
    trailingSlash: "never",
    markdown: {
        processor: unified({
            rehypePlugins: [
                rehypeHeadingIds,
                [rehypeRewriteLinks, { versionsDir, locales: LOCALES, defaultLocale: DEFAULT_LOCALE }],
                rehypeSelfLinkHeadings,
                [
                    rehypeCodeCopy,
                    {
                        versionsDir,
                        locales: LOCALES,
                        defaultLocale: DEFAULT_LOCALE,
                        labels: (/** @type {string} */ lang) => getMessages(lang).spec.copy,
                    },
                ],
            ],
        }),
        shikiConfig: {
            theme: "monokai",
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
