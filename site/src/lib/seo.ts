import { DEFAULT_LOCALE, LOCALES } from "./locale/locales";
import { absoluteUrl, homeUrl, playgroundUrl, specUrl, specsIndexUrl } from "./urls";
import { getLanguagesWithSpecs, hasSpecPage } from "./specs/entries";
import { getAllPages, type SpecPage } from "./specs/pages";

export type SeoAlternate = {
    lang: string;
    href: string;
};

export type Seo = {
    canonical: string;
    alternates: SeoAlternate[];
};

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

export function getHomeSeoForLocale(lang: string, site: URL | undefined): Seo {
    return buildSeo(
        lang,
        LOCALES.map((code) => ({ lang: code, path: homeUrl(code) })),
        site
    );
}

export async function getHomeSeo(lang: string, site: URL | undefined): Promise<Seo> {
    return getHomeSeoForLocale(lang, site);
}

export function getVersionsSeoForLocale(lang: string, site: URL | undefined): Seo {
    return buildSeo(
        lang,
        LOCALES.map((code) => ({ lang: code, path: specsIndexUrl(code) })),
        site
    );
}

export async function getVersionsSeo(lang: string, site: URL | undefined): Promise<Seo> {
    return getVersionsSeoForLocale(lang, site);
}

export function getPlaygroundSeo(lang: string, site: URL | undefined): Seo {
    return buildSeo(
        lang,
        LOCALES.map((code) => ({ lang: code, path: playgroundUrl(code) })),
        site
    );
}

export function getSpecSeoForPages(
    pages: readonly SpecPage[],
    page: Pick<SpecPage, "lang" | "version" | "page">,
    site: URL | undefined
): Seo {
    const languages = getLanguagesWithSpecs(pages).filter((locale) =>
        hasSpecPage(pages, locale, page.version, page.page)
    );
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
