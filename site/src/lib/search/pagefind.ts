// Pagefind data layer for the search palette: loading the index, querying it with or without the version filter, and
// turning its results into plain objects the DOM controller can render.

type PagefindSubResult = {
    title: string;
    url: string;
    excerpt: string;
    // Word positions of the matches in this section; more matches = a better section.
    locations?: number[];
};

export type PagefindResultData = {
    url: string;
    excerpt: string;
    meta?: Record<string, string>;
    sub_results?: PagefindSubResult[];
};

export type PagefindSearchResponse = {
    results: { data(): Promise<PagefindResultData> }[];
};

type PagefindModule = {
    init(): Promise<void>;
    search(term: string, options?: { filters?: Record<string, string> }): Promise<PagefindSearchResponse>;
};

export type SearchEntry = {
    label: string;
    version: string;
    heading: string;
    excerpt: string;
    url: string;
};

export type SearchGroup = {
    label: string;
    version: string;
    entries: SearchEntry[];
};

export type SearchScope = {
    version?: string;
    allVersions?: boolean;
};

const PAGEFIND_URL = "/pagefind/pagefind.js";
export const MAX_PAGE_RESULTS = 8;
export const MAX_ENTRIES = 12;
// A page with many matching sections (the grammar page has one per rule) would otherwise fill every row.
export const MAX_ENTRIES_PER_PAGE = 4;

let pagefindPromise: Promise<PagefindModule | null> | undefined;

export function loadPagefind(): Promise<PagefindModule | null> {
    pagefindPromise ??= (async () => {
        try {
            const module = (await import(/* @vite-ignore */ PAGEFIND_URL)) as PagefindModule;
            await module.init();
            return module;
        } catch {
            // `astro dev` does not build the static Pagefind index.
            return null;
        }
    })();

    return pagefindPromise;
}

// Pagefind builds URLs from file paths (`/en/specs/draft/builtins/#ref`); the site's URLs have no trailing slash.
export function toSiteUrl(url: string): string {
    return url.replace(/(.)\/(?=#|$)/, "$1");
}

export function toEntries(data: PagefindResultData, versionFilter: string | undefined): SearchEntry[] {
    const label = data.meta?.label ?? data.meta?.title ?? "";
    const version = data.meta?.version ?? versionFilter ?? "";
    const subResults = (data.sub_results ?? []).filter(
        (subResult) => Boolean(subResult.excerpt) && Boolean(subResult.url)
    );

    if (subResults.length > 0) {
        const best = subResults
            .map((subResult, index) => ({ subResult, index, matches: subResult.locations?.length ?? 0 }))
            .toSorted((a, b) => b.matches - a.matches || a.index - b.index)
            .slice(0, MAX_ENTRIES_PER_PAGE)
            .toSorted((a, b) => a.index - b.index)
            .map(({ subResult }) => subResult);
        return best.map((subResult) => ({
            label,
            version,
            heading: subResult.title || label,
            excerpt: subResult.excerpt,
            url: toSiteUrl(subResult.url),
        }));
    }

    if (!data.excerpt || !data.url) {
        return [];
    }

    return [
        {
            label,
            version,
            heading: data.meta?.title ?? label,
            excerpt: data.excerpt,
            url: toSiteUrl(data.url),
        },
    ];
}

// Fetches result data for the top matches and flattens the page sections into entries. A result whose data fails to
// load is skipped rather than failing the whole search.
export async function collectEntries(
    response: PagefindSearchResponse,
    versionFilter: string | undefined
): Promise<SearchEntry[]> {
    const data = await Promise.all(
        response.results.slice(0, MAX_PAGE_RESULTS).map(async (result) => {
            try {
                return await result.data();
            } catch {
                return null;
            }
        })
    );

    return data
        .filter((result): result is PagefindResultData => result !== null)
        .flatMap((result) => toEntries(result, versionFilter))
        .slice(0, MAX_ENTRIES);
}

// Groups consecutive first-seen page and version together so the group label is printed once, not per row.
export function groupEntries(entries: readonly SearchEntry[]): SearchGroup[] {
    const groups: SearchGroup[] = [];
    const byKey = new Map<string, SearchGroup>();

    for (const entry of entries) {
        const key = `${entry.label}\u0000${entry.version}`;
        let group = byKey.get(key);
        if (!group) {
            group = { label: entry.label, version: entry.version, entries: [] };
            byKey.set(key, group);
            groups.push(group);
        }
        group.entries.push(entry);
    }

    return groups;
}

// Returns null when the index is unavailable (dev server, failed load), so the UI can show the built-site message.
export async function queryPagefind(query: string, scope: SearchScope = {}): Promise<SearchEntry[] | null> {
    const pagefind = await loadPagefind();
    if (!pagefind) {
        return null;
    }

    const version = scope.allVersions ? undefined : scope.version;
    const options = version ? { filters: { version } } : {};

    try {
        const response = await pagefind.search(query, options);
        return await collectEntries(response, version);
    } catch {
        return null;
    }
}
