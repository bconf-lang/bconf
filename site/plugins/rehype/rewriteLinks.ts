import { existsSync, statSync } from "node:fs";
import path from "node:path";
import { DEFAULT_LOCALE, LOCALES } from "../../src/lib/locale/locales.ts";
import { listResources, versionFiles } from "../../src/lib/resources/catalog.ts";
import { parseSpecPath } from "../../src/lib/specs/paths.ts";
import { specUrl, versionFileUrl } from "../../src/lib/urls.ts";
import { toPosix, type SpecFileOptions } from "./specPath.ts";
import type { HastFile, HastNode } from "./types.ts";

const ABSOLUTE_URL_PATTERN = /^[a-zA-Z][a-zA-Z0-9+.-]*:/;

type RewriteLinksOptions = SpecFileOptions & {
    // Files and folders in the versions folder that are not part of the site.
    ignored?: readonly string[];
};

function isFile(filePath: string): boolean {
    return existsSync(filePath) && statSync(filePath).isFile();
}

function isRelativeHref(href: string): boolean {
    return href.length > 0 && !href.startsWith("#") && !href.startsWith("/") && !ABSOLUTE_URL_PATTERN.test(href);
}

export function rehypeRewriteLinks({
    versionsDir,
    locales = LOCALES,
    defaultLocale = DEFAULT_LOCALE,
    ignored = [],
}: Partial<RewriteLinksOptions> = {}) {
    if (!versionsDir) {
        throw new Error("rehypeRewriteLinks requires a versionsDir option");
    }

    const versionsRoot = path.resolve(versionsDir);
    const served = listResources([versionFiles()], { versionsDir: versionsRoot, ignored });
    const servedPaths = new Set(served.map((resource) => resource.urlPath));

    function rewriteHref(href: string, filePath: string): string {
        if (!isRelativeHref(href)) {
            return href;
        }

        const hashIndex = href.indexOf("#");
        const targetHref = hashIndex >= 0 ? href.slice(0, hashIndex) : href;
        const hash = hashIndex >= 0 ? href.slice(hashIndex) : "";
        if (!targetHref) {
            return href;
        }

        const targetPath = path.resolve(path.dirname(filePath), targetHref);
        const targetExists = isFile(targetPath);
        const isMarkdown = targetPath.toLowerCase().endsWith(".md");

        if (isMarkdown && !targetExists) {
            throw new Error(`Broken relative Markdown link "${href}" in ${filePath}: "${targetPath}" does not exist`);
        }

        const relativeTarget = toPosix(path.relative(versionsRoot, targetPath));
        const isInsideVersions =
            relativeTarget !== ".." && !relativeTarget.startsWith("../") && !path.isAbsolute(relativeTarget);

        if (isMarkdown) {
            if (!isInsideVersions) {
                throw new Error(`Relative Markdown link "${href}" in ${filePath} points outside versions/`);
            }

            const meta = parseSpecPath(relativeTarget, { locales, defaultLocale });
            if (!meta) {
                throw new Error(`Cannot map relative Markdown link "${href}" in ${filePath} to a spec page`);
            }

            if (!servedPaths.has(relativeTarget)) {
                throw new Error(
                    `Relative Markdown link "${href}" in ${filePath} points to "${targetPath}", which is not part of the site`
                );
            }

            return `${specUrl(meta)}${hash}`;
        }

        if (!isInsideVersions) {
            return href;
        }

        if (!targetExists) {
            throw new Error(`Broken relative link "${href}" in ${filePath}: "${targetPath}" does not exist`);
        }

        if (!servedPaths.has(relativeTarget)) {
            throw new Error(
                `Relative link "${href}" in ${filePath} points to "${targetPath}", which is not served by the resource catalog`
            );
        }

        const parts = relativeTarget.split("/");
        const version = parts[0];
        const file = parts.slice(1).join("/");
        if (!version || !file) {
            throw new Error(`Cannot map relative link "${href}" in ${filePath} to a spec file`);
        }

        return `${versionFileUrl(version, file)}${hash}`;
    }

    function walk(node: HastNode, filePath: string): void {
        if (!node || typeof node !== "object") {
            return;
        }

        if (node.type === "element" && node.properties) {
            if (node.tagName === "a" && typeof node.properties.href === "string") {
                node.properties.href = rewriteHref(node.properties.href, filePath);
            } else if (node.tagName === "img" && typeof node.properties.src === "string") {
                node.properties.src = rewriteHref(node.properties.src, filePath);
            }
        }

        if (Array.isArray(node.children)) {
            node.children.forEach((child) => walk(child, filePath));
        }
    }

    return (tree: HastNode, file?: HastFile): void => {
        if (!file?.path) {
            return;
        }

        const filePath = path.resolve(String(file.path));
        const relativeFilePath = toPosix(path.relative(versionsRoot, filePath));
        if (relativeFilePath === ".." || relativeFilePath.startsWith("../") || path.isAbsolute(relativeFilePath)) {
            return;
        }

        walk(tree, filePath);
    };
}
