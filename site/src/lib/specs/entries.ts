import { getCollection, type CollectionEntry } from "astro:content";
import { DEFAULT_LOCALE, LOCALES, SPEC_PAGE_LABELS, SPEC_PAGE_ORDER } from "./config";
import { isDraftSpecVersion, isReleasedSpecVersion } from "./versions";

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

export function getSpecSourceUrl(spec: SpecMeta): string {
    const relativePath =
        spec.lang === DEFAULT_LOCALE
            ? `${spec.version}/${spec.page}.md`
            : `${spec.version}/${spec.lang}/${spec.page}.md`;
    return `https://github.com/bconf-lang/bconf/blob/main/versions/${relativePath}`;
}

function extractHeading(body: string): string | undefined {
    const match = /^#\s+(.+?)\s*$/m.exec(body);
    const heading = match?.[1]?.replace(/`/g, "").trim();
    return heading || undefined;
}

export function getSpecPageLabel(spec: Spec): string {
    const configured = SPEC_PAGE_LABELS[spec.page];
    if (configured) {
        return configured;
    }

    return extractHeading(spec.entry.body ?? "") ?? spec.page;
}

export function getSpecTitle(spec: Spec): string {
    const label = getSpecPageLabel(spec);
    return spec.page === "spec" ? `bconf ${spec.version}` : `bconf ${spec.version} · ${label}`;
}

export function getOrderedSpecPages(specs: readonly Spec[], lang: string, version: string): Spec[] {
    return specs
        .filter((spec) => spec.lang === lang && spec.version === version)
        .toSorted((a, b) => {
            const leftIndex = SPEC_PAGE_ORDER.indexOf(a.page);
            const rightIndex = SPEC_PAGE_ORDER.indexOf(b.page);

            if (leftIndex !== -1 || rightIndex !== -1) {
                if (leftIndex === -1) {
                    return 1;
                }

                if (rightIndex === -1) {
                    return -1;
                }

                return leftIndex - rightIndex;
            }

            return a.page.localeCompare(b.page);
        });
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
