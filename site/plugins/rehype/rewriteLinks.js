import { existsSync, statSync } from "node:fs";
import path from "node:path";

const ABSOLUTE_URL_PATTERN = /^[a-zA-Z][a-zA-Z0-9+.-]*:/;

function toPosix(filePath) {
    return filePath.split(path.sep).join("/");
}

function isFile(filePath) {
    return existsSync(filePath) && statSync(filePath).isFile();
}

function isRelativeHref(href) {
    return href.length > 0 && !href.startsWith("#") && !href.startsWith("/") && !ABSOLUTE_URL_PATTERN.test(href);
}

function parseSpecMarkdownPath(relativePath, locales, defaultLocale) {
    const parts = relativePath.split("/");
    const version = parts[0];
    if (!version) {
        return undefined;
    }

    if (parts.length === 2) {
        return { version, lang: defaultLocale, page: parts[1].replace(/\.md$/, "") };
    }

    if (parts.length === 3 && locales.includes(parts[1])) {
        return { version, lang: parts[1], page: parts[2].replace(/\.md$/, "") };
    }

    return undefined;
}

export function rehypeRewriteLinks({ versionsDir, locales = ["en"], defaultLocale = "en" } = {}) {
    if (!versionsDir) {
        throw new Error("rehypeRewriteLinks requires a versionsDir option");
    }

    const versionsRoot = path.resolve(versionsDir);

    function rewriteHref(href, filePath) {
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

            const meta = parseSpecMarkdownPath(relativeTarget, locales, defaultLocale);
            if (!meta) {
                throw new Error(`Cannot map relative Markdown link "${href}" in ${filePath} to a spec page`);
            }

            const root = `/${meta.lang}/specs/${meta.version}`;
            const route = meta.page === "spec" ? root : `${root}/${meta.page}`;
            return `${route}${hash}`;
        }

        if (!isInsideVersions) {
            return href;
        }

        if (!targetExists) {
            throw new Error(`Broken relative link "${href}" in ${filePath}: "${targetPath}" does not exist`);
        }

        const parts = relativeTarget.split("/");
        const version = parts[0];
        const file = parts.slice(1).join("/");
        if (!version || !file) {
            throw new Error(`Cannot map relative link "${href}" in ${filePath} to a spec file`);
        }

        return `/resources/${version}/${file}${hash}`;
    }

    function walk(node, filePath) {
        if (!node || typeof node !== "object") {
            return;
        }

        if (node.type === "element" && node.tagName === "a" && node.properties) {
            const href = node.properties.href;
            if (typeof href === "string") {
                node.properties.href = rewriteHref(href, filePath);
            }
        }

        if (Array.isArray(node.children)) {
            node.children.forEach((child) => walk(child, filePath));
        }
    }

    return (tree, file) => {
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
