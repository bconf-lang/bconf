import { DEFAULT_LOCALE, LOCALES } from "../../src/lib/locale/locales.ts";
import { fileLang } from "./specPath.ts";
import type { HastFile, HastNode } from "./types.ts";

// Lucide's "link" icon (https://lucide.dev/icons/link), the same as src/lib/icons/link.astro.
const LINK_ICON_PATHS = [
    "m11 6 1.5-1.5a5 5 0 0 1 8.415 3.51A5 5 0 0 1 19.5 11.5L18 13",
    "m13 18-1.5 1.5a5 5 0 0 1-8.415-3.51A5 5 0 0 1 4.5 12.5L6 11",
    "m9 15 6-6",
];

type SelfLinkOptions = {
    versionsDir: string;
    locales?: readonly string[];
    defaultLocale?: string;
    label: (lang: string, title: string) => string;
};

function textOf(node: HastNode): string {
    if (node.type === "text") {
        return node.value ?? "";
    }
    return Array.isArray(node.children) ? node.children.map(textOf).join("") : "";
}

/**
 * Adds a link to itself at the end of each heading with an id. `label(lang, title)` gives the link's accessible label
 * in the language of the file, which comes from the file's path as in rehypeCodeCopy.
 */
export function rehypeSelfLinkHeadings({
    versionsDir,
    locales = LOCALES,
    defaultLocale = DEFAULT_LOCALE,
    label,
}: Partial<SelfLinkOptions> = {}) {
    if (!versionsDir || !label) {
        throw new Error("rehypeSelfLinkHeadings requires versionsDir and label options");
    }

    const getLabel = label;

    function walk(node: HastNode, lang: string): void {
        if (!node || typeof node !== "object") {
            return;
        }

        if (node.type === "element" && node.tagName && /^h[1-6]$/.test(node.tagName)) {
            const id = node.properties?.id;
            if (typeof id === "string" && id) {
                node.children = [
                    ...(node.children ?? []),
                    {
                        type: "element",
                        tagName: "a",
                        properties: { href: `#${id}`, "aria-label": getLabel(lang, textOf(node).trim()) },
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

        if (Array.isArray(node.children)) {
            node.children.forEach((child) => walk(child, lang));
        }
    }

    return (tree: HastNode, file?: HastFile): void => {
        walk(tree, fileLang(file, { versionsDir, locales, defaultLocale }));
    };
}
