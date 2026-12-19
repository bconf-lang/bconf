import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { rehypeCodeCopy } from "./codeCopy.js";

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
    labels: (lang: string) => ({ label: `copy (${lang})`, copied: `copied (${lang})` }),
};

function pre(text: string): HastNode {
    return {
        type: "element",
        tagName: "pre",
        properties: {},
        children: [{ type: "element", tagName: "code", properties: {}, children: [{ type: "text", value: text }] }],
    };
}

function run(tree: HastNode, filePath?: string): HastNode {
    rehypeCodeCopy(options)(tree, filePath ? { path: filePath } : undefined);
    return tree;
}

describe("rehypeCodeCopy", () => {
    it("wraps each code block with a copy button after it, at any depth", () => {
        const first = pre("a = 1");
        const nested = pre("b = 2");
        const tree = run(
            {
                type: "root",
                children: [first, { type: "element", tagName: "li", properties: {}, children: [nested] }],
            },
            join(versionsDir, "v0.5.2", "spec.md")
        );

        const [wrapper, item] = tree.children ?? [];
        expect(wrapper?.tagName).toBe("div");
        expect(wrapper?.properties?.class).toBe("code-block");
        expect(wrapper?.children?.[0]).toBe(first);
        const button = wrapper?.children?.[1];
        expect(button?.tagName).toBe("button");
        expect(button?.properties).toMatchObject({
            type: "button",
            class: "code-copy-button",
            "aria-label": "copy (en)",
            "data-copied-label": "copied (en)",
        });
        expect(button?.children?.map((icon) => icon.properties?.["data-copy-icon"])).toEqual(["copy", "copied"]);

        expect(item?.children?.[0]?.children?.[0]).toBe(nested);
    });

    it("does not look inside code blocks", () => {
        const inner = pre("inner");
        const outer: HastNode = { type: "element", tagName: "pre", properties: {}, children: [inner] };
        const tree = run({ type: "root", children: [outer] });

        expect(outer.children?.[0]).toBe(inner);
        expect(tree.children?.[0]?.children?.[0]).toBe(outer);
    });

    it("labels the button in the file's language", () => {
        const tree = run({ type: "root", children: [pre("x")] }, join(versionsDir, "v0.5.2", "fr", "spec.md"));
        expect(tree.children?.[0]?.children?.[1]?.properties?.["aria-label"]).toBe("copy (fr)");
    });

    it("uses the default language for files outside the versions folder", () => {
        const tree = run({ type: "root", children: [pre("x")] }, "/elsewhere/page.md");
        expect(tree.children?.[0]?.children?.[1]?.properties?.["aria-label"]).toBe("copy (en)");
    });
});
