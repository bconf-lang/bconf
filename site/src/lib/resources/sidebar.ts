import { DEFAULT_LOCALE } from "../locale/locales";
import { format } from "../locale/format";
import { getMessages, type Messages } from "../locale/messages";
import { getPageMarkdownUrl, type SpecPage } from "../specs/pages";
import { testArchiveName } from "../tests/archive";
import { resourceUrl, versionFileUrl } from "../urls";
import type { ResourceFile } from "./catalog";
import { getResources } from "./served";
import { GENERAL_RESOURCES } from "./sources";

// The leading file-type icon of a resources popover row.
export type ResourceIconKind = "file" | "markdown" | "code" | "license" | "image";

// One download target, shown as a chip in the resources popover.
export type ResourceDownload = {
    // Visible chip text: a file name such as "spec.md", or a format label such as "100px" for a folder resource.
    text: string;
    // Accessible name of the link, such as "Download 100px PNG logo".
    label: string;
    href: string;
    // Only file names are monospace; short format labels such as logo sizes stay in the UI font.
    mono: boolean;
};

export type ResourceRow = {
    label: string;
    icon: ResourceIconKind;
    downloads: ResourceDownload[];
};

export type ResourceGroup = {
    title: string;
    rows: ResourceRow[];
};

// A general resource ready to show: its sidebar row and the one link the footer uses.
export type ListedResource = {
    label: string;
    row: ResourceRow;
    primaryHref: string;
};

export function getVersionFileLabel(file: string, lang: string | undefined): string {
    const versionFiles: Record<string, string> = getMessages(lang).resources.versionFiles;
    return versionFiles[file] ?? file;
}

// File-type icon derived from the file name, so a newly added resource gets a fitting icon without markup changes.
export function getResourceIcon(urlPath: string): ResourceIconKind {
    const name = (urlPath.split("/").pop() ?? urlPath).toLowerCase();
    if (/^licen[cs]e(\.|$)/.test(name)) {
        return "license";
    }
    if (name.endsWith(".md")) {
        return "markdown";
    }
    if (name.endsWith(".abnf") || name.endsWith(".json")) {
        return "code";
    }
    if (/\.(avif|gif|jpe?g|png|svg|webp)$/.test(name)) {
        return "image";
    }
    return "file";
}

// A folder row uses its files' shared icon when they all agree, such as one image icon for the logo formats.
function commonIcon(files: readonly string[]): ResourceIconKind {
    const first = files[0];
    if (!first) {
        return "file";
    }
    const icon = getResourceIcon(first);
    return files.every((file) => getResourceIcon(file) === icon) ? icon : "file";
}

function fileDownload(href: string, file: string, messages: Messages): ResourceDownload {
    return {
        text: file,
        label: format(messages.spec.resources.download, { name: file }),
        href,
        mono: true,
    };
}

function fileName(urlPath: string): string {
    return urlPath.split("/").pop() ?? urlPath;
}

// "bconf.svg" is shown as "SVG" and "bconf-100.png" as "100px".
function logoFormat(file: string): string {
    const name = fileName(file);
    if (name.endsWith(".svg")) {
        return "SVG";
    }

    const size = /-(\d+)\.png$/.exec(name)?.[1];
    return size ? `${size}px` : name;
}

// Descriptive accessible name for a folder format, such as "SVG logo" or "100px PNG logo".
function logoName(file: string, label: string): string {
    const extension = file.split(".").pop()?.toLowerCase();
    return extension === "png" ? `${label} PNG logo` : `${label} logo`;
}

function folderDownloads(
    folder: string,
    resources: readonly ResourceFile[],
    messages: Messages
): { files: string[]; downloads: ResourceDownload[] } {
    const prefix = `${folder}/`;
    const files = resources
        .filter((resource) => resource.urlPath.startsWith(prefix))
        .map((resource) => ({ file: resource.urlPath.slice(prefix.length), href: resourceUrl(resource.urlPath) }))
        .toSorted((a, b) => {
            const aSvg = a.file.endsWith(".svg");
            const bSvg = b.file.endsWith(".svg");
            if (aSvg !== bSvg) {
                return aSvg ? -1 : 1;
            }
            return a.file.localeCompare(b.file, undefined, { numeric: true });
        });
    const downloads = files.map(({ file, href }) => {
        const text = logoFormat(file);
        return {
            text,
            label: format(messages.spec.resources.download, { name: logoName(file, text) }),
            href,
            mono: false,
        };
    });
    return { files: files.map(({ file }) => file), downloads };
}

export function getGeneralResources(
    lang?: string,
    resources: readonly ResourceFile[] = getResources()
): ListedResource[] {
    const messages = getMessages(lang);
    const entries: ListedResource[] = [];

    for (const resource of GENERAL_RESOURCES) {
        const label = resource.label(messages);
        if (resource.source.kind === "file") {
            const urlPath = resource.source.urlPath;
            const href = resourceUrl(urlPath);
            if (!resources.some((file) => file.urlPath === urlPath)) {
                throw new Error(
                    `General resource "${label}" points to ${href}, which the resource catalog does not serve`
                );
            }
            entries.push({
                label,
                row: {
                    label,
                    icon: getResourceIcon(urlPath),
                    downloads: [fileDownload(href, fileName(urlPath), messages)],
                },
                primaryHref: href,
            });
            continue;
        }

        if (!("primary" in resource)) {
            continue;
        }
        const folder = resource.source.urlPath;
        const { files, downloads } = folderDownloads(folder, resources, messages);
        if (downloads.length === 0) {
            continue;
        }

        const primaryHref = resourceUrl(`${folder}/${resource.primary}`);
        if (!downloads.some((download) => download.href === primaryHref)) {
            throw new Error(
                `General resource "${label}" has primary "${primaryHref}", which ${folder}/ does not serve`
            );
        }
        entries.push({
            label,
            row: { label, icon: commonIcon(files), downloads },
            primaryHref,
        });
    }

    return entries;
}

// The raw Markdown file name for a page, such as "spec.md".
function markdownFileName(page: SpecPage): string {
    return page.sourcePath.split("/").pop() ?? `${page.page}.md`;
}

export function getSidebarResourceGroups(
    version: string,
    lang: string | undefined,
    pages: readonly SpecPage[],
    resources: readonly ResourceFile[] = getResources()
): ResourceGroup[] {
    const messages = getMessages(lang);
    const pageLang = lang ?? DEFAULT_LOCALE;
    const markdownDownloads = pages
        .filter((page) => page.kind === "markdown" && page.version === version && page.lang === pageLang)
        .map((page) => fileDownload(getPageMarkdownUrl(page)!, markdownFileName(page), messages));

    const versionRows: ResourceRow[] = [];
    if (markdownDownloads.length > 0) {
        versionRows.push({
            label: messages.spec.markdown,
            icon: "markdown",
            downloads: markdownDownloads,
        });
    }

    const versionPrefix = `${version}/`;
    const testArchive = testArchiveName(version);
    const assetRows = resources
        .filter((resource) => resource.urlPath.startsWith(versionPrefix) && !resource.urlPath.endsWith(".md"))
        .map((resource) => {
            const path = resource.urlPath.slice(versionPrefix.length);
            return { path, href: versionFileUrl(version, path) };
        })
        // The test suite comes last, after the files that describe the language.
        .toSorted((a, b) => +(a.path === testArchive) - +(b.path === testArchive) || a.path.localeCompare(b.path))
        .map(({ path, href }): ResourceRow => {
            return {
                label: path === testArchive ? messages.specPages.tests : getVersionFileLabel(path, lang),
                icon: getResourceIcon(path),
                downloads: [fileDownload(href, path, messages)],
            };
        });
    versionRows.push(...assetRows);

    const groups: ResourceGroup[] = [];
    if (versionRows.length > 0) {
        groups.push({ title: messages.spec.resources.thisVersion, rows: versionRows });
    }

    const generalRows = getGeneralResources(lang, resources).map((resource) => resource.row);
    if (generalRows.length > 0) {
        groups.push({ title: messages.spec.resources.general, rows: generalRows });
    }

    return groups;
}
