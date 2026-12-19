import { DEFAULT_LOCALE } from "../locale/locales";
import { getMessages, type Messages } from "../locale/messages";
import { getPageMarkdownUrl, type SpecPage } from "../specs/pages";
import { resourceUrl, versionFileUrl } from "../urls";
import { listResources, type ResourceFile } from "./catalog";

export type ResourceRow =
    | { kind: "file"; label: string; href: string; detail?: string }
    | { kind: "formats"; label: string; links: { text: string; href: string }[] };

export type ResourceGroup = {
    title: string;
    rows: ResourceRow[];
};

type GeneralResourceConfig =
    | {
          kind: "file";
          label: (messages: Messages) => string;
          // The served path under `/resources/`.
          urlPath: string;
          detail?: string;
      }
    | {
          kind: "formats";
          label: (messages: Messages) => string;
          // The served folder under `/resources/` with one file per format.
          folder: string;
          // The file inside the folder the footer links to.
          primary: string;
      };

// General resources shown in the sidebar and linked once each in the footer.
export const GENERAL_RESOURCES: readonly GeneralResourceConfig[] = [
    {
        kind: "file",
        label: (messages) => messages.resources.license,
        urlPath: "LICENSE.txt",
        detail: "LICENSE",
    },
    {
        kind: "formats",
        label: (messages) => messages.resources.logo,
        folder: "logos",
        primary: "bconf.svg",
    },
];

export type GeneralResource = {
    label: string;
    // The sidebar row.
    row: ResourceRow;
    // The one link the footer shows, from the entry's declared primary file.
    primaryHref: string;
};

export function getVersionFileLabel(file: string, lang: string | undefined): string {
    const versionFiles: Record<string, string> = getMessages(lang).resources.versionFiles;
    return versionFiles[file] ?? file;
}

// "bconf.svg" is shown as "SVG" and "bconf-100.png" as "100px".
function logoFormat(file: string): string {
    const name = file.split("/").pop() ?? file;
    if (name.endsWith(".svg")) {
        return "SVG";
    }

    const size = /-(\d+)\.png$/.exec(name)?.[1];
    return size ? `${size}px` : name;
}

function folderLinks(folder: string, resources: readonly ResourceFile[]): { text: string; href: string }[] {
    const prefix = `${folder}/`;
    return resources
        .filter((resource) => resource.urlPath.startsWith(prefix))
        .map((resource) => ({ file: resource.urlPath.slice(prefix.length), href: resourceUrl(resource.urlPath) }))
        .toSorted((a, b) => {
            const aSvg = a.file.endsWith(".svg");
            const bSvg = b.file.endsWith(".svg");
            if (aSvg !== bSvg) {
                return aSvg ? -1 : 1;
            }
            return a.file.localeCompare(b.file, undefined, { numeric: true });
        })
        .map(({ file, href }) => ({ text: logoFormat(file), href }));
}

export function getGeneralResources(
    lang?: string,
    resources: readonly ResourceFile[] = listResources()
): GeneralResource[] {
    const messages = getMessages(lang);
    const entries: GeneralResource[] = [];

    for (const resource of GENERAL_RESOURCES) {
        const label = resource.label(messages);
        if (resource.kind === "file") {
            const href = resourceUrl(resource.urlPath);
            if (!resources.some((file) => file.urlPath === resource.urlPath)) {
                throw new Error(
                    `General resource "${label}" points to ${href}, which the resource catalog does not serve`
                );
            }
            entries.push({
                label,
                row: {
                    kind: "file",
                    label,
                    href,
                    ...(resource.detail ? { detail: resource.detail } : {}),
                },
                primaryHref: href,
            });
            continue;
        }

        const links = folderLinks(resource.folder, resources);
        if (links.length === 0) {
            continue;
        }

        const primaryHref = resourceUrl(`${resource.folder}/${resource.primary}`);
        if (!links.some((link) => link.href === primaryHref)) {
            throw new Error(
                `General resource "${label}" has primary "${primaryHref}", which ${resource.folder}/ does not serve`
            );
        }
        entries.push({
            label,
            row: { kind: "formats", label, links },
            primaryHref,
        });
    }

    return entries;
}

function markdownFileName(page: SpecPage): string {
    const name = page.sourcePath.split("/").pop() ?? page.page;
    return name.replace(/\.md$/, "");
}

export function getSidebarResourceGroups(
    version: string,
    lang: string | undefined,
    pages: readonly SpecPage[],
    resources: readonly ResourceFile[] = listResources()
): ResourceGroup[] {
    const messages = getMessages(lang);
    const pageLang = lang ?? DEFAULT_LOCALE;
    const markdownLinks = pages
        .filter((page) => page.kind === "markdown" && page.version === version && page.lang === pageLang)
        .map((page) => ({
            text: markdownFileName(page),
            href: getPageMarkdownUrl(page)!,
        }));

    const versionRows: ResourceRow[] = [];
    if (markdownLinks.length > 0) {
        versionRows.push({ kind: "formats", label: messages.spec.markdown, links: markdownLinks });
    }

    const versionPrefix = `${version}/`;
    const assetRows = resources
        .filter((resource) => resource.urlPath.startsWith(versionPrefix) && !resource.urlPath.endsWith(".md"))
        .map((resource) => {
            const path = resource.urlPath.slice(versionPrefix.length);
            return {
                kind: "file" as const,
                label: getVersionFileLabel(path, lang),
                href: versionFileUrl(version, path),
                detail: path,
            };
        })
        .toSorted((a, b) => a.detail.localeCompare(b.detail));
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
