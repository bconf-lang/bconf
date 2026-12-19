import { readMessages } from "@lib/locale/client";
import { format } from "@lib/locale/format";
import type { Messages } from "@lib/locale/messages/en";
import { groupEntries, loadPagefind, queryPagefind, type SearchEntry } from "@lib/search/pagefind";

type JumpItem = {
    label: string;
    href: string;
    description?: string;
};

type GroupElements = {
    root: HTMLElement;
    rows: HTMLElement;
};

const DEBOUNCE_MS = 180;
const OPTION_ID_PREFIX = "spec-search-option-";

function isApplePlatform(): boolean {
    return /Mac|iPhone|iPad|iPod/.test(navigator.userAgent);
}

/** Swaps the Kbd shortcut hint to ⌘K on Apple platforms. */
export function applySearchShortcutLabels(root: ParentNode = document): void {
    const apple = isApplePlatform();
    for (const kbd of root.querySelectorAll<HTMLElement>("[data-search-shortcut]")) {
        const label = apple ? kbd.dataset.shortcutApple : kbd.dataset.shortcut;
        if (label) {
            kbd.textContent = label;
        }
    }
}

function cloneTemplate<T extends Element>(template: HTMLTemplateElement | null): T | null {
    const first = template?.content.firstElementChild;
    return first ? (first.cloneNode(true) as T) : null;
}

export function initSearchDialog(): void {
    const dialog = document.querySelector<HTMLDialogElement>("[data-search-dialog]");
    if (!dialog || dialog.dataset.searchReady === "true") {
        return;
    }
    dialog.dataset.searchReady = "true";

    const input = dialog.querySelector<HTMLInputElement>("[data-search-input]");
    const results = dialog.querySelector<HTMLElement>("[data-search-results]");
    const empty = dialog.querySelector<HTMLElement>("[data-search-empty]");
    const status = dialog.querySelector<HTMLElement>("[data-search-status]");
    const statusText = dialog.querySelector<HTMLElement>("[data-search-status-text]");
    const spinner = dialog.querySelector<HTMLElement>("[data-search-spinner]");
    const scopeButton = dialog.querySelector<HTMLButtonElement>("[data-search-scope]");
    const cancelButton = dialog.querySelector<HTMLButtonElement>("[data-search-cancel]");
    const groupTemplate = dialog.querySelector<HTMLTemplateElement>("[data-search-group-template]");
    const resultTemplate = dialog.querySelector<HTMLTemplateElement>("[data-search-result-template]");
    const jumpTemplate = dialog.querySelector<HTMLTemplateElement>("[data-search-jump-template]");
    const emptyTemplate = dialog.querySelector<HTMLTemplateElement>("[data-search-empty-template]");

    if (
        !input ||
        !results ||
        !empty ||
        !status ||
        !statusText ||
        !spinner ||
        !scopeButton ||
        !cancelButton ||
        !groupTemplate ||
        !resultTemplate ||
        !jumpTemplate ||
        !emptyTemplate
    ) {
        return;
    }

    const messages = readMessages<Messages["search"]>(dialog);
    const version = dialog.dataset.version ?? "";
    let jumpItems: JumpItem[] = [];
    try {
        jumpItems = JSON.parse(dialog.dataset.jump ?? "[]") as JumpItem[];
    } catch {
        jumpItems = [];
    }

    applySearchShortcutLabels(document);

    let debounceTimer: number | undefined;
    let searchSequence = 0;
    let activeIndex = -1;
    let options: HTMLAnchorElement[] = [];
    let allVersions = false;
    let unavailable = false;
    let opener: HTMLElement | null = null;

    function setStatus(message: string | null, loading = false) {
        status!.hidden = message === null;
        statusText!.textContent = message ?? "";
        spinner!.hidden = !loading;
    }

    function clearActiveDescendant() {
        input!.removeAttribute("aria-activedescendant");
    }

    function clearResults() {
        options = [];
        activeIndex = -1;
        results!.replaceChildren();
        empty!.replaceChildren();
        results!.hidden = true;
        empty!.hidden = true;
        input!.setAttribute("aria-expanded", "false");
        clearActiveDescendant();
    }

    function refreshOptions() {
        options = [...results!.querySelectorAll<HTMLAnchorElement>("[data-search-option]")];
        options.forEach((option, index) => {
            option.id = `${OPTION_ID_PREFIX}${index}`;
            option.dataset.searchIndex = String(index);
        });
    }

    function setActiveIndex(index: number) {
        activeIndex = index;
        options.forEach((option, optionIndex) => {
            const active = optionIndex === index;
            option.dataset.active = active ? "true" : "false";
            option.setAttribute("aria-selected", active ? "true" : "false");
        });

        const active = options[index];
        if (active) {
            input!.setAttribute("aria-activedescendant", active.id);
            active.scrollIntoView({ block: "nearest" });
        } else {
            clearActiveDescendant();
        }
    }

    function finishRender() {
        if (results!.childElementCount === 0) {
            results!.hidden = true;
            input!.setAttribute("aria-expanded", "false");
            return;
        }

        results!.hidden = false;
        input!.setAttribute("aria-expanded", "true");
        refreshOptions();
        setActiveIndex(options.length > 0 ? 0 : -1);
    }

    function createGroup(label: string, groupIndex: number, badgeVersion?: string): GroupElements | null {
        const root = cloneTemplate<HTMLElement>(groupTemplate);
        if (!root) {
            return null;
        }
        const labelEl = root.querySelector<HTMLElement>("[data-search-group-label]");
        const badgeWrap = root.querySelector<HTMLElement>("[data-search-group-badge]");
        const badgeText = root.querySelector<HTMLElement>("[data-search-badge-text]");
        const rows = root.querySelector<HTMLElement>("[data-search-group-rows]");
        if (!labelEl || !badgeWrap || !badgeText || !rows) {
            return null;
        }

        labelEl.id = `spec-search-group-${groupIndex}`;
        labelEl.textContent = label;
        root.setAttribute("aria-labelledby", labelEl.id);
        if (badgeVersion) {
            badgeWrap.hidden = false;
            badgeText.textContent = badgeVersion;
        }

        return { root, rows };
    }

    function createResultRow(entry: SearchEntry): HTMLAnchorElement | null {
        const row = cloneTemplate<HTMLAnchorElement>(resultTemplate);
        if (!row) {
            return null;
        }
        const heading = row.querySelector<HTMLElement>("[data-search-heading]");
        const excerpt = row.querySelector<HTMLElement>("[data-search-excerpt]");
        if (!heading || !excerpt) {
            return null;
        }

        row.href = entry.url;
        heading.textContent = entry.heading;
        // Pagefind excerpt markup is generated from our own indexed pages and carries the <mark> highlights.
        excerpt.innerHTML = entry.excerpt;
        return row;
    }

    function renderJumpTo() {
        clearResults();
        setStatus(null);
        const items = jumpItems.filter((item) => Boolean(item.label) && Boolean(item.href));
        if (items.length === 0) {
            return;
        }

        const group = createGroup(messages.jumpTo, 0);
        if (!group) {
            return;
        }

        for (const item of items) {
            const row = cloneTemplate<HTMLAnchorElement>(jumpTemplate);
            if (!row) {
                continue;
            }
            const label = row.querySelector<HTMLElement>("[data-search-jump-label]");
            const description = row.querySelector<HTMLElement>("[data-search-jump-description]");
            if (!label || !description) {
                continue;
            }
            row.href = item.href;
            label.textContent = item.label;
            if (item.description) {
                description.textContent = item.description;
                description.hidden = false;
            }
            group.rows.append(row);
        }

        results!.append(group.root);
        finishRender();
    }

    function renderEmpty(query: string) {
        clearResults();
        setStatus(null);
        const content = cloneTemplate<HTMLElement>(emptyTemplate);
        if (!content) {
            return;
        }
        const title = content.querySelector<HTMLElement>("[data-search-empty-title]");
        const hint = content.querySelector<HTMLElement>("[data-search-empty-hint]");
        const allButton = content.querySelector<HTMLButtonElement>("[data-search-empty-all]");
        if (!title || !hint || !allButton) {
            return;
        }

        title.textContent = format(messages.noResultsFor, { query });
        hint.textContent = messages.noResultsHint;
        allButton.textContent = messages.searchAllVersions;
        allButton.hidden = allVersions || !version;
        allButton.addEventListener("click", () => {
            if (allVersions) {
                return;
            }
            setAllVersions(true);
            input!.focus();
            runSearchInput(true);
        });

        empty!.replaceChildren(content);
        empty!.hidden = false;
        input!.setAttribute("aria-expanded", "false");
        clearActiveDescendant();
    }

    function renderResults(entries: SearchEntry[], query: string) {
        clearResults();
        setStatus(null);
        if (entries.length === 0) {
            renderEmpty(query);
            return;
        }

        const fragment = document.createDocumentFragment();
        groupEntries(entries).forEach((item, groupIndex) => {
            const group = createGroup(item.label, groupIndex, allVersions ? item.version : undefined);
            if (!group) {
                return;
            }
            for (const entry of item.entries) {
                const row = createResultRow(entry);
                if (row) {
                    group.rows.append(row);
                }
            }
            fragment.append(group.root);
        });

        results!.append(fragment);
        finishRender();
    }

    function renderUnavailable() {
        unavailable = true;
        clearResults();
        setStatus(messages.unavailable);
    }

    async function runSearch(query: string, sequence: number) {
        const entries = await queryPagefind(query, { version, allVersions });
        if (sequence !== searchSequence || !dialog!.open) {
            return;
        }
        if (entries === null) {
            renderUnavailable();
            return;
        }
        renderResults(entries, query);
    }

    function runSearchInput(immediate = false) {
        const query = input!.value.trim();
        window.clearTimeout(debounceTimer);
        searchSequence++;
        const sequence = searchSequence;

        if (query.length === 0) {
            renderJumpTo();
            return;
        }

        if (unavailable) {
            renderUnavailable();
            return;
        }

        clearResults();
        setStatus(messages.searching, true);
        const execute = () => {
            void runSearch(query, sequence);
        };
        if (immediate) {
            execute();
        } else {
            debounceTimer = window.setTimeout(execute, DEBOUNCE_MS);
        }
    }

    function setAllVersions(next: boolean) {
        allVersions = next;
        scopeButton!.setAttribute("aria-pressed", next ? "true" : "false");
        scopeButton!.dataset.pressed = next ? "true" : "false";
    }

    function openDialog(trigger?: HTMLElement | null) {
        if (dialog!.open) {
            input!.focus();
            input!.select();
            return;
        }

        const focused = document.activeElement;
        opener = trigger ?? (focused instanceof HTMLElement && focused !== document.body ? focused : null);
        unavailable = false;
        input!.value = "";
        setAllVersions(false);
        window.clearTimeout(debounceTimer);
        searchSequence++;
        void loadPagefind();
        dialog!.showModal();
        renderJumpTo();
        input!.focus();
        input!.select();
    }

    function closeDialog() {
        if (!dialog!.open) {
            return;
        }
        window.clearTimeout(debounceTimer);
        searchSequence++;
        dialog!.close();
        const target = opener;
        opener = null;
        if (target?.isConnected) {
            target.focus({ preventScroll: true });
        }
    }

    input.addEventListener("input", () => {
        runSearchInput();
    });

    input.addEventListener("keydown", (event) => {
        if (event.key === "ArrowDown") {
            if (options.length === 0) {
                return;
            }
            event.preventDefault();
            const nextIndex = activeIndex < 0 ? 0 : (activeIndex + 1) % options.length;
            setActiveIndex(nextIndex);
            return;
        }

        if (event.key === "ArrowUp") {
            if (options.length === 0) {
                return;
            }
            event.preventDefault();
            const nextIndex = activeIndex <= 0 ? options.length - 1 : activeIndex - 1;
            setActiveIndex(nextIndex);
            return;
        }

        if (event.key === "Enter") {
            const option = activeIndex >= 0 ? options[activeIndex] : undefined;
            if (option) {
                event.preventDefault();
                // A result on the current page only changes the fragment, so the page does not unload; close the
                // palette first so the reader sees where they landed.
                closeDialog();
                window.location.assign(option.href);
            }
        }
    });

    dialog.addEventListener("keydown", (event) => {
        if (event.key === "Escape") {
            event.preventDefault();
            event.stopPropagation();
            closeDialog();
        }
    });

    dialog.addEventListener("cancel", (event) => {
        event.preventDefault();
        closeDialog();
    });

    dialog.addEventListener("click", (event) => {
        // A click on the dialog element itself is a click on the backdrop outside the panel.
        if (event.target === dialog) {
            closeDialog();
        }
    });

    dialog.addEventListener("close", () => {
        window.clearTimeout(debounceTimer);
        searchSequence++;
    });

    cancelButton.addEventListener("click", () => {
        closeDialog();
    });

    scopeButton.addEventListener("click", () => {
        setAllVersions(!allVersions);
        if (input.value.trim().length === 0) {
            return;
        }
        input.focus();
        runSearchInput(true);
    });

    results.addEventListener("mousedown", (event) => {
        // Keep focus on the input while clicking a result so keyboard navigation carries on from there.
        if (event.target instanceof Element && event.target.closest("[data-search-option]")) {
            event.preventDefault();
        }
    });

    results.addEventListener("click", (event) => {
        // Same as Enter: a plain click on a result on the current page must not leave the palette open. Modified
        // clicks open a new tab and keep the palette.
        if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) {
            return;
        }
        if (event.target instanceof Element && event.target.closest("[data-search-option]")) {
            closeDialog();
        }
    });

    results.addEventListener("pointermove", (event) => {
        if (!(event.target instanceof Element)) {
            return;
        }
        const option = event.target.closest<HTMLAnchorElement>("[data-search-option]");
        if (!option) {
            return;
        }
        const index = options.indexOf(option);
        if (index !== -1 && index !== activeIndex) {
            setActiveIndex(index);
        }
    });

    document.addEventListener("click", (event) => {
        if (!(event.target instanceof Element)) {
            return;
        }
        const trigger = event.target.closest<HTMLElement>("[data-search-open]");
        if (!trigger) {
            return;
        }
        event.preventDefault();
        openDialog(trigger);
    });

    document.addEventListener("keydown", (event) => {
        if ((event.metaKey || event.ctrlKey) && !event.altKey && event.key.toLowerCase() === "k") {
            event.preventDefault();
            if (dialog.open) {
                input.focus();
                input.select();
            } else {
                openDialog();
            }
        }
    });
}
