import type { MarkdownHeading } from "astro";

export interface HeadingNode extends MarkdownHeading {
    children: HeadingNode[];
}

type BuildHeadingTreeOptions = {
    // Skips headings with the depth of 1 (ie. <h1>)
    skipDepthOne?: boolean;
};

export const buildHeadingTree = (headings: MarkdownHeading[], opts?: BuildHeadingTreeOptions): HeadingNode[] => {
    const nodes: HeadingNode[] = [];
    const stack: HeadingNode[] = [];

    for (const heading of headings) {
        if (opts?.skipDepthOne && heading.depth === 1) {
            continue;
        }

        const node: HeadingNode = { ...heading, children: [] };
        while ((stack.at(-1)?.depth ?? 0) >= node.depth) {
            stack.pop();
        }

        const parent = stack.at(-1);
        if (parent) {
            parent.children.push(node);
        } else {
            nodes.push(node);
        }

        stack.push(node);
    }

    return nodes;
};
