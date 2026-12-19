import { describe, expect, it } from "vitest";
import {
    collectEntries,
    groupEntries,
    MAX_ENTRIES,
    MAX_ENTRIES_PER_PAGE,
    toEntries,
    toSiteUrl,
    type PagefindResultData,
    type PagefindSearchResponse,
    type SearchEntry,
} from "./pagefind";

const result = (data: PagefindResultData): PagefindSearchResponse["results"][number] => ({
    data: async () => data,
});

describe("toSiteUrl", () => {
    it("removes the trailing slash before a hash or the end of the URL", () => {
        expect(toSiteUrl("/en/specs/draft/builtins/#ref")).toBe("/en/specs/draft/builtins#ref");
        expect(toSiteUrl("/en/specs/draft/builtins/")).toBe("/en/specs/draft/builtins");
        expect(toSiteUrl("/en/specs/draft/builtins")).toBe("/en/specs/draft/builtins");
    });
});

describe("toEntries", () => {
    it("maps matching sub-results to entries with the page label and version", () => {
        expect(
            toEntries(
                {
                    url: "/en/specs/draft/builtins/",
                    excerpt: "page excerpt",
                    meta: { label: "Built-ins", title: "bconf draft · Built-ins" },
                    sub_results: [
                        {
                            title: "Import paths",
                            url: "/en/specs/draft/builtins/#import",
                            excerpt: "An <mark>import</mark> path",
                        },
                        { title: "Empty", url: "/en/specs/draft/builtins/#empty", excerpt: "" },
                    ],
                },
                "draft"
            )
        ).toEqual([
            {
                label: "Built-ins",
                version: "draft",
                heading: "Import paths",
                excerpt: "An <mark>import</mark> path",
                url: "/en/specs/draft/builtins#import",
            },
        ]);
    });

    it("uses the result meta version and falls back to the filtered version", () => {
        const base: PagefindResultData = {
            url: "/en/specs/v0.6.0/types/",
            excerpt: "<mark>type</mark>",
            meta: { label: "Types", title: "bconf v0.6.0 · Types", version: "v0.6.0" },
        };

        expect(toEntries(base, "draft")[0]?.version).toBe("v0.6.0");
        expect(toEntries({ ...base, meta: { label: "Types" } }, "draft")[0]).toMatchObject({
            heading: "Types",
            version: "draft",
            url: "/en/specs/v0.6.0/types",
        });
    });

    it("returns no entries when neither sub-results nor a page excerpt exist", () => {
        expect(toEntries({ url: "/en/specs/draft/", excerpt: "", meta: { label: "Language" } }, "draft")).toEqual([]);
        expect(toEntries({ url: "", excerpt: "text", meta: {} }, "draft")).toEqual([]);
    });
});

describe("collectEntries", () => {
    it("skips results whose data fails and caps the number of entries", async () => {
        const failing = {
            data: async (): Promise<PagefindResultData> => {
                throw new Error("gone");
            },
        };
        const many = (page: string) =>
            Array.from({ length: 20 }, (_, index) => ({
                title: `${page} ${index}`,
                url: `/en/specs/draft/${page}/#h${index}`,
                excerpt: `match ${index}`,
                // Section 7 has the most matches, so it must survive the per-page cap.
                locations: index === 7 ? [1, 2, 3] : [1],
            }));
        const pages = ["builtins", "types", "grammar", "spec"];
        const response: PagefindSearchResponse = {
            results: [
                failing,
                ...pages.map((page) =>
                    result({
                        url: `/en/specs/draft/${page}/`,
                        excerpt: "",
                        meta: { label: page, version: "draft" },
                        sub_results: many(page),
                    })
                ),
            ],
        };

        const entries = await collectEntries(response, "draft");

        expect(entries).toHaveLength(MAX_ENTRIES);
        // Each page keeps its best sections, in document order, so one page cannot fill every row.
        expect(entries.slice(0, MAX_ENTRIES_PER_PAGE).map((entry) => entry.heading)).toEqual([
            "builtins 0",
            "builtins 1",
            "builtins 2",
            "builtins 7",
        ]);
        expect(new Set(entries.map((entry) => entry.label))).toEqual(new Set(["builtins", "types", "grammar"]));
    });

    it("only asks Pagefind for the top page results", async () => {
        let calls = 0;
        const response: PagefindSearchResponse = {
            results: Array.from({ length: 12 }, (_, index) => ({
                data: async () => {
                    calls++;
                    return {
                        url: `/en/specs/draft/page-${index}/`,
                        excerpt: "text",
                        meta: { label: `Page ${index}` },
                    };
                },
            })),
        };

        await collectEntries(response, "draft");

        expect(calls).toBe(8);
    });
});

describe("groupEntries", () => {
    const entry = (label: string, version: string, heading: string): SearchEntry => ({
        label,
        version,
        heading,
        excerpt: heading,
        url: `/en/specs/${version}/${label}#${heading}`,
    });

    it("groups by page label and version in first-seen order", () => {
        const groups = groupEntries([
            entry("Built-ins", "v0.6.0", "@import"),
            entry("Built-ins", "v0.6.0", "@export"),
            entry("Built-ins", "draft", "@import"),
            entry("Types", "v0.6.0", "@type"),
            entry("Built-ins", "v0.6.0", "Import paths"),
        ]);

        expect(groups.map((group) => [group.label, group.version, group.entries.map((item) => item.heading)])).toEqual([
            ["Built-ins", "v0.6.0", ["@import", "@export", "Import paths"]],
            ["Built-ins", "draft", ["@import"]],
            ["Types", "v0.6.0", ["@type"]],
        ]);
    });

    it("returns no groups for no entries", () => {
        expect(groupEntries([])).toEqual([]);
    });
});
