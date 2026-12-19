// Keeps centred control tooltips inside the viewport by shifting them horizontally when they would clip at an edge.

const VIEWPORT_MARGIN = 8;

export function initControlTooltips(): void {
    const hosts = document.querySelectorAll<HTMLElement>("[data-tooltip-host]:not([data-tooltip-ready])");
    for (const host of hosts) {
        host.setAttribute("data-tooltip-ready", "");

        const position = () => {
            const tooltip = host.querySelector<HTMLElement>(".control-tooltip");
            if (!tooltip) {
                return;
            }
            tooltip.style.removeProperty("--tooltip-shift");
            if (getComputedStyle(tooltip).display === "none") {
                return;
            }

            const rect = tooltip.getBoundingClientRect();
            let shift = 0;
            if (rect.left < VIEWPORT_MARGIN) {
                shift = VIEWPORT_MARGIN - rect.left;
            } else if (rect.right > window.innerWidth - VIEWPORT_MARGIN) {
                shift = window.innerWidth - VIEWPORT_MARGIN - rect.right;
            }
            if (shift !== 0) {
                tooltip.style.setProperty("--tooltip-shift", `${shift}px`);
            }
        };

        host.addEventListener("pointerenter", position);
        host.addEventListener("focusin", position);
        window.addEventListener("resize", position);
    }
}
