import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { SiteFiles } from "../../../plugins/astro/bconfSite";
import { getRepoRoot } from "../specs/source";
import { absoluteUrl, specUrl } from "../urls";
import { listTestFiles } from "./suite";
import { createZip } from "./zip";

/** The name of the download with the test suite of a version, which is served next to the version's other files. */
export function testArchiveName(version: string): string {
    return `bconf-${version}-tests.zip`;
}

/** The test suite of a version as a zip archive, with the license. `url` and `lang` are for the links to the site. */
export function createTestArchive(site: SiteFiles, version: string, url: URL, lang: string): Uint8Array {
    const folder = testArchiveName(version).replace(/\.zip$/, "");
    const entries = listTestFiles(site, version).map(({ path, filePath }) => {
        const contents = readFileSync(filePath);
        return {
            path: `${folder}/${path}`,
            contents: path.endsWith(".md")
                ? Buffer.from(linkToSite(contents.toString("utf8"), version, url, lang))
                : contents,
        };
    });
    const license = { path: `${folder}/LICENSE`, contents: readFileSync(join(getRepoRoot(site), "LICENSE")) };
    return createZip([license, ...entries]);
}

/** Makes links to the pages of the version, such as `../types.md#details`, work without the files of the version. */
function linkToSite(markdown: string, version: string, url: URL, lang: string): string {
    return markdown.replaceAll(
        /\]\(\.\.\/([\w-]+)\.md(#[^)]*)?\)/g,
        (_, page: string, hash = "") => `](${absoluteUrl(specUrl({ lang, version, page }), url)}${hash})`
    );
}
