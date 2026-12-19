import { describe, expect, it } from "vitest";
import { getPageMarkdownUrl } from "./pages";

describe("getPageMarkdownUrl", () => {
    it("mirrors markdown source paths under /resources", () => {
        expect(getPageMarkdownUrl({ kind: "markdown", sourcePath: "versions/v0.6.0/types.md" })).toBe(
            "/resources/v0.6.0/types.md"
        );
        expect(getPageMarkdownUrl({ kind: "markdown", sourcePath: "versions/draft/spec.md" })).toBe(
            "/resources/draft/spec.md"
        );
    });

    it("keeps a translation's language folder", () => {
        expect(getPageMarkdownUrl({ kind: "markdown", sourcePath: "versions/v0.6.0/fr/spec.md" })).toBe(
            "/resources/v0.6.0/fr/spec.md"
        );
    });

    it("has no markdown URL for the grammar page", () => {
        expect(getPageMarkdownUrl({ kind: "grammar", sourcePath: "versions/v0.6.0/bconf.abnf" })).toBeUndefined();
    });
});
