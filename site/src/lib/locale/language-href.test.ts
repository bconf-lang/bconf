import { describe, expect, it } from "vitest";
import { languageHref } from "./language-href";
import type { SpecMeta } from "../specs/paths";

function meta(lang: string, version: string, page: string): SpecMeta {
    return { lang, version, page };
}

describe("languageHref", () => {
    const specs = [
        meta("en", "v0.6.0", "spec"),
        meta("en", "v0.6.0", "builtins"),
        meta("fr", "v0.6.0", "spec"),
        meta("fr", "v0.6.0", "builtins"),
        meta("de", "v0.5.0", "spec"),
        meta("de", "draft", "spec"),
        meta("ja", "draft", "spec"),
    ];

    it("keeps the same page and version when the other language has it", () => {
        expect(languageHref(specs, "fr", meta("en", "v0.6.0", "builtins"))).toBe("/fr/specs/v0.6.0/builtins");
        expect(languageHref(specs, "en", meta("fr", "v0.6.0", "builtins"))).toBe("/en/specs/v0.6.0/builtins");
    });

    it("falls back to the language's latest spec root when the page is missing", () => {
        expect(languageHref(specs, "de", meta("en", "v0.6.0", "builtins"))).toBe("/de/specs/v0.5.0");
        expect(languageHref(specs, "ja", meta("en", "v0.6.0", "builtins"))).toBe("/ja/specs/draft");
    });

    it("uses the latest spec root when there is no current page", () => {
        expect(languageHref(specs, "fr")).toBe("/fr/specs/v0.6.0");
        expect(languageHref(specs, "de")).toBe("/de/specs/v0.5.0");
        expect(languageHref(specs, "ja")).toBe("/ja/specs/draft");
    });

    it("falls back to the specs index when the language has no spec pages", () => {
        expect(languageHref(specs, "es", meta("en", "v0.6.0", "builtins"))).toBe("/es/specs");
        expect(languageHref(specs, "es")).toBe("/es/specs");
    });
});
