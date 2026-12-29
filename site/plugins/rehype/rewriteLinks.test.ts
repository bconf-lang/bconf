import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, describe, expect, it } from "vitest";
import { rehypeRewriteLinks } from "./rewriteLinks.ts";

type HastNode = {
    type: string;
    tagName?: string;
    value?: string;
    properties?: Record<string, unknown>;
    children?: HastNode[];
};

const versionsDir = mkdtempSync(join(tmpdir(), "bconf-rewrite-links-"));

function write(relativePath: string, contents = "") {
    const filePath = join(versionsDir, relativePath);
    mkdirSync(join(filePath, ".."), { recursive: true });
    writeFileSync(filePath, contents);
}

write("v0.5.2/spec.md", "# bconf v0.5.2\n");
write("v0.5.2/builtins.md", "# Built-ins\n");
write("v0.5.2/bconf.abnf", "spec = 1*WSP\n");
write("v0.5.2/fr/spec.md", "# bconf v0.5.2 (fr)\n");
write("v0.5.2/fr/types.md", "# Types (fr)\n");
write("v0.5.2/.secret.txt", "hidden\n");
write("v0.5.2/.notes.md", "# Hidden\n");
write("v1.0.0/spec.md", "# bconf v1.0.0\n");
write("v1.0.0/img/fig.png", "png\n");
write("draft/spec.md", "# bconf draft\n");
write("draft/types.md", "# Types (draft)\n");

afterAll(() => {
    rmSync(versionsDir, { recursive: true, force: true });
});

const options = { versionsDir, locales: ["en", "fr"], defaultLocale: "en" };
const releaseSpec = join(versionsDir, "v0.5.2", "spec.md");

function rewrite(href: string, filePath = releaseSpec, pluginOptions = options): string {
    const tree: HastNode = {
        type: "root",
        children: [
            {
                type: "element",
                tagName: "a",
                properties: { href },
                children: [{ type: "text", value: "link" }],
            },
        ],
    };

    const transformer = rehypeRewriteLinks(pluginOptions);
    transformer(tree, { path: filePath });

    return tree.children?.[0]?.properties?.href as string;
}

function rewriteImage(src: string, filePath: string, pluginOptions = options): string {
    const tree: HastNode = {
        type: "root",
        children: [
            {
                type: "element",
                tagName: "img",
                properties: { src },
                children: [],
            },
        ],
    };

    const transformer = rehypeRewriteLinks(pluginOptions);
    transformer(tree, { path: filePath });

    return tree.children?.[0]?.properties?.src as string;
}

describe("rehypeRewriteLinks", () => {
    it("rewrites a relative link to another markdown page to the site URL", () => {
        expect(rewrite("builtins.md")).toBe("/en/specs/v0.5.2/builtins");
        expect(rewrite("../draft/types.md")).toBe("/en/specs/draft/types");
    });

    it("rewrites a link to a non-markdown file to /resources", () => {
        expect(rewrite("bconf.abnf")).toBe("/resources/v0.5.2/bconf.abnf");
    });

    it("rewrites a nested asset link to /resources", () => {
        const v1Spec = join(versionsDir, "v1.0.0", "spec.md");
        expect(rewrite("img/fig.png", v1Spec)).toBe("/resources/v1.0.0/img/fig.png");
        expect(rewrite("../v1.0.0/img/fig.png")).toBe("/resources/v1.0.0/img/fig.png");
    });

    it("rewrites a relative image source to /resources", () => {
        const v1Spec = join(versionsDir, "v1.0.0", "spec.md");
        expect(rewriteImage("img/fig.png", v1Spec)).toBe("/resources/v1.0.0/img/fig.png");
        expect(rewriteImage("https://example.com/fig.png", v1Spec)).toBe("https://example.com/fig.png");
    });

    it("rejects a link to a hidden file the catalog does not serve", () => {
        expect(() => rewrite(".secret.txt")).toThrow(/not served by the resource catalog/);
    });

    it("rejects a link to a markdown file that is left out of the site", () => {
        expect(() => rewrite("./.notes.md")).toThrow(/not part of the site/);
        const ignoring = { ...options, ignored: ["builtins.md"] };
        expect(() => rewrite("./builtins.md", releaseSpec, ignoring)).toThrow(/not part of the site/);
    });

    it("preserves the hash on both markdown and resource links", () => {
        expect(rewrite("builtins.md#keys")).toBe("/en/specs/v0.5.2/builtins#keys");
        expect(rewrite("bconf.abnf#WSP")).toBe("/resources/v0.5.2/bconf.abnf#WSP");
    });

    it("leaves external and absolute links untouched", () => {
        const untouched = [
            "https://example.com/spec.md",
            "http://example.com",
            "mailto:test@example.com",
            "//cdn.example.com/a.md",
            "/en/specs/v0.5.2",
            "#keys",
            "",
        ];

        for (const href of untouched) {
            expect(rewrite(href)).toBe(href);
        }
    });

    it("rewrites localized markdown links using the configured locales", () => {
        const frenchSpec = join(versionsDir, "v0.5.2", "fr", "spec.md");
        expect(rewrite("types.md", frenchSpec)).toBe("/fr/specs/v0.5.2/types");
    });

    it("throws on a broken relative markdown link", () => {
        expect(() => rewrite("missing.md")).toThrow(/Broken relative Markdown link "missing\.md"/);
    });

    it("throws on a broken relative resource link", () => {
        expect(() => rewrite("missing.bin")).toThrow(/Broken relative link "missing\.bin"/);
    });

    it("throws on a relative markdown link that cannot be mapped to a spec page", () => {
        write("outside.md", "# Outside\n");
        expect(() => rewrite("../outside.md")).toThrow(/Cannot map relative Markdown link "\.\.\/outside\.md"/);
    });

    it("leaves links in files outside versions untouched", () => {
        const outsideFile = join(versionsDir, "..", "outside.md");
        expect(rewrite("builtins.md", outsideFile)).toBe("builtins.md");
    });
});
