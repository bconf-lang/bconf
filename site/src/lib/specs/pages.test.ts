import { describe, expect, it } from "vitest";
import { getPageMarkdownUrl, getVersionPages, type SpecPage } from "./pages";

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
        expect(names(getVersionPages(pages, "en", "draft"))).toEqual(["spec", "builtins", "grammar", "schemas"]);
    });

    it("leaves out pages a version does not have", () => {
        const pages = [page("v0.1.0", "spec"), page("v0.1.0", "grammar")];
        expect(names(getVersionPages(pages, "en", "v0.1.0"))).toEqual(["spec", "grammar"]);
    });
});
