import { describe, expect, it } from "vitest";
import { rehypeRemoveLeadingH1 } from "./removeLeadingH1.ts";

type HastNode = {
    type: string;
    tagName?: string;
    value?: string;
    properties?: Record<string, unknown>;
    children?: HastNode[];
};

function element(tagName: string, children: HastNode[] = []): HastNode {
    return { type: "element", tagName, children };
}

function text(value: string): HastNode {
    return { type: "text", value };
}

function run(children: HastNode[]): HastNode {
    const tree: HastNode = { type: "root", children };
    rehypeRemoveLeadingH1()(tree);
    return tree;
}

describe("rehypeRemoveLeadingH1", () => {
    it("removes the first top-level h1 and keeps the rest of the document", () => {
        const tree = run([
            element("h1", [text("Built-ins")]),
            element("p", [text("Intro")]),
            element("h1", [text("Second title")]),
            element("h2", [text("Notation")]),
        ]);

        expect(tree.children?.map((node) => node.tagName)).toEqual(["p", "h1", "h2"]);
    });

    it("leaves the tree alone when there is no top-level h1", () => {
        const tree = run([element("h2", [text("Notation")]), element("p", [text("Intro")])]);
        expect(tree.children?.map((node) => node.tagName)).toEqual(["h2", "p"]);
    });

    it("does not remove an h1 nested inside another element", () => {
        const nested = element("blockquote", [element("h1", [text("Quoted title")])]);
        const tree = run([nested, element("p", [text("Intro")])]);
        expect(tree.children?.[0]?.tagName).toBe("blockquote");
        expect(tree.children?.[0]?.children?.[0]?.tagName).toBe("h1");
    });
});
