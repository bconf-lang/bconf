import { defineCollection } from "astro:content";
import { glob } from "astro/loaders";
import { siteConfig } from "./lib/config";
import { ignoredVersionGlobs, TESTS_FOLDER } from "./lib/specs/paths";
import { testFormatLoader } from "./lib/tests/format";

const specs = defineCollection({
    loader: glob({
        base: siteConfig.versionsDir,
        pattern: ["**/*.md", `!*/${TESTS_FOLDER}/**`, ...ignoredVersionGlobs(siteConfig.ignored)],
        generateId: ({ entry }) => entry.replace(/\.md$/, ""),
    }),
});

// The description of the test suite's format, by version.
const testFormats = defineCollection({ loader: testFormatLoader(siteConfig) });

export const collections = { specs, testFormats };
