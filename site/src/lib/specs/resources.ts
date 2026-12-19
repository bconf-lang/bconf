import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { DEFAULT_LOCALE } from "../config";
import { getMessages } from "../locale/messages";
import { resourceUrl, versionFileUrl } from "../urls";
import { getPageMarkdownUrl, type SpecPage } from "./pages";
import { GRAMMAR_FILE, TEXTMATE_GRAMMAR_FILE } from "./paths";
import { getRepoRoot, listVersionFiles } from "./source";

export type ResourceLink = {
    label: string;
    fileName: string;
    href: string;
    // Other formats of the same resource, shown as small links instead of the file name.
    formats?: { text: string; href: string }[];
};

type FileAsset = {
    file: string;
    filePath: string;
};

function versionFileLabel(file: string, lang: string | undefined): string {
    const { versionFiles } = getMessages(lang).resources;
    if (file === GRAMMAR_FILE) {
        return versionFiles.abnf;
    }
    if (file === TEXTMATE_GRAMMAR_FILE) {
        return versionFiles.textMate;
    }
    return file;
}

const CONTENT_TYPES: Record<string, string> = {
    abnf: "text/plain; charset=utf-8",
    json: "application/json; charset=utf-8",
    md: "text/markdown; charset=utf-8",
    png: "image/png",
    svg: "image/svg+xml",
    txt: "text/plain; charset=utf-8",
};

function markdownFileName(page: SpecPage): string {
    const name = page.sourcePath.split("/").pop() ?? page.page;
    return name.replace(/\.md$/, "");
}

// The resources of one version: a Markdown row with a link per markdown page in the current language, then the
// non-markdown files linked through the version's resource endpoint.
export function getVersionResourceLinks(
    version: string,
    lang: string | undefined,
    pages: readonly SpecPage[] = []
): ResourceLink[] {
    const links: ResourceLink[] = [];
    const pageLang = lang ?? DEFAULT_LOCALE;
    const markdownFormats = pages
        .filter((page) => page.kind === "markdown" && page.version === version && page.lang === pageLang)
        .map((page) => ({
            text: markdownFileName(page),
            href: getPageMarkdownUrl(page)!,
        }));

    if (markdownFormats.length > 0) {
        links.push({
            label: getMessages(lang).spec.markdown,
            fileName: "",
            href: markdownFormats[0].href,
            formats: markdownFormats,
        });
    }

    const assetLinks = listVersionFiles()
        .filter((file) => file.kind === "asset" && file.version === version)
        .toSorted((a, b) => a.path.localeCompare(b.path))
        .map((file) => ({
            label: versionFileLabel(file.path, lang),
            fileName: file.path,
            href: versionFileUrl(file.version, file.path),
        }));

    return [...links, ...assetLinks];
}

// The License is served as plain text so browsers show it as text.
export function getLicenseAsset(): FileAsset {
    return {
        file: "LICENSE.txt",
        filePath: join(getRepoRoot(), "LICENSE"),
    };
}

export function listLogoAssets(): FileAsset[] {
    const logosDir = join(getRepoRoot(), "logos");
    const entries = readdirSync(logosDir, { withFileTypes: true });
    return entries
        .filter((entry) => entry.isFile())
        .map((entry) => ({
            file: entry.name,
            filePath: join(logosDir, entry.name),
        }))
        .toSorted((a, b) => {
            const aSvg = a.file.endsWith(".svg");
            const bSvg = b.file.endsWith(".svg");
            if (aSvg !== bSvg) {
                return aSvg ? -1 : 1;
            }
            return a.file.localeCompare(b.file, undefined, { numeric: true });
        });
}

// "bconf.svg" is shown as "SVG" and "bconf-100.png" as "100px".
function logoFormat(file: string): string {
    if (file.endsWith(".svg")) {
        return "SVG";
    }

    const size = /-(\d+)\.png$/.exec(file)?.[1];
    return size ? `${size}px` : file;
}

export function getGeneralResourceLinks(lang?: string): ResourceLink[] {
    const messages = getMessages(lang);
    const license = getLicenseAsset();
    const licenseLink: ResourceLink = {
        label: messages.resources.license,
        fileName: "LICENSE",
        href: resourceUrl(license.file),
    };
    // All logo files share one row, with a link per format.
    const logos = listLogoAssets().map((logo) => ({
        text: logoFormat(logo.file),
        href: resourceUrl(`logos/${logo.file}`),
    }));
    if (logos.length === 0) {
        return [licenseLink];
    }

    return [licenseLink, { label: messages.resources.logo, fileName: "", href: logos[0].href, formats: logos }];
}

export function getResourceContentType(file: string): string {
    const extension = file.split(".").pop()?.toLowerCase() ?? "";
    return CONTENT_TYPES[extension] ?? "application/octet-stream";
}

export function readResourceAsset(filePath: string): ArrayBuffer {
    const contents: Uint8Array = readFileSync(filePath);
    const bytes = new Uint8Array(contents.byteLength);
    bytes.set(contents);
    return bytes.buffer;
}
