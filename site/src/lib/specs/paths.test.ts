import { describe, expect, it } from "vitest";
import { DEFAULT_LOCALE, LOCALES } from "../locale/locales";
import { parseSpecPath, specPagePath } from "./paths";

describe("parseSpecPath", () => {
    it("parses paths with or without .md", () => {
        expect(parseSpecPath("v0.5.2/spec")).toEqual({ version: "v0.5.2", lang: DEFAULT_LOCALE, page: "spec" });
        expect(parseSpecPath("v0.5.2/spec.md")).toEqual({ version: "v0.5.2", lang: DEFAULT_LOCALE, page: "spec" });
        expect(parseSpecPath("draft/types.md")).toEqual({ version: "draft", lang: DEFAULT_LOCALE, page: "types" });
    });

    it("parses an explicit configured locale", () => {
        const locale = LOCALES[0] ?? DEFAULT_LOCALE;
        expect(parseSpecPath(`v0.5.2/${locale}/builtins.md`)).toEqual({
            version: "v0.5.2",
            lang: locale,
            page: "builtins",
        });
    });

    it("accepts plugin locale options", () => {
        expect(parseSpecPath("v0.5.2/fr/spec.md", { locales: ["en", "fr"], defaultLocale: "en" })).toEqual({
            version: "v0.5.2",
            lang: "fr",
            page: "spec",
        });
    });

    it("rejects invalid versions, locales and shapes", () => {
        expect(parseSpecPath("0.5.2/spec")).toBeUndefined();
        expect(parseSpecPath("latest/spec")).toBeUndefined();
        expect(parseSpecPath("v0.5.2/fr/spec")).toBeUndefined();
        expect(parseSpecPath("v0.5.2")).toBeUndefined();
        expect(parseSpecPath("v0.5.2/en/spec/extra")).toBeUndefined();
        expect(parseSpecPath("outside.md")).toBeUndefined();
    });
});

describe("specPagePath", () => {
    it("omits the default language folder and keeps other languages", () => {
        expect(specPagePath({ lang: DEFAULT_LOCALE, page: "spec" })).toBe("spec.md");
        expect(specPagePath({ lang: "fr", page: "spec" })).toBe("fr/spec.md");
    });
});
