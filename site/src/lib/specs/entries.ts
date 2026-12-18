import { getCollection, type CollectionEntry } from "astro:content";
import { getMessages } from "../locale/messages";
import { DEFAULT_LOCALE, LOCALES } from "../config";
import { isDraftSpecVersion, isReleasedSpecVersion, summarizeSpecVersions } from "./versions";

export type SpecMeta = {
    version: string;
    lang: string;
    page: string;
};

export type Spec = SpecMeta & {
    entry: CollectionEntry<"specs">;
};

export function parseSpecId(id: string): SpecMeta {
    const parts = id.split("/");
    const version = parts[0];
    if (!isDraftSpecVersion(version) && !isReleasedSpecVersion(version)) {
        throw new Error(`Spec folder "versions/${version}" must be named "draft" or "v<major>.<minor>.<patch>"`);
    }

    if (parts.length === 2) {
        return { version, lang: DEFAULT_LOCALE, page: parts[1] };
    }

    if (parts.length === 3 && LOCALES.includes(parts[1])) {
        return { version, lang: parts[1], page: parts[2] };
    }

    throw new Error(`Unexpected spec content id "${id}"`);
}

export async function getSpecs(): Promise<Spec[]> {
    const entries = await getCollection("specs");
    return entries.map((entry) => ({ entry, ...parseSpecId(entry.id) }));
}

export function getSpecUrl(spec: Pick<SpecMeta, "lang" | "version" | "page">): string {
    const root = `/${spec.lang}/specs/${spec.version}`;
    return spec.page === "spec" ? root : `${root}/${spec.page}`;
}

export type LatestSpec = {
    version: string | undefined;
    url: string;
};

/** The newest release for a language, or the draft before the first release, and its URL. */
export async function getLatestSpec(lang: string = DEFAULT_LOCALE): Promise<LatestSpec> {
    const specs = await getSpecs();
    const summary = summarizeSpecVersions(specs.filter((spec) => spec.lang === lang).map((spec) => spec.version));
    const version = summary.latest ?? (summary.draft ? "draft" : undefined);
    return { version, url: version ? `/${lang}/specs/${version}` : `/${lang}/specs` };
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
    const configured = LOCALES.filter((locale) => available.has(locale));
    const extra = [...available].filter((locale) => !LOCALES.includes(locale)).sort();
    return [...configured, ...extra];
}
