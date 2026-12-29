import { defineCollection } from "astro:content";
import { glob } from "astro/loaders";
import { SPECS_BASE } from "./lib/config";
import { ignoredVersionGlobs } from "./lib/specs/paths";

const specs = defineCollection({
    loader: glob({
        base: SPECS_BASE,
        pattern: ["**/*.md", ...ignoredVersionGlobs()],
        generateId: ({ entry }) => entry.replace(/\.md$/, ""),
    }),
});

export const collections = { specs };
