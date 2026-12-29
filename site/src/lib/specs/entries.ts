import { getCollection, type CollectionEntry } from "astro:content";
import { siteConfig } from "../config";
import { getMessages } from "../locale/messages";
import { DEFAULT_LOCALE, LOCALES } from "../locale/locales";
import { specUrl, specsIndexUrl } from "../urls";
import { parseSpecPath, ROOT_PAGE, type SpecMeta } from "./paths";
import { getMainVersion, isDraftSpecVersion, isReleasedSpecVersion, summarizeSpecVersions } from "./versions";

export type Spec = SpecMeta & {
    entry: CollectionEntry<"specs">;
};

export function parseSpecId(id: string): SpecMeta {
    const version = id.split("/")[0] ?? "";
    if (!isDraftSpecVersion(version) && !isReleasedSpecVersion(version)) {
        throw new Error(`Spec folder "versions/${version}" must be named "draft" or "v<major>.<minor>.<patch>"`);
    }

    const meta = parseSpecPath(id, siteConfig);
    if (!meta) {
        throw new Error(`Unexpected spec content id "${id}"`);
    }

    return meta;
}

let cachedSpecs: Promise<Spec[]> | undefined;

export function getSpecs(): Promise<Spec[]> {
    cachedSpecs ??= getCollection("specs").then((entries) =>
        entries.map((entry) => ({ entry, ...parseSpecId(entry.id) }))
    );
    return cachedSpecs;
}

export type LatestSpec = {
    version: string | undefined;
    url: string;
};

/** The newest release for a language, or the draft before the first release, and its URL. */
export async function getLatestSpec(lang: string = DEFAULT_LOCALE): Promise<LatestSpec> {
    const specs = await getSpecs();
    const specLang = getSpecLanguage(specs, lang);
    const summary = summarizeSpecVersions(getVersionsForLang(specs, specLang));
    const version = getMainVersion(summary);
    return {
        version,
        url: version ? specUrl({ lang: specLang, version, page: ROOT_PAGE }) : specsIndexUrl(specLang),
    };
}

function extractHeading(body: string): string | undefined {
    const match = /^#\s+(.+?)\s*$/m.exec(body);
    const heading = match?.[1]?.replace(/`/g, "").trim();
    return heading || undefined;
}

export function getConfiguredPageLabel(lang: string | undefined, page: string): string | undefined {
    const labels: Record<string, string> = getMessages(lang).specPages;
    return Object.hasOwn(labels, page) ? labels[page] : undefined;
}

export function getSpecPageLabel(spec: Spec): string {
    const configured = getConfiguredPageLabel(spec.lang, spec.page);
    if (configured) {
        return configured;
    }

    return extractHeading(spec.entry.body ?? "") ?? spec.page;
}

export function hasSpecPage(specs: readonly SpecMeta[], lang: string, version: string, page: string): boolean {
    return specs.some((spec) => spec.lang === lang && spec.version === version && spec.page === page);
}

export function getVersionsForLang(specs: readonly SpecMeta[], lang: string): string[] {
    return [...new Set(specs.filter((spec) => spec.lang === lang).map((spec) => spec.version))];
}

export function getLanguagesWithSpecs(specs: readonly SpecMeta[]): string[] {
    const available = new Set(specs.map((spec) => spec.lang));
    return LOCALES.filter((locale) => available.has(locale));
}

/** The language whose spec a reader should get: the requested one when it has spec pages, else the default language. */
export function getSpecLanguage(specs: readonly SpecMeta[], lang: string): string {
    return getLanguagesWithSpecs(specs).includes(lang) ? lang : DEFAULT_LOCALE;
}
