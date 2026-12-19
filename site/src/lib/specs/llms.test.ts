import { describe, expect, it } from "vitest";
import { buildLlmsTxt } from "./llms";
import type { SpecPage } from "./pages";

const site = new URL("https://bconf-lang.org");
const labels: Record<string, string> = {
    spec: "Language",
    builtins: "Built-ins",
    types: "Types",
    grammar: "Grammar",
};

function specPage(
    version: string,
    page: string,
    kind: SpecPage["kind"] = page === "grammar" ? "grammar" : "markdown",
    lang = "en"
): SpecPage {
    const folder = lang === "en" ? version : `${version}/${lang}`;
    return {
        lang,
        version,
        page,
        kind,
        label: labels[page] ?? page,
        url: `/${lang}/specs/${version}${page === "spec" ? "" : `/${page}`}`,
        title: `bconf ${version} · ${page}`,
        sourcePath: kind === "grammar" ? `versions/${version}/bconf.abnf` : `versions/${folder}/${page}.md`,
    };
}

describe("buildLlmsTxt", () => {
    it("indexes the latest release and older versions", () => {
        const pages = [
            specPage("v0.6.0", "types"),
            specPage("v0.6.0", "spec"),
            specPage("v0.6.0", "builtins"),
            specPage("v0.6.0", "grammar"),
            specPage("draft", "spec"),
            specPage("v0.5.2", "spec"),
            specPage("v0.5.1", "spec"),
            specPage("v0.6.0", "spec", "markdown", "fr"),
        ];

        expect(buildLlmsTxt({ pages, site })).toBe(`# bconf

> A data-serialization format for better configuration files. The specification is written in Markdown; fetch the .md files below instead of the HTML pages. Links inside each file are relative and resolve against its URL.

Latest release: v0.6.0

## Specification (v0.6.0)
- [Specification](https://bconf-lang.org/resources/v0.6.0/spec.md)
- [Built-ins](https://bconf-lang.org/resources/v0.6.0/builtins.md)
- [Types](https://bconf-lang.org/resources/v0.6.0/types.md)
- [Grammar (ABNF)](https://bconf-lang.org/resources/v0.6.0/bconf.abnf)

## Other versions
- [draft](https://bconf-lang.org/resources/draft/spec.md): unreleased, may change
- [v0.5.2](https://bconf-lang.org/resources/v0.5.2/spec.md)
- [v0.5.1](https://bconf-lang.org/resources/v0.5.1/spec.md)
`);
    });

    it("skips files a version does not have", () => {
        const pages = [specPage("v0.5.2", "spec"), specPage("v0.5.1", "spec")];
        const text = buildLlmsTxt({ pages, site });
        expect(text).toContain("- [Specification](https://bconf-lang.org/resources/v0.5.2/spec.md)");
        expect(text).not.toContain("ABNF");
        expect(text).not.toContain("draft");
    });

    it("lists only the primary version when there are no others", () => {
        const pages = [specPage("v0.5.2", "spec")];
        const text = buildLlmsTxt({ pages, site });
        expect(text).toContain("## Specification (v0.5.2)");
        expect(text).not.toContain("## Other versions");
    });
});
