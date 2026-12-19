import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { rehypeSelfLinkHeadings } from "./selfLinkHeadings.ts";

type HastNode = {
    type: string;
    tagName?: string;
    value?: string;
    properties?: Record<string, unknown>;
    children?: HastNode[];
};

const versionsDir = "/versions";
const options = {
    versionsDir,
    locales: ["en", "fr"],
    defaultLocale: "en",
    label: (lang: string, title: string) => `${lang}: ${title}`,
};

function heading(id: string | undefined, text: string): HastNode {
    return {
        type: "element",
        tagName: "h2",
        properties: id ? { id } : {},
        children: [{ type: "text", value: text }],
    };
}

function run(tree: HastNode, filePath?: string): HastNode {
    rehypeSelfLinkHeadings(options)(tree, filePath ? { path: filePath } : undefined);
    return tree;
}

describe("rehypeSelfLinkHeadings", () => {
    it("adds a self link labelled in the file's language to headings with an id", () => {
        const tree = run(
            { type: "root", children: [heading("values", " Values ")] },
            join(versionsDir, "v0.5.2", "fr", "spec.md")
        );

        const link = tree.children?.[0]?.children?.[1];
        expect(link?.tagName).toBe("a");
        expect(link?.properties).toMatchObject({ href: "#values", "aria-label": "fr: Values" });
    });

    it("uses the default language for files outside the versions folder", () => {
        const tree = run({ type: "root", children: [heading("values", "Values")] }, "/elsewhere/page.md");
        expect(tree.children?.[0]?.children?.[1]?.properties?.["aria-label"]).toBe("en: Values");
    });

    it("leaves headings without an id alone", () => {
        const tree = run({ type: "root", children: [heading(undefined, "Values")] });
        expect(tree.children?.[0]?.children).toHaveLength(1);
    });
});
