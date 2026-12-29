import { describe, expect, it } from "vitest";
import { siteConfig } from "../config";
import { describeUnaccountedFiles, findUnaccountedFiles, formatUnaccountedFiles } from "./unaccounted";

const accountedFor = {
    pages: ["spec", "types", "unlabelled"],
    pageLabels: { spec: "Language", types: "Types", unordered: "Unordered" },
    fileLabels: { "bconf.abnf": "ABNF grammar" },
    locales: ["en"],
    defaultLocale: "en",
};

function find(versionPaths: string[], servedPaths: string[] = []) {
    return Object.fromEntries(
        findUnaccountedFiles(versionPaths, servedPaths, accountedFor).map(({ problem, files }) => [problem, files])
    );
}

describe("findUnaccountedFiles", () => {
    it("accepts files with a place and a label", () => {
        expect(
            find(["draft/spec.md", "v1.0.0/types.md", "draft/bconf.abnf"], ["draft/spec.md", "LICENSE.txt"])
        ).toEqual({});
    });

    it("reports pages without a place in the navigation or without a label", () => {
        expect(find(["draft/unordered.md", "draft/unlabelled.md", "v1.0.0/new.md"])).toEqual({
            "Pages with no place in the navigation": ["versions/draft/unordered.md", "versions/v1.0.0/new.md"],
            "Pages with no label": ["versions/draft/unlabelled.md", "versions/v1.0.0/new.md"],
        });
    });

    it("reports supporting files without a label", () => {
        expect(find(["draft/new.bconf", "draft/img/bconf.abnf"])).toEqual({
            "Files with no label in the list of resources": [
                "versions/draft/new.bconf",
                "versions/draft/img/bconf.abnf",
            ],
        });
    });

    it("reports files in a place the site does not read", () => {
        expect(find(["README.md", "draft/notes/spec.md"])).toEqual({
            "Not in a place the site reads": ["versions/README.md", "versions/draft/notes/spec.md"],
        });
    });

    it("reports test folders without a place or label, and test files that are not shown", () => {
        expect(find(["draft/tests/README.md", "draft/tests/spec/a.json", "draft/tests/a.json"])).toEqual({
            "Pages with no place in the navigation": ["versions/draft/tests", "versions/draft/tests/spec"],
            "Pages with no label": ["versions/draft/tests", "versions/draft/tests/spec"],
            "Test files that the site does not show": ["versions/draft/tests/a.json"],
        });
    });

    it("reports served files of an unknown type, wherever they come from", () => {
        expect(find([], ["logos/bconf.svg", "logos/bconf.webm"])).toEqual({
            "Resources with an unknown file type": ["/resources/logos/bconf.webm"],
        });
    });
});

describe("formatUnaccountedFiles", () => {
    it("counts each file once and says how to fix or ignore it", () => {
        const message = formatUnaccountedFiles(findUnaccountedFiles(["draft/new.md"], [], accountedFor));
        expect(message).toContain("1 file is not accounted for.");
        expect(message).toContain("  - versions/draft/new.md\n  Add them to specPages");
        expect(message).toContain("`ignored` in site/astro.config.mjs");
    });
});

describe("describeUnaccountedFiles", () => {
    it("finds nothing in this repository", () => {
        expect(describeUnaccountedFiles(siteConfig)).toBeUndefined();
    });
});
