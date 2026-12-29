// @ts-check
import { defineConfig } from "astro/config";
import tailwindcss from "@tailwindcss/vite";
import { bconfSite } from "./plugins/astro/bconfSite.ts";
import { DEFAULT_LOCALE, LOCALES } from "./src/lib/locale/locales.ts";

// https://astro.build/config
export default defineConfig({
    site: "https://bconf-lang.org",
    output: "static",
    trailingSlash: "never",
    integrations: [
        bconfSite({
            repo: "https://github.com/bconf-lang/bconf",
            versions: "../versions",
            pages: [
                { page: "spec", subpages: ["grammar"] },
                { page: "builtins" },
                { page: "types", subpages: ["type-structure"] },
            ],
            // Files and folders in `versions` to leave out of the site, such as "notes.md" or "draft/examples".
            ignored: [],
        }),
    ],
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
