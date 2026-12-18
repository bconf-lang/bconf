import { defineCollection } from "astro:content";
import { glob } from "astro/loaders";
import { SPECS_BASE } from "./lib/specs/config";

const specs = defineCollection({
    loader: glob({
        base: SPECS_BASE,
        pattern: "**/*.md",
        generateId: ({ entry }) => entry.replace(/\.md$/, ""),
    }),
});

export const collections = { specs };
