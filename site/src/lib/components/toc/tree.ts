import type { MarkdownHeading } from "astro";
import type { SpecPage } from "@lib/specs/pages";
import { buildHeadingTree, type HeadingNode } from "@lib/utils/markdown";

export type VersionPage = {
    page: SpecPage;
    headings: MarkdownHeading[];
};

export type SpecTreeNode = {
    kind: "page" | "heading";
    // Stable across page loads so open nodes can be remembered in localStorage.
    key: string;
    label: string;
    href: string;
    isCurrentPage: boolean;
    children: SpecTreeNode[];
};

function headingNodes(page: SpecPage, headings: MarkdownHeading[], isCurrentPage: boolean): SpecTreeNode[] {
    const headingTree = buildHeadingTree(headings, { skipDepthOne: true });

    const convert = (nodes: HeadingNode[]): SpecTreeNode[] =>
        nodes.map((node) => ({
            kind: "heading",
            key: `heading:${page.page}:${node.slug}`,
            label: node.text,
            href: isCurrentPage ? `#${node.slug}` : `${page.url}#${node.slug}`,
            isCurrentPage: false,
            children: convert(node.children),
        }));

    return convert(headingTree);
}

// The tree for one version. Multi-page versions get a node per page with its headings below it; single-page
// versions show just the heading tree.
export function buildVersionTree(current: SpecPage, pages: readonly VersionPage[]): SpecTreeNode[] {
    if (pages.length <= 1) {
        const entry = pages[0];
        return entry ? headingNodes(entry.page, entry.headings, entry.page.page === current.page) : [];
    }

    return pages.map((entry) => {
        const isCurrentPage = entry.page.page === current.page;
        return {
            kind: "page",
            key: `page:${entry.page.page}`,
            label: entry.page.label,
            href: entry.page.url,
            isCurrentPage,
            children: headingNodes(entry.page, entry.headings, isCurrentPage),
        };
    });
}
