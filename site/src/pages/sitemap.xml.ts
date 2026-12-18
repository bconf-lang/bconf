import type { APIRoute } from "astro";
import { getHomeSeo, getSpecSeo, getVersionsSeo, getXDefault, type Seo } from "@lib/seo";
import { LOCALES } from "@lib/specs/config";
import { getLanguagesWithSpecs } from "@lib/specs/entries";
import { getAllPages } from "@lib/specs/pages";
import { isDraftSpecVersion } from "@lib/specs/versions";

const XML_ESCAPES: Record<string, string> = {
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&apos;",
};

function escapeXml(value: string): string {
    return value.replace(/[&<>"']/g, (char) => XML_ESCAPES[char] ?? char);
}

function renderUrl(seo: Seo): string {
    const lines = [`        <loc>${escapeXml(seo.canonical)}</loc>`];
    for (const alternate of seo.alternates) {
        lines.push(
            `        <xhtml:link rel="alternate" hreflang="${escapeXml(alternate.lang)}" href="${escapeXml(alternate.href)}" />`
        );
    }

    const xDefault = getXDefault(seo.alternates);
    if (xDefault) {
        lines.push(`        <xhtml:link rel="alternate" hreflang="x-default" href="${escapeXml(xDefault.href)}" />`);
    }

    return `    <url>\n${lines.join("\n")}\n    </url>`;
}

export const GET: APIRoute = async ({ site }) => {
    const pages = await getAllPages();
    const indexablePages = pages.filter((page) => !isDraftSpecVersion(page.version));
    const entries: Seo[] = [];

    for (const lang of LOCALES) {
        entries.push(await getHomeSeo(lang, site));
    }

    for (const lang of getLanguagesWithSpecs(pages)) {
        entries.push(await getVersionsSeo(lang, site));
    }

    for (const page of indexablePages) {
        entries.push(await getSpecSeo(page, site));
    }

    const xml = [
        '<?xml version="1.0" encoding="UTF-8"?>',
        '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">',
        ...entries.map(renderUrl),
        "</urlset>",
        "",
    ].join("\n");

    return new Response(xml, {
        headers: { "Content-Type": "application/xml; charset=utf-8" },
    });
};
