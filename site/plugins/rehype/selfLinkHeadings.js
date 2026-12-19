import { fileLang } from "./specPath.js";

// Lucide's "link" icon (https://lucide.dev/icons/link), the same as src/lib/icons/link.astro.
const LINK_ICON_PATHS = [
    "m11 6 1.5-1.5a5 5 0 0 1 8.415 3.51A5 5 0 0 1 19.5 11.5L18 13",
    "m13 18-1.5 1.5a5 5 0 0 1-8.415-3.51A5 5 0 0 1 4.5 12.5L6 11",
    "m9 15 6-6",
];

function textOf(node) {
    if (node.type === "text") {
        return node.value;
    }
    return Array.isArray(node.children) ? node.children.map(textOf).join("") : "";
}

/**
 * Adds a link to itself at the end of each heading with an id. `label(lang, title)` gives the link's accessible label
 * in the language of the file, which comes from the file's path as in rehypeCodeCopy.
 */
export function rehypeSelfLinkHeadings({ versionsDir, locales = ["en"], defaultLocale = "en", label } = {}) {
    if (!versionsDir || !label) {
        throw new Error("rehypeSelfLinkHeadings requires versionsDir and label options");
    }

    function walk(node, lang) {
        if (!node || typeof node !== "object") {
            return;
        }

        // Only process elements
        if (node.type === "element" && /^h[1-6]$/.test(node.tagName)) {
            const id = node.properties?.id;
            if (id) {
                node.children = [
                    ...node.children,
                    {
                        type: "element",
                        tagName: "a",
                        properties: { href: `#${id}`, "aria-label": label(lang, textOf(node).trim()) },
                        children: [
                            {
                                type: "element",
                                tagName: "svg",
                                properties: {
                                    xmlns: "http://www.w3.org/2000/svg",
                                    width: "20",
                                    height: "20",
                                    viewBox: "0 0 24 24",
                                    "stroke-width": 2,
                                    "stroke-linecap": "round",
                                    "stroke-linejoin": "round",
                                    stroke: "currentColor",
                                    fill: "none",
                                    "aria-hidden": "true",
                                },
                                children: LINK_ICON_PATHS.map((d) => ({
                                    type: "element",
                                    tagName: "path",
                                    properties: { d },
                                    children: [],
                                })),
                            },
                        ],
                    },
                ];
            }
        }

        // Recurse into children
        if (Array.isArray(node.children)) {
            node.children.forEach((child) => walk(child, lang));
        }
    }

    return (tree, file) => walk(tree, fileLang(file, { versionsDir, locales, defaultLocale }));
}
