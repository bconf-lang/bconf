import { describe, expect, it } from "vitest";
import {
    getHomeSeoForPages,
    getSpecSeoForPages,
    getVersionsSeoForPages,
    getXDefault,
    type SeoAlternate,
} from "@lib/seo";
import { DEFAULT_LOCALE, LOCALES } from "@lib/specs/config";
import type { SpecPage } from "@lib/specs/pages";

const site = new URL("https://bconf-lang.org");

function specPage(lang: string, version: string, page: string): SpecPage {
    return {
        lang,
        version,
        page,
        kind: page === "grammar" ? "grammar" : "markdown",
        label: page,
        url: `/${lang}/specs/${version}${page === "spec" ? "" : `/${page}`}`,
        title: `bconf ${version} · ${page}`,
        sourcePath: `versions/${version}/${page}.md`,
    };
}

const enPages = [
    specPage("en", "v0.5.2", "spec"),
    specPage("en", "v0.5.2", "builtins"),
    specPage("en", "v0.5.2", "types"),
    specPage("en", "v0.5.1", "spec"),
    specPage("en", "v0.5.1", "builtins"),
];

describe("SEO pure builders", () => {
    it("builds absolute canonical URLs with no trailing slash", () => {
        const home = getHomeSeoForPages(enPages, "en", site);
        expect(home.canonical).toBe("https://bconf-lang.org/en");
        expect(home.canonical.endsWith("/")).toBe(false);

        const versions = getVersionsSeoForPages(enPages, "en", site);
        expect(versions.canonical).toBe("https://bconf-lang.org/en/specs");
        expect(versions.canonical.endsWith("/")).toBe(false);

        const spec = getSpecSeoForPages(enPages, { lang: "en", version: "v0.5.2", page: "builtins" }, site);
        expect(spec.canonical).toBe("https://bconf-lang.org/en/specs/v0.5.2/builtins");
        expect(spec.canonical.endsWith("/")).toBe(false);
    });

    it("lists home alternates for every configured language with specs", () => {
        const pages = [
            ...LOCALES.flatMap((lang) => [specPage(lang, "v0.5.2", "spec"), specPage(lang, "v0.5.2", "types")]),
            specPage("xx", "v0.5.2", "spec"),
        ];

        expect(getHomeSeoForPages(pages, DEFAULT_LOCALE, site)).toEqual({
            canonical: `https://bconf-lang.org/${DEFAULT_LOCALE}`,
            alternates: LOCALES.map((lang) => ({ lang, href: `https://bconf-lang.org/${lang}` })),
        });
    });

    it("lists versions alternates for every configured language with specs", () => {
        const pages = [
            ...LOCALES.flatMap((lang) => [specPage(lang, "v0.5.2", "spec"), specPage(lang, "draft", "types")]),
            specPage("xx", "v0.5.2", "spec"),
        ];

        expect(getVersionsSeoForPages(pages, DEFAULT_LOCALE, site)).toEqual({
            canonical: `https://bconf-lang.org/${DEFAULT_LOCALE}/specs`,
            alternates: LOCALES.map((lang) => ({
                lang,
                href: `https://bconf-lang.org/${lang}/specs`,
            })),
        });
    });

    it("lists spec-page alternates only for languages that have that page", () => {
        const page = { lang: "en", version: "v0.5.2", page: "builtins" };
        expect(getSpecSeoForPages(enPages, page, site)).toEqual({
            canonical: "https://bconf-lang.org/en/specs/v0.5.2/builtins",
            alternates: [{ lang: "en", href: "https://bconf-lang.org/en/specs/v0.5.2/builtins" }],
        });
    });

    it("throws when the site URL is missing", () => {
        expect(() => getHomeSeoForPages(enPages, "en", undefined)).toThrow(
            "The site URL is required to build absolute SEO URLs"
        );
        expect(() => getVersionsSeoForPages(enPages, "en", undefined)).toThrow(
            "The site URL is required to build absolute SEO URLs"
        );
        expect(() =>
            getSpecSeoForPages(enPages, { lang: "en", version: "v0.5.2", page: "builtins" }, undefined)
        ).toThrow("The site URL is required to build absolute SEO URLs");
    });

    it("throws when there is no SEO entry for the requested language", () => {
        expect(() => getHomeSeoForPages(enPages, "fr", site)).toThrow('No SEO entry for language "fr"');
    });
});

describe("getXDefault", () => {
    const alternates: SeoAlternate[] = [
        { lang: "fr", href: "https://bconf-lang.org/fr" },
        { lang: DEFAULT_LOCALE, href: "https://bconf-lang.org/en" },
        { lang: "de", href: "https://bconf-lang.org/de" },
    ];

    it("chooses the default locale", () => {
        expect(getXDefault(alternates)).toEqual({ lang: DEFAULT_LOCALE, href: "https://bconf-lang.org/en" });
    });

    it("returns undefined when the default locale is absent", () => {
        expect(getXDefault([{ lang: "fr", href: "https://bconf-lang.org/fr" }])).toBeUndefined();
        expect(getXDefault([])).toBeUndefined();
    });
});
