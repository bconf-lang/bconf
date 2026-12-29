import { matchesGlob } from "node:path";
import { describe, expect, it } from "vitest";
import { ignoredVersionGlobs, isIgnoredVersionPath, parseSpecPath, specPagePath } from "./paths";

const site = { locales: ["en", "fr"], defaultLocale: "en" };

describe("parseSpecPath", () => {
    it("parses paths with or without .md", () => {
        expect(parseSpecPath("v0.5.2/spec", site)).toEqual({ version: "v0.5.2", lang: "en", page: "spec" });
        expect(parseSpecPath("v0.5.2/spec.md", site)).toEqual({ version: "v0.5.2", lang: "en", page: "spec" });
        expect(parseSpecPath("draft/types.md", site)).toEqual({ version: "draft", lang: "en", page: "types" });
    });

    it("parses a language folder", () => {
        expect(parseSpecPath("v0.5.2/fr/spec.md", site)).toEqual({ version: "v0.5.2", lang: "fr", page: "spec" });
        expect(parseSpecPath("v0.5.2/en/builtins.md", site)).toEqual({
            version: "v0.5.2",
            lang: "en",
            page: "builtins",
        });
    });

    it("rejects invalid versions, locales and shapes", () => {
        expect(parseSpecPath("0.5.2/spec", site)).toBeUndefined();
        expect(parseSpecPath("latest/spec", site)).toBeUndefined();
        expect(parseSpecPath("v0.5.2/de/spec", site)).toBeUndefined();
        expect(parseSpecPath("v0.5.2", site)).toBeUndefined();
        expect(parseSpecPath("v0.5.2/en/spec/extra", site)).toBeUndefined();
        expect(parseSpecPath("outside.md", site)).toBeUndefined();
    });
});

describe("specPagePath", () => {
    it("omits the default language folder and keeps other languages", () => {
        expect(specPagePath({ lang: "en", page: "spec" }, site)).toBe("spec.md");
        expect(specPagePath({ lang: "fr", page: "spec" }, site)).toBe("fr/spec.md");
        expect(specPagePath({ lang: "fr", page: "spec" }, { defaultLocale: "fr" })).toBe("spec.md");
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
