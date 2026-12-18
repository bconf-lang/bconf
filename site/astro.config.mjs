// @ts-check
import { defineConfig } from "astro/config";
import { unified } from "@astrojs/markdown-remark";
import { rehypeHeadingIds } from "@astrojs/markdown-remark";
import tailwindcss from "@tailwindcss/vite";
import { buildReport } from "./plugins/build-report.js";
import { rehypeSelfLinkHeadings } from "./plugins/rehype/selfLinkHeadings.js";
import { rehypeRewriteLinks } from "./plugins/rehype/rewriteLinks.js";
import { DEFAULT_LOCALE, LOCALES } from "./src/lib/specs/config.ts";
import { getVersionsDir, loadBconfGrammar } from "./src/lib/specs/files.js";

const bconfTmLang = loadBconfGrammar();
const versionsDir = getVersionsDir();

// https://astro.build/config
export default defineConfig({
    site: "https://bconf-lang.org",
    output: "static",
    trailingSlash: "never",
    integrations: [buildReport({ locales: LOCALES, defaultLocale: DEFAULT_LOCALE })],
    markdown: {
        processor: unified({
            rehypePlugins: [
                rehypeHeadingIds,
                [rehypeRewriteLinks, { versionsDir, locales: LOCALES, defaultLocale: DEFAULT_LOCALE }],
                rehypeSelfLinkHeadings,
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
