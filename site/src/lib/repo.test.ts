import { describe, expect, it } from "vitest";
import { repoEditUrl, repoFileUrl } from "./repo";

describe("repository URLs", () => {
    it("builds GitHub file URLs from the repository in astro.config.mjs", () => {
        expect(repoFileUrl("versions/draft/spec.md")).toBe(
            "https://github.com/bconf-lang/bconf/blob/main/versions/draft/spec.md"
        );
        expect(repoEditUrl("versions/draft/spec.md")).toBe(
            "https://github.com/bconf-lang/bconf/edit/main/versions/draft/spec.md"
        );
    });
});
