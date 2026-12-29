import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import type { Loader } from "astro/loaders";
import type { SiteFiles } from "../../../plugins/astro/bconfSite";
import { listTestFiles, listTestVersions } from "./suite";

const README = "README.md";
const HEADING = "## Format";

/** The part of a suite's README that describes the format, so that the site does not need its own description. */
export function readFormat(readme: string): string {
    const sections = readme.split(/^(?=## )/m);
    const format = sections.find((section) => section.startsWith(`${HEADING}\n`));
    if (!format) {
        throw new Error(`The README of a test suite needs a "${HEADING}" section`);
    }
    return format.trim();
}

/** Loads the description of the format of each test suite, with the version as its id. */
export function testFormatLoader(site: SiteFiles): Loader {
    return {
        name: "test-formats",
        load: async ({ store, renderMarkdown, watcher }) => {
            async function load(): Promise<void> {
                store.clear();
                for (const version of listTestVersions(site)) {
                    const readme = listTestFiles(site, version).find(({ path }) => path === README);
                    if (!readme) {
                        throw new Error(`The test suite of ${version} has no ${README}`);
                    }
                    const body = readFormat(readFileSync(readme.filePath, "utf8"));
                    const rendered = await renderMarkdown(body, { fileURL: pathToFileURL(readme.filePath) });
                    store.set({ id: version, data: {}, body, rendered });
                }
            }

            await load();
            watcher?.on("change", (path) => {
                if (path.endsWith(README)) {
                    void load();
                }
            });
        },
    };
}
