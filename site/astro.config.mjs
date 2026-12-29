// @ts-check
import { defineConfig } from "astro/config";
import tailwindcss from "@tailwindcss/vite";
import { bconfSite } from "./plugins/astro/bconfSite.ts";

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
            // Change these together with the version of bconfjs in package.json.
            playground: { version: "v0.7.1", bconfjs: "v0.4.0" },
        }),
    ],
    // Each language needs a messages file in src/lib/locale/messages, such as en.ts.
    i18n: {
        defaultLocale: "en",
        locales: ["en"],
        routing: {
            prefixDefaultLocale: true,
            redirectToDefaultLocale: false,
        },
    },
    vite: {
        plugins: [tailwindcss()],
    },
});
