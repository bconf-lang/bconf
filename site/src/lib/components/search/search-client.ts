import { readMessages } from "@lib/locale/client";
import type { Messages } from "@lib/locale/messages/en";

type PagefindSubResult = {
    title: string;
    url: string;
    excerpt: string;
};

type PagefindResultData = {
    url: string;
    excerpt: string;
    meta?: Record<string, string>;
    sub_results?: PagefindSubResult[];
};

type PagefindSearchResponse = {
    results: { data(): Promise<PagefindResultData> }[];
};

type PagefindModule = {
    init(): Promise<void>;
    search(term: string, options?: { filters?: Record<string, string> }): Promise<PagefindSearchResponse>;
};

type SearchEntry = {
    label: string;
    version: string;
    heading: string;
    excerpt: string;
    url: string;
};

const PAGEFIND_URL = "/pagefind/pagefind.js";
const DEBOUNCE_MS = 180;
const MAX_PAGE_RESULTS = 8;
const MAX_ENTRIES = 12;
const OPTION_ID_PREFIX = "spec-search-option-";

let pagefindPromise: Promise<PagefindModule | null> | undefined;

function loadPagefind(): Promise<PagefindModule | null> {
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

// The spec shell tags each page with its version filter, so search follows the page being viewed.
function currentVersion(): string | undefined {
    for (const element of document.querySelectorAll("[data-pagefind-filter]")) {
        const attribute = element.getAttribute("data-pagefind-filter") ?? "";
        for (const part of attribute.split(",")) {
            const trimmed = part.trim();
            if (trimmed.startsWith("version:")) {
                return trimmed.slice("version:".length).trim() || undefined;
            }
        }
    }

    return /\/specs\/([^/]+)/.exec(window.location.pathname)?.[1];
}

function isApplePlatform(): boolean {
    return /Mac|iPhone|iPad|iPod/.test(navigator.userAgent);
}

// Pagefind builds URLs from file paths (`/en/specs/draft/builtins/#ref`); the site's URLs have no trailing slash.
function toSiteUrl(url: string): string {
    return url.replace(/(.)\/(?=#|$)/, "$1");
}

function toEntries(data: PagefindResultData, versionFilter: string | undefined): SearchEntry[] {
    const label = data.meta?.label ?? data.meta?.title ?? "";
    const version = data.meta?.version ?? versionFilter ?? "";
    const subResults = (data.sub_results ?? []).filter(
        (subResult) => Boolean(subResult.excerpt) && Boolean(subResult.url)
    );

    if (subResults.length > 0) {
        return subResults.map((subResult) => ({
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

export function initSpecSearch(): void {
    const root = document.querySelector<HTMLElement>("[data-spec-search]");
    const input = root?.querySelector<HTMLInputElement>("[data-search-input]");
    const panel = root?.querySelector<HTMLElement>("[data-search-panel]");
    const status = root?.querySelector<HTMLElement>("[data-search-status]");
    const results = root?.querySelector<HTMLElement>("[data-search-results]");
    const shortcut = root?.querySelector<HTMLElement>("[data-search-shortcut]");

    if (!root || !input || !panel || !status || !results || !shortcut) {
        return;
    }

    const messages = readMessages<Messages["search"]>(root);
    const labels = {
        noResults: messages.noResults,
        searching: messages.searching,
        unavailable: messages.unavailable,
    };

    shortcut.textContent = isApplePlatform() ? messages.shortcutApple : messages.shortcut;

    let debounceTimer: number | undefined;
    let searchSequence = 0;
    let entries: SearchEntry[] = [];
    let activeIndex = -1;
    let renderedQuery = "";
    let unavailable = false;

    function showShortcut(visible: boolean) {
        shortcut!.hidden = !visible;
    }

    function setStatus(message: string | null) {
        status!.hidden = message === null;
        status!.textContent = message ?? "";
    }

    function clearActiveDescendant() {
        input!.removeAttribute("aria-activedescendant");
    }

    function hidePanel() {
        panel!.hidden = true;
        input!.setAttribute("aria-expanded", "false");
        clearActiveDescendant();
    }

    function setActiveIndex(index: number) {
        activeIndex = index;
        const options = [...results!.querySelectorAll<HTMLAnchorElement>("[data-search-index]")];
        for (const option of options) {
            const optionIndex = Number(option.dataset.searchIndex);
            option.dataset.active = optionIndex === index ? "true" : "false";
        }

        const active = options.find((option) => Number(option.dataset.searchIndex) === index);
        if (active) {
            input!.setAttribute("aria-activedescendant", active.id);
            active.scrollIntoView({ block: "nearest" });
        } else {
            clearActiveDescendant();
        }
    }

    function renderEntries(nextEntries: SearchEntry[]) {
        entries = nextEntries.slice(0, MAX_ENTRIES);
        activeIndex = -1;
        results!.replaceChildren();

        if (entries.length === 0) {
            results!.hidden = true;
            setStatus(labels.noResults);
            input!.setAttribute("aria-expanded", "true");
            clearActiveDescendant();
            return;
        }

        const fragment = document.createDocumentFragment();
        entries.forEach((entry, index) => {
            const link = document.createElement("a");
            link.href = entry.url;
            link.id = `${OPTION_ID_PREFIX}${index}`;
            link.setAttribute("role", "option");
            link.dataset.searchIndex = String(index);
            link.dataset.active = "false";
            link.className = "block rounded-md px-3 py-2 text-sm text-fg data-[active=true]:bg-fill-raised";

            const meta = document.createElement("div");
            meta.className = "flex items-center justify-between gap-2 text-xs";

            const label = document.createElement("span");
            label.className = "truncate font-semibold text-muted";
            label.textContent = entry.label;

            const version = document.createElement("span");
            version.className = "shrink-0 rounded border border-line bg-fill px-1.5 py-0.5 text-[11px] text-muted";
            version.textContent = entry.version;

            meta.append(label);
            if (entry.version) {
                meta.append(version);
            }

            const heading = document.createElement("div");
            heading.className = "mt-0.5 font-medium";
            heading.textContent = entry.heading;

            const excerpt = document.createElement("div");
            excerpt.className =
                "mt-1 text-xs leading-relaxed break-words text-muted [&_mark]:rounded-sm [&_mark]:bg-amber-200 [&_mark]:px-0.5 [&_mark]:text-fg dark:[&_mark]:bg-amber-400/40";
            excerpt.innerHTML = entry.excerpt;

            link.append(meta, heading, excerpt);
            fragment.append(link);
        });

        results!.replaceChildren(fragment);
        results!.hidden = false;
        setStatus(null);
        input!.setAttribute("aria-expanded", "true");
        setActiveIndex(0);
    }

    function renderUnavailable() {
        unavailable = true;
        entries = [];
        renderedQuery = "";
        results!.replaceChildren();
        results!.hidden = true;
        setStatus(labels.unavailable);
        panel!.hidden = false;
        input!.setAttribute("aria-expanded", "true");
        clearActiveDescendant();
    }

    async function runSearch(query: string, sequence: number) {
        const pagefind = await loadPagefind();
        if (sequence !== searchSequence) {
            return;
        }

        if (!pagefind) {
            renderUnavailable();
            return;
        }

        const version = currentVersion();
        const options = version ? { filters: { version } } : {};

        try {
            const response = await pagefind.search(query, options);
            if (sequence !== searchSequence) {
                return;
            }

            const data = await Promise.all(
                response.results.slice(0, MAX_PAGE_RESULTS).map(async (result) => {
                    try {
                        return await result.data();
                    } catch {
                        return null;
                    }
                })
            );

            if (sequence !== searchSequence) {
                return;
            }

            const nextEntries = data
                .filter((result): result is PagefindResultData => result !== null)
                .flatMap((result) => toEntries(result, version));

            renderedQuery = query;
            renderEntries(nextEntries);
        } catch {
            if (sequence !== searchSequence) {
                return;
            }
            renderUnavailable();
        }
    }

    function scheduleSearch() {
        const query = input!.value.trim();
        window.clearTimeout(debounceTimer);
        searchSequence++;

        if (query.length === 0) {
            entries = [];
            renderedQuery = "";
            results!.replaceChildren();
            results!.hidden = true;
            setStatus(null);
            hidePanel();
            showShortcut(true);
            return;
        }

        showShortcut(false);
        if (unavailable) {
            renderUnavailable();
            return;
        }

        const sequence = searchSequence;
        entries = [];
        results!.replaceChildren();
        results!.hidden = true;
        setStatus(labels.searching);
        panel!.hidden = false;
        input!.setAttribute("aria-expanded", "true");
        clearActiveDescendant();

        debounceTimer = window.setTimeout(() => {
            void runSearch(query, sequence);
        }, DEBOUNCE_MS);
    }

    function focusSearch() {
        const sidebar = document.querySelector<HTMLElement>("aside#sidebar");
        sidebar?.setAttribute("data-mobile-state", "open");
        input!.focus();
        input!.select();
    }

    input.addEventListener("focus", () => {
        showShortcut(input.value.length === 0);
        void loadPagefind().then((pagefind) => {
            if (!pagefind) {
                renderUnavailable();
                return;
            }

            if (input.value.trim() && renderedQuery === input.value.trim()) {
                panel.hidden = false;
                input.setAttribute("aria-expanded", "true");
                if (entries.length > 0 && activeIndex < 0) {
                    setActiveIndex(0);
                }
            }
        });
    });

    input.addEventListener("input", () => {
        showShortcut(input.value.length === 0);
        scheduleSearch();
    });

    input.addEventListener("blur", (event) => {
        const next = event.relatedTarget;
        if (next instanceof Node && root.contains(next)) {
            return;
        }
        hidePanel();
        showShortcut(true);
    });

    input.addEventListener("keydown", (event) => {
        if (event.key === "ArrowDown") {
            if (entries.length === 0) {
                return;
            }
            event.preventDefault();
            if (panel.hidden) {
                panel.hidden = false;
                input.setAttribute("aria-expanded", "true");
            }
            const nextIndex = activeIndex < 0 ? 0 : (activeIndex + 1) % entries.length;
            setActiveIndex(nextIndex);
            return;
        }

        if (event.key === "ArrowUp") {
            if (entries.length === 0) {
                return;
            }
            event.preventDefault();
            if (panel.hidden) {
                panel.hidden = false;
                input.setAttribute("aria-expanded", "true");
            }
            const nextIndex = activeIndex <= 0 ? entries.length - 1 : activeIndex - 1;
            setActiveIndex(nextIndex);
            return;
        }

        if (event.key === "Enter") {
            const entry = activeIndex >= 0 ? entries[activeIndex] : undefined;
            if (entry) {
                event.preventDefault();
                window.location.assign(entry.url);
            }
            return;
        }

        if (event.key === "Escape") {
            event.preventDefault();
            window.clearTimeout(debounceTimer);
            searchSequence++;
            if (input.value.length > 0) {
                input.value = "";
                entries = [];
                renderedQuery = "";
                results.replaceChildren();
                results.hidden = true;
                setStatus(null);
                hidePanel();
                showShortcut(true);
            } else {
                hidePanel();
                showShortcut(true);
                input.blur();
            }
        }
    });

    results.addEventListener("mousedown", (event) => {
        // Keep focus on the input while clicking a result so the blur handler does not close the panel first.
        if (event.target instanceof Element && event.target.closest("[data-search-index]")) {
            event.preventDefault();
        }
    });

    results.addEventListener("pointermove", (event) => {
        if (!(event.target instanceof Element)) {
            return;
        }
        const option = event.target.closest<HTMLAnchorElement>("[data-search-index]");
        if (!option) {
            return;
        }
        const index = Number(option.dataset.searchIndex);
        if (index !== activeIndex) {
            setActiveIndex(index);
        }
    });

    document.addEventListener("keydown", (event) => {
        if ((event.metaKey || event.ctrlKey) && !event.altKey && event.key.toLowerCase() === "k") {
            event.preventDefault();
            focusSearch();
        }
    });
}
