import type { HastNode } from "./types.ts";

/**
 * Removes the first top-level h1 from rendered Markdown. The spec shell renders the page title itself so the eyebrow
 * sits above it and the notice strip below it. Astro's heading list is collected by rehypeHeadingIds, which runs
 * before this, so the title stays in `headings` with its slug.
 */
export function rehypeRemoveLeadingH1() {
    return (tree: HastNode): void => {
        if (!Array.isArray(tree.children)) {
            return;
        }

        const index = tree.children.findIndex((child) => child.type === "element" && child.tagName === "h1");
        if (index !== -1) {
            tree.children.splice(index, 1);
        }
    };
}
