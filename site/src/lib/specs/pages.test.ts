import { describe, expect, it } from "vitest";
import { getAdjacentPages, getPageMarkdownUrl, getPageSections, getVersionPages, type SpecPage } from "./pages";

describe("getPageMarkdownUrl", () => {
    it("mirrors markdown source paths under /resources", () => {
        expect(getPageMarkdownUrl({ kind: "markdown", lang: "en", version: "v0.6.0", page: "types" })).toBe(
            "/resources/v0.6.0/types.md"
        );
        expect(getPageMarkdownUrl({ kind: "markdown", lang: "en", version: "draft", page: "spec" })).toBe(
            "/resources/draft/spec.md"
        );
    });

    it("keeps a translation's language folder", () => {
        expect(getPageMarkdownUrl({ kind: "markdown", lang: "fr", version: "v0.6.0", page: "spec" })).toBe(
            "/resources/v0.6.0/fr/spec.md"
        );
    });

    it("has no markdown URL for the grammar page", () => {
        expect(getPageMarkdownUrl({ kind: "grammar", lang: "en", version: "v0.6.0", page: "grammar" })).toBeUndefined();
    });
});

describe("getVersionPages", () => {
    // Pages come from the files in versions/<version>/ (plus bconf.abnf for the grammar page); nothing lists them by hand.
    const page = (version: string, name: string, lang = "en") => ({ lang, version, page: name }) as SpecPage;
    const names = (pages: SpecPage[]) => pages.map((entry) => entry.page);

    it("keeps only the pages of the given version and language", () => {
        const pages = [
            page("v0.6.0", "spec"),
            page("v0.1.0", "spec"),
            page("v0.6.0", "spec", "fr"),
            page("v0.6.0", "types"),
        ];
        expect(names(getVersionPages(pages, "en", "v0.6.0"))).toEqual(["spec", "types"]);
    });

    it("puts the known pages in order and a new page after them", () => {
        const pages = [
            page("draft", "grammar"),
            page("draft", "schemas"),
            page("draft", "builtins"),
            page("draft", "spec"),
        ];
        expect(names(getVersionPages(pages, "en", "draft"))).toEqual(["spec", "grammar", "builtins", "schemas"]);
    });

    it("leaves out pages a version does not have", () => {
        const pages = [page("v0.1.0", "spec"), page("v0.1.0", "grammar")];
        expect(names(getVersionPages(pages, "en", "v0.1.0"))).toEqual(["spec", "grammar"]);
    });
});

describe("page sections", () => {
    const pagesOf = (...names: string[]) => names.map((page) => ({ page }) as SpecPage);
    const all = pagesOf("spec", "grammar", "builtins", "types", "type-structure");
    const sections = (pages: SpecPage[]) =>
        getPageSections(pages).map(({ page, subpages }) => [page.page, subpages.map((subpage) => subpage.page)]);
    const adjacent = (pages: SpecPage[], current: string) => {
        const { previous, next, nextSection } = getAdjacentPages(pages, current);
        return [previous?.page, next?.page, nextSection?.page];
    };

    it("puts subpages under their page", () => {
        expect(sections(all)).toEqual([
            ["spec", ["grammar"]],
            ["builtins", []],
            ["types", ["type-structure"]],
        ]);
    });

    it("keeps a subpage at the top level in a version without its page", () => {
        expect(sections(pagesOf("spec", "type-structure"))).toEqual([
            ["spec", []],
            ["type-structure", []],
        ]);
    });

    it("links to the next section only when the next page is a subpage", () => {
        expect(adjacent(all, "spec")).toEqual([undefined, "grammar", "builtins"]);
        expect(adjacent(all, "grammar")).toEqual(["spec", "builtins", undefined]);
        expect(adjacent(all, "types")).toEqual(["builtins", "type-structure", undefined]);
        expect(adjacent(all, "type-structure")).toEqual(["types", undefined, undefined]);
        expect(adjacent(all, "missing")).toEqual([undefined, undefined, undefined]);
    });
});
