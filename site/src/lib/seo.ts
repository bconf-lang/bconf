import { DEFAULT_LOCALE, LOCALES } from "./config";
import { specUrl } from "./urls";
import { hasSpecPage } from "./specs/entries";
import { getAllPages, type SpecPage } from "./specs/pages";

export type SeoAlternate = {
    lang: string;
    href: string;
};

export type Seo = {
    canonical: string;
    alternates: SeoAlternate[];
};

function absoluteUrl(path: string, site: URL | undefined): string {
    if (!site) {
        throw new Error("The site URL is required to build absolute SEO URLs");
    }
    return new URL(path, site).href;
}

function buildSeo(lang: string, paths: { lang: string; path: string }[], site: URL | undefined): Seo {
    const current = paths.find((entry) => entry.lang === lang);
    if (!current) {
        throw new Error(`No SEO entry for language "${lang}"`);
    }

    return {
        canonical: absoluteUrl(current.path, site),
        alternates: paths.map((entry) => ({ lang: entry.lang, href: absoluteUrl(entry.path, site) })),
    };
}

// Locales that have at least one spec page, in the configured order.
function languagesWithSpecs(specs: readonly SpecPage[]): string[] {
    return LOCALES.filter((locale) => specs.some((spec) => spec.lang === locale));
}

export function getHomeSeoForPages(pages: readonly SpecPage[], lang: string, site: URL | undefined): Seo {
    return buildSeo(
        lang,
        languagesWithSpecs(pages).map((code) => ({ lang: code, path: `/${code}` })),
        site
    );
}

export async function getHomeSeo(lang: string, site: URL | undefined): Promise<Seo> {
    return getHomeSeoForPages(await getAllPages(), lang, site);
}

export function getVersionsSeoForPages(pages: readonly SpecPage[], lang: string, site: URL | undefined): Seo {
    return buildSeo(
        lang,
        languagesWithSpecs(pages).map((code) => ({ lang: code, path: `/${code}/specs` })),
        site
    );
}

export async function getVersionsSeo(lang: string, site: URL | undefined): Promise<Seo> {
    return getVersionsSeoForPages(await getAllPages(), lang, site);
}

export function getSpecSeoForPages(
    pages: readonly SpecPage[],
    page: Pick<SpecPage, "lang" | "version" | "page">,
    site: URL | undefined
): Seo {
    const languages = LOCALES.filter((locale) => hasSpecPage(pages, locale, page.version, page.page));
    return buildSeo(
        page.lang,
        languages.map((code) => ({
            lang: code,
            path: specUrl({ lang: code, version: page.version, page: page.page }),
        })),
        site
    );
}

export async function getSpecSeo(
    page: Pick<SpecPage, "lang" | "version" | "page">,
    site: URL | undefined
): Promise<Seo> {
    return getSpecSeoForPages(await getAllPages(), page, site);
}

export function getXDefault(alternates: readonly SeoAlternate[]): SeoAlternate | undefined {
    return alternates.find((alternate) => alternate.lang === DEFAULT_LOCALE);
}
