import { DEFAULT_LOCALE, LOCALES } from "../../src/lib/locale/locales.ts";
import { fileLang } from "./specPath.ts";
import type { HastFile, HastNode } from "./types.ts";

// The same icons as src/lib/icons/clipboard.astro and src/lib/icons/check.astro, which
// src/layouts/spec/components/code-copy-button.astro uses for the same button outside Markdown.
const COPY_ICON = [
    { tagName: "rect", properties: { width: "8", height: "4", x: "8", y: "2", rx: "1", ry: "1" } },
    { tagName: "path", properties: { d: "M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2" } },
];
const COPIED_ICON = [{ tagName: "path", properties: { d: "M20 6 9 17l-5-5" } }];

type IconShape = {
    tagName: string;
    properties: Record<string, unknown>;
};

type CodeCopyLabels = (lang: string) => { label: string; copied: string };

type CodeCopyOptions = {
    versionsDir: string;
    locales?: readonly string[];
    defaultLocale?: string;
    labels: CodeCopyLabels;
};

function icon(name: string, shapes: readonly IconShape[]): HastNode {
    return {
        type: "element",
        tagName: "svg",
        properties: {
            xmlns: "http://www.w3.org/2000/svg",
            width: "16",
            height: "16",
            viewBox: "0 0 24 24",
            "stroke-width": 2,
            "stroke-linecap": "round",
            "stroke-linejoin": "round",
            stroke: "currentColor",
            fill: "none",
            "aria-hidden": "true",
            "data-copy-icon": name,
        },
        children: shapes.map((shape) => ({ type: "element", ...shape, children: [] })),
    };
}

/**
 * Wraps each code block in a `div.code-block` with a copy button beside it. The button's markup matches
 * code-copy-button.astro; code-copy.astro styles it and handles the click.
 *
 * `labels(lang)` gives the button's accessible labels, `{ label, copied }`, in the language of the file. The language
 * comes from the file's path in the versions folder, and is the default language for any other file.
 */
export function rehypeCodeCopy({
    versionsDir,
    locales = LOCALES,
    defaultLocale = DEFAULT_LOCALE,
    labels,
}: Partial<CodeCopyOptions> = {}) {
    if (!versionsDir || !labels) {
        throw new Error("rehypeCodeCopy requires versionsDir and labels options");
    }

    const getLabels = labels;

    function button(lang: string): HastNode {
        const { label, copied } = getLabels(lang);
        return {
            type: "element",
            tagName: "button",
            properties: {
                type: "button",
                class: "code-copy-button",
                "aria-label": label,
                "aria-live": "polite",
                "data-copied-label": copied,
                "data-pagefind-ignore": "",
            },
            children: [icon("copy", COPY_ICON), icon("copied", COPIED_ICON)],
        };
    }

    function walk(node: HastNode, lang: string): void {
        if (!Array.isArray(node.children)) {
            return;
        }
        node.children = node.children.map((child) => {
            if (child.type === "element" && child.tagName === "pre") {
                return {
                    type: "element",
                    tagName: "div",
                    properties: { class: "code-block" },
                    children: [child, button(lang)],
                };
            }
            walk(child, lang);
            return child;
        });
    }

    return (tree: HastNode, file?: HastFile): void => {
        walk(tree, fileLang(file, { versionsDir, locales, defaultLocale }));
    };
}
