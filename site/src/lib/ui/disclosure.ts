/** Shared open/close behaviour for popovers and sheets; no menu roles, callers own the markup and styling. */

export type DisclosureInitialFocus = HTMLElement | string | (() => HTMLElement | null | undefined) | null;

export type DisclosureOptions = {
    trigger: HTMLElement;
    panel: HTMLElement;
    onChange?: (open: boolean) => void;
    initialFocus?: DisclosureInitialFocus;
    closeOnOutsideClick?: boolean;
    closeOnEscape?: boolean;
    restoreFocus?: boolean;
    closeOnLinkClick?: boolean;
};

export type DisclosureCloseOptions = {
    restoreFocus?: boolean;
};

export type Disclosure = {
    open(): void;
    close(options?: DisclosureCloseOptions): void;
    toggle(): void;
    isOpen(): boolean;
};

const FOCUSABLE_SELECTOR = [
    "a[href]",
    "area[href]",
    "button:not([disabled])",
    "input:not([disabled]):not([type='hidden'])",
    "select:not([disabled])",
    "textarea:not([disabled])",
    "iframe",
    "[tabindex]:not([tabindex='-1'])",
].join(",");

function firstFocusable(container: HTMLElement): HTMLElement | null {
    for (const element of container.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)) {
        if (element.tabIndex < 0) {
            continue;
        }
        if (element.closest("[hidden], [inert]") || element.getAttribute("aria-hidden") === "true") {
            continue;
        }
        return element;
    }
    return null;
}

function resolveInitialFocus(panel: HTMLElement, initialFocus: DisclosureInitialFocus | undefined): HTMLElement | null {
    if (typeof initialFocus === "function") {
        const target = initialFocus();
        if (target) {
            return target;
        }
    } else if (typeof initialFocus === "string") {
        const target = panel.querySelector<HTMLElement>(initialFocus);
        if (target) {
            return target;
        }
    } else if (initialFocus) {
        return initialFocus;
    }
    return firstFocusable(panel);
}

export function createDisclosure(options: DisclosureOptions): Disclosure {
    const {
        trigger,
        panel,
        onChange,
        initialFocus,
        closeOnOutsideClick = true,
        closeOnEscape = true,
        restoreFocus = true,
        closeOnLinkClick = false,
    } = options;

    let isOpenState = false;
    trigger.setAttribute("aria-expanded", "false");
    panel.dataset.state = "closed";

    function onDocumentClick(event: MouseEvent): void {
        const target = event.target;
        if (target instanceof Node && (panel.contains(target) || trigger.contains(target))) {
            return;
        }
        // The click already moved focus to whatever was clicked; do not pull it back to the trigger.
        close({ restoreFocus: false });
    }

    function onDocumentKeydown(event: KeyboardEvent): void {
        // Another control inside the overlay may have handled Escape first, such as clearing a search input.
        if (event.key !== "Escape" || event.defaultPrevented) {
            return;
        }
        event.preventDefault();
        close();
    }

    function onPanelClick(event: MouseEvent): void {
        const target = event.target;
        if (target instanceof Element && target.closest("a[href]")) {
            close({ restoreFocus: false });
        }
    }

    function open(): void {
        if (isOpenState) {
            return;
        }
        isOpenState = true;
        panel.dataset.state = "open";
        trigger.setAttribute("aria-expanded", "true");
        if (closeOnOutsideClick) {
            document.addEventListener("click", onDocumentClick);
        }
        if (closeOnEscape) {
            document.addEventListener("keydown", onDocumentKeydown);
        }
        if (closeOnLinkClick) {
            panel.addEventListener("click", onPanelClick);
        }
        onChange?.(true);

        const target = resolveInitialFocus(panel, initialFocus) ?? panel;
        if (target === panel && !panel.hasAttribute("tabindex")) {
            panel.setAttribute("tabindex", "-1");
        }
        target.focus();
    }

    function close(closeOptions: DisclosureCloseOptions = {}): void {
        if (!isOpenState) {
            return;
        }
        isOpenState = false;
        panel.dataset.state = "closed";
        trigger.setAttribute("aria-expanded", "false");
        document.removeEventListener("click", onDocumentClick);
        document.removeEventListener("keydown", onDocumentKeydown);
        panel.removeEventListener("click", onPanelClick);
        onChange?.(false);

        if (closeOptions.restoreFocus ?? restoreFocus) {
            trigger.focus();
        }
    }

    return {
        open,
        close,
        toggle() {
            if (isOpenState) {
                close();
            } else {
                open();
            }
        },
        isOpen() {
            return isOpenState;
        },
    };
}
