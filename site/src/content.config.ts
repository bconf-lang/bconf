import { defineCollection } from "astro:content";
import { glob } from "astro/loaders";
import { siteConfig } from "./lib/config";
import { ignoredVersionGlobs } from "./lib/specs/paths";

const specs = defineCollection({
    loader: glob({
        base: siteConfig.versionsDir,
        pattern: ["**/*.md", ...ignoredVersionGlobs(siteConfig.ignored)],
        generateId: ({ entry }) => entry.replace(/\.md$/, ""),
    }),
});

export const collections = { specs };
