import { describe, expect, it } from "vitest";
import { DEFAULT_LOCALE, LOCALES } from "../locale/locales";
import { getLanguagesWithSpecs, getSpecLanguage, getVersionsForLang, hasSpecPage, parseSpecId } from "./entries";
import type { SpecMeta } from "./paths";

function meta(lang: string, version: string, page: string): SpecMeta {
    return { lang, version, page };
}

describe("parseSpecId", () => {
    it("parses a default-language spec id", () => {
        expect(parseSpecId("v0.5.2/spec")).toEqual({ version: "v0.5.2", lang: DEFAULT_LOCALE, page: "spec" });
        expect(parseSpecId("draft/types")).toEqual({ version: "draft", lang: DEFAULT_LOCALE, page: "types" });
    });

    it("parses an explicit configured locale", () => {
        const locale = LOCALES[0] ?? DEFAULT_LOCALE;
        expect(parseSpecId(`v0.5.2/${locale}/builtins`)).toEqual({
            version: "v0.5.2",
            lang: locale,
            page: "builtins",
        });
    });

    it("rejects invalid versions", () => {
        expect(() => parseSpecId("0.5.2/spec")).toThrow(
            'Spec folder "versions/0.5.2" must be named "draft" or "v<major>.<minor>.<patch>"'
        );
        expect(() => parseSpecId("latest/spec")).toThrow('Spec folder "versions/latest"');
    });

    it("rejects unexpected ids", () => {
        expect(() => parseSpecId("v0.5.2/fr/spec")).toThrow('Unexpected spec content id "v0.5.2/fr/spec"');
        expect(() => parseSpecId("v0.5.2")).toThrow('Unexpected spec content id "v0.5.2"');
        expect(() => parseSpecId("v0.5.2/en/spec/extra")).toThrow('Unexpected spec content id "v0.5.2/en/spec/extra"');
    });
});

describe("hasSpecPage", () => {
    const specs = [meta("en", "v0.5.2", "spec"), meta("en", "v0.5.2", "builtins"), meta("en", "v0.5.1", "spec")];

    it("matches language, version and page", () => {
        expect(hasSpecPage(specs, "en", "v0.5.2", "builtins")).toBe(true);
        expect(hasSpecPage(specs, "en", "v0.5.2", "types")).toBe(false);
        expect(hasSpecPage(specs, "en", "v0.5.1", "builtins")).toBe(false);
        expect(hasSpecPage(specs, "fr", "v0.5.2", "spec")).toBe(false);
    });
});

describe("getVersionsForLang", () => {
    const specs = [
        meta("en", "v0.5.2", "spec"),
        meta("en", "v0.5.2", "builtins"),
        meta("en", "draft", "spec"),
        meta("fr", "v0.5.2", "spec"),
        meta("en", "v0.5.1", "spec"),
    ];

    it("returns unique versions for one language in encounter order", () => {
        expect(getVersionsForLang(specs, "en")).toEqual(["v0.5.2", "draft", "v0.5.1"]);
        expect(getVersionsForLang(specs, "fr")).toEqual(["v0.5.2"]);
    });

    it("returns an empty list for a language without specs", () => {
        expect(getVersionsForLang(specs, "de")).toEqual([]);
        expect(getVersionsForLang([], "en")).toEqual([]);
    });
});

describe("getLanguagesWithSpecs", () => {
    it("lists configured locales that have specs in configured order", () => {
        const specs = [
            ...LOCALES.map((lang) => meta(lang, "v0.5.2", "spec")),
            meta("zz", "v0.5.2", "spec"),
            meta("aa", "v0.5.2", "spec"),
            meta("zz", "v0.5.2", "builtins"),
        ];

        expect(getLanguagesWithSpecs(specs)).toEqual([...LOCALES]);
    });

    it("omits languages without configured specs", () => {
        expect(getLanguagesWithSpecs([meta("xx", "v0.5.2", "spec")])).toEqual([]);
        expect(getLanguagesWithSpecs([])).toEqual([]);
    });
});

describe("getSpecLanguage", () => {
    const specs = LOCALES.map((lang) => meta(lang, "v0.5.2", "spec"));

    it("keeps a language that has specs", () => {
        for (const lang of LOCALES) {
            expect(getSpecLanguage(specs, lang)).toBe(lang);
        }
    });

    it("falls back to the default language when the language has no specs", () => {
        expect(getSpecLanguage(specs, "xx")).toBe(DEFAULT_LOCALE);
        expect(getSpecLanguage([], "xx")).toBe(DEFAULT_LOCALE);
    });
});
