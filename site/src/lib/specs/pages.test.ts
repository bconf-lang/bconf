import { describe, expect, it } from "vitest";
import { getPageMarkdownUrl } from "./pages";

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
