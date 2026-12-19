/**
 * One open/close controller for the mobile pages sheet (the sidebar below xl) and the "On this page" bottom sheet.
 * Built on createDisclosure for focus handling and trigger state, adding what modal sheets need: one sheet at a time,
 * background inert, body scroll lock, a shared scrim and Escape that yields to popovers inside a sheet.
 */
import { createDisclosure, type Disclosure } from "./disclosure";
import { createSheetDrag, type SheetDrag } from "./sheet-drag";

type SheetId = "pages" | "toc";

type Sheet = {
    id: SheetId;
    panel: HTMLElement;
    trigger: HTMLElement;
    disclosure: Disclosure;
};

// Everything outside the open sheet becomes inert, so neither Tab nor a click target can reach the page behind it.
// The search <dialog> is deliberately left out: it opens in the top layer from the bar or the pages sheet.
const INERT_SELECTORS: Record<SheetId, string[]> = {
    pages: ["main", "#bottom-bar", "#back-to-top", "#page-rail", "#toc-sheet"],
    toc: ["main", "#bottom-bar", "#back-to-top", "#page-rail", "#sidebar"],
};

export function initSheetController(): void {
    const scrim = document.querySelector<HTMLElement>("[data-sheet-scrim]");
    const desktopQuery = window.matchMedia("(min-width: 80rem)");
    const sheets: Sheet[] = [];
    let active: Sheet | null = null;
    const inertElements = new Set<HTMLElement>();

    function clearInert(): void {
        for (const element of inertElements) {
            element.removeAttribute("inert");
        }
        inertElements.clear();
    }

    function applyInert(sheet: Sheet): void {
        clearInert();
        for (const selector of INERT_SELECTORS[sheet.id]) {
            for (const element of document.querySelectorAll<HTMLElement>(selector)) {
                element.setAttribute("inert", "");
                inertElements.add(element);
            }
        }
    }

    function setChrome(open: boolean): void {
        document.documentElement.toggleAttribute("data-sheet-open", open);
        if (scrim) {
            scrim.hidden = !open;
            if (!open) {
                scrim.style.opacity = "";
            }
        }
    }

    function markDialog(sheet: Sheet, open: boolean): void {
        // The sidebar is a normal column on desktop; only the mobile sheet presents itself as a modal dialog.
        if (sheet.id !== "pages") {
            return;
        }
        if (open) {
            sheet.panel.setAttribute("role", "dialog");
            sheet.panel.setAttribute("aria-modal", "true");
            const label = sheet.panel.dataset.sheetLabel;
            if (label) {
                sheet.panel.setAttribute("aria-label", label);
            }
        } else {
            sheet.panel.removeAttribute("role");
            sheet.panel.removeAttribute("aria-modal");
            sheet.panel.removeAttribute("aria-label");
        }
    }

    function revealActiveHeading(panel: HTMLElement): void {
        const scroller = panel.querySelector<HTMLElement>("[data-toc-scroll]");
        const link = panel.querySelector<HTMLElement>("[data-toc-link][data-active]");
        if (!scroller || !link) {
            return;
        }
        const scrollerRect = scroller.getBoundingClientRect();
        const linkRect = link.getBoundingClientRect();
        if (scrollerRect.height === 0) {
            return;
        }
        const margin = 8;
        if (linkRect.top < scrollerRect.top + margin) {
            scroller.scrollTop += linkRect.top - (scrollerRect.top + margin);
        } else if (linkRect.bottom > scrollerRect.bottom - margin) {
            scroller.scrollTop += linkRect.bottom - (scrollerRect.bottom - margin);
        }
    }

    function initialFocusFor(id: SheetId, panel: HTMLElement): () => HTMLElement | null {
        return () => {
            const close = panel.querySelector<HTMLElement>("[data-sheet-close]");
            if (id === "pages") {
                return close;
            }
            // Open with focus on the current heading, the same row the reader is on.
            return (
                panel.querySelector<HTMLElement>("[data-toc-link][data-active]") ??
                panel.querySelector<HTMLElement>("[data-toc-link]") ??
                close
            );
        };
    }

    for (const panel of document.querySelectorAll<HTMLElement>("[data-sheet]")) {
        const id = panel.dataset.sheet as SheetId | undefined;
        if (id !== "pages" && id !== "toc") {
            continue;
        }
        const trigger = document.querySelector<HTMLElement>(`[data-sheet-trigger="${id}"]`);
        if (!trigger) {
            continue;
        }

        const sheet = { id, panel, trigger } as Sheet;
        const drag: { current?: SheetDrag } = {};
        const disclosure = createDisclosure({
            trigger,
            panel,
            initialFocus: initialFocusFor(id, panel),
            // The shared scrim closes sheets; the window Escape handler below does so after inner popovers.
            closeOnOutsideClick: false,
            closeOnEscape: false,
            restoreFocus: true,
            closeOnLinkClick: false,
            onChange(open) {
                if (open) {
                    active = sheet;
                    markDialog(sheet, true);
                    applyInert(sheet);
                    setChrome(true);
                    drag.current?.bind();
                    if (id === "toc") {
                        requestAnimationFrame(() => revealActiveHeading(panel));
                    }
                } else {
                    drag.current?.unbind();
                    markDialog(sheet, false);
                    if (active === sheet) {
                        active = null;
                        clearInert();
                        setChrome(false);
                    }
                }
            },
        });
        // Only the "On this page" bottom sheet drags down to close. The pages sheet slides in from the side, so a
        // downward drag would move it in a direction it never came from; it closes with its button, the scrim or Escape.
        if (id === "toc") {
            drag.current = createSheetDrag({
                panel,
                canStart: () => disclosure.isOpen() && !desktopQuery.matches && active === sheet,
                onProgress(progress) {
                    if (!scrim) {
                        return;
                    }
                    scrim.style.opacity = progress > 0 ? String(Math.max(0, 1 - progress * 0.7)) : "";
                },
                onDismiss: () => disclosure.close(),
            });
        }
        sheet.disclosure = disclosure;
        sheets.push(sheet);

        // The pages trigger is a real link to the versions index without JavaScript; with the controller it is a button.
        if (trigger.tagName === "A") {
            trigger.setAttribute("role", "button");
            trigger.addEventListener("keydown", (event) => {
                if (event.key === " ") {
                    event.preventDefault();
                    openSheet(sheet);
                }
            });
        }
        trigger.setAttribute("aria-haspopup", "dialog");
        trigger.setAttribute("aria-controls", panel.id);
    }

    function openSheet(sheet: Sheet): void {
        if (active && active !== sheet) {
            // Switching sheets: the previous disclosure closes without clearing the new sheet's chrome or focus.
            const previous = active;
            active = null;
            previous.disclosure.close({ restoreFocus: false });
        }
        active = sheet;
        sheet.disclosure.open();
    }

    function closeSheet(restoreFocus = true): void {
        if (!active) {
            return;
        }
        active.disclosure.close({ restoreFocus });
    }

    scrim?.addEventListener("click", () => closeSheet());

    document.addEventListener("click", (event) => {
        const target = event.target instanceof Element ? event.target : null;
        if (!target) {
            return;
        }

        const trigger = target.closest<HTMLElement>("[data-sheet-trigger]");
        if (trigger) {
            // Let modifier clicks on the no-JS fallback link open the versions index in a new tab as usual.
            if (
                trigger.tagName === "A" &&
                (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0)
            ) {
                return;
            }
            const sheet = sheets.find((entry) => entry.trigger === trigger);
            if (sheet) {
                event.preventDefault();
                openSheet(sheet);
            }
            return;
        }

        if (!active) {
            return;
        }

        const closeButton = target.closest("[data-sheet-close]");
        if (closeButton && active.panel.contains(closeButton)) {
            active.disclosure.close();
            return;
        }

        // Following a link closes the sheet without pulling focus back. Heading links then focus their target so
        // keyboard navigation continues at the section the reader chose.
        // Download links (Resources chips) save a file without navigating, so the sheet stays open.
        const link = target.closest<HTMLAnchorElement>("a[href]:not([download])");
        if (link && active.panel.contains(link)) {
            const href = link.getAttribute("href") ?? "";
            const sheet = active;
            let heading: HTMLElement | null = null;
            if (sheet.id === "toc" && href.startsWith("#")) {
                const id = decodeURIComponent(href.slice(1));
                heading = id ? document.getElementById(id) : null;
            }
            sheet.disclosure.close({ restoreFocus: false });
            if (heading) {
                if (!heading.hasAttribute("tabindex")) {
                    heading.setAttribute("tabindex", "-1");
                }
                heading.focus({ preventScroll: true });
            }
        }
    });

    // Escape closes the active sheet only if nothing inside it handled the key first. Popovers inside the sheet
    // preventDefault (language, version switcher) or stop propagation in capture (Resources); waiting on window
    // lets their handlers run before this one.
    window.addEventListener("keydown", (event) => {
        if (event.key !== "Escape" || event.defaultPrevented || !active) {
            return;
        }
        event.preventDefault();
        active.disclosure.close();
    });

    // The sheets only exist below xl; growing past the breakpoint returns the sidebar to its column and must not
    // leave the page inert.
    desktopQuery.addEventListener("change", (event) => {
        if (event.matches && active) {
            closeSheet(false);
            // Focus was inside the sheet, often on its close button, which is hidden at this width; continue from main
            // instead of the top of the document.
            const focused = document.activeElement;
            if (!(focused instanceof HTMLElement) || focused === document.body || focused.offsetParent === null) {
                document.querySelector<HTMLElement>("main")?.focus({ preventScroll: true });
            }
        }
    });
}
