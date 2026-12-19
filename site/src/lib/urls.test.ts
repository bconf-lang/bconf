import { describe, expect, it } from "vitest";
import {
    absoluteUrl,
    homeUrl,
    repoEditUrl,
    repoFileUrl,
    resourceUrl,
    specUrl,
    specsIndexUrl,
    versionFileUrl,
} from "./urls";

describe("urls", () => {
    it("builds absolute URLs from a path and site URL", () => {
        expect(absoluteUrl("/en/specs", new URL("https://bconf-lang.org"))).toBe("https://bconf-lang.org/en/specs");
        expect(() => absoluteUrl("/en", undefined)).toThrow("The site URL is required to build absolute SEO URLs");
    });

    it("builds home and specs index URLs", () => {
        expect(homeUrl("en")).toBe("/en");
        expect(specsIndexUrl("en")).toBe("/en/specs");
    });

    it("returns the version root for the spec page", () => {
        expect(specUrl({ lang: "en", version: "v0.5.2", page: "spec" })).toBe("/en/specs/v0.5.2");
        expect(specUrl({ lang: "en", version: "draft", page: "spec" })).toBe("/en/specs/draft");
    });

    it("returns a child path for other pages", () => {
        expect(specUrl({ lang: "en", version: "v0.5.2", page: "builtins" })).toBe("/en/specs/v0.5.2/builtins");
        expect(specUrl({ lang: "fr", version: "v0.5.2", page: "types" })).toBe("/fr/specs/v0.5.2/types");
    });

    it("builds resource and version file URLs", () => {
        expect(resourceUrl("LICENSE.txt")).toBe("/resources/LICENSE.txt");
        expect(resourceUrl("logos/bconf.svg")).toBe("/resources/logos/bconf.svg");
        expect(versionFileUrl("v0.5.2", "bconf.abnf")).toBe("/resources/v0.5.2/bconf.abnf");
        expect(versionFileUrl("draft", "fr/spec.md")).toBe("/resources/draft/fr/spec.md");
    });

    it("builds GitHub file URLs", () => {
        expect(repoFileUrl("versions/draft/spec.md")).toBe(
            "https://github.com/bconf-lang/bconf/blob/main/versions/draft/spec.md"
        );
        expect(repoEditUrl("versions/draft/spec.md")).toBe(
            "https://github.com/bconf-lang/bconf/edit/main/versions/draft/spec.md"
        );
    });
});
