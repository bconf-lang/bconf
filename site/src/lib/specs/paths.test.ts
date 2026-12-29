import { matchesGlob } from "node:path";
import { describe, expect, it } from "vitest";
import { DEFAULT_LOCALE, LOCALES } from "../locale/locales";
import { ignoredVersionGlobs, isIgnoredVersionPath, parseSpecPath, specPagePath } from "./paths";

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

describe("ignored version paths", () => {
    const ignored = ["notes.md", "examples", "v1.0.0/types.md"];

    it("ignores a path in every version, or in the one version it names", () => {
        expect(isIgnoredVersionPath("draft/notes.md", ignored)).toBe(true);
        expect(isIgnoredVersionPath("v1.0.0/notes.md", ignored)).toBe(true);
        expect(isIgnoredVersionPath("v1.0.0/types.md", ignored)).toBe(true);
        expect(isIgnoredVersionPath("draft/types.md", ignored)).toBe(false);
    });

    it("ignores everything in a folder, but not paths that only start with the same text", () => {
        expect(isIgnoredVersionPath("draft/examples/a/b.md", ignored)).toBe(true);
        expect(isIgnoredVersionPath("draft/examples.md", ignored)).toBe(false);
        expect(isIgnoredVersionPath("draft/fr/notes.md", ignored)).toBe(false);
    });

    it("gives the content collection globs with the same meaning", () => {
        const paths = [
            "draft/notes.md",
            "draft/fr/notes.md",
            "draft/examples/a/b.md",
            "draft/examples.md",
            "v1.0.0/types.md",
            "draft/types.md",
            "notes.md",
        ];
        const globs = ignoredVersionGlobs(ignored).map((glob) => glob.slice(1));
        for (const path of paths) {
            const matches = globs.some((glob) => matchesGlob(path, glob));
            expect([path, matches]).toEqual([path, isIgnoredVersionPath(path, ignored)]);
        }
    });
});
