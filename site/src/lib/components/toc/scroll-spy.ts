// Keeps the page's table of contents, the mobile header and other listeners in step with the heading being read.

export type SectionChangeDetail = { id: string; text: string };

export const SECTION_CHANGE_EVENT = "spec:section-change";

// A heading counts as current once its top crosses this line, below the top edge.
const TOP_OFFSET = 100;

export function initScrollSpy(): void {
    const main = document.querySelector("main");
    if (!main) {
        return;
    }

    const headings = Array.from(main.querySelectorAll<HTMLElement>("h2[id], h3[id], h4[id], h5[id], h6[id]")).filter(
        (heading) => heading.id
    );
    if (headings.length === 0) {
        return;
    }

    const linksById = new Map<string, HTMLAnchorElement[]>();
    for (const link of document.querySelectorAll<HTMLAnchorElement>('a[data-toc-link][href^="#"]')) {
        const id = link.getAttribute("href")?.slice(1);
        if (!id) {
            continue;
        }
        const links = linksById.get(id);
        if (links) {
            links.push(link);
        } else {
            linksById.set(id, [link]);
        }
    }

    const mobileHeaderTextEl = document.querySelector<HTMLElement>("#mobile-curr-section");
    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)");

    let activeHeadingId = "";
    let activeLinkedId = "";

    function findActiveHeading(): HTMLElement | undefined {
        // A short last section can never scroll its heading up to the offset; once the page cannot scroll further,
        // the last heading that is on screen is the one being read.
        const atBottom = window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 2;
        if (atBottom) {
            for (let i = headings.length - 1; i >= 0; i -= 1) {
                const heading = headings[i];
                if (heading && heading.getBoundingClientRect().top < window.innerHeight) {
                    return heading;
                }
            }
        }
        for (let i = headings.length - 1; i >= 0; i -= 1) {
            const heading = headings[i];
            if (heading && heading.getBoundingClientRect().top <= TOP_OFFSET) {
                return heading;
            }
        }
        return undefined;
    }

    // The rail only lists h2 and h3; an h4+ section keeps the nearest listed heading active.
    function closestLinkedId(heading: HTMLElement | undefined): string {
        if (!heading) {
            return "";
        }
        for (let i = headings.indexOf(heading); i >= 0; i -= 1) {
            const id = headings[i]?.id;
            if (id && linksById.has(id)) {
                return id;
            }
        }
        return "";
    }

    function ensureVisible(link: HTMLElement) {
        const container = link.closest<HTMLElement>("[data-toc-scroll]");
        if (!container) {
            return;
        }
        const containerRect = container.getBoundingClientRect();
        if (containerRect.width === 0 || containerRect.height === 0) {
            return;
        }

        const margin = 8;
        const linkRect = link.getBoundingClientRect();
        let delta = 0;
        if (linkRect.top < containerRect.top + margin) {
            delta = linkRect.top - (containerRect.top + margin);
        } else if (linkRect.bottom > containerRect.bottom - margin) {
            delta = linkRect.bottom - (containerRect.bottom - margin);
        }
        if (delta === 0) {
            return;
        }

        container.scrollTo({
            top: container.scrollTop + delta,
            behavior: reduceMotion.matches ? "auto" : "smooth",
        });
    }

    function setActiveLinks(id: string) {
        if (id === activeLinkedId) {
            return;
        }
        activeLinkedId = id;

        for (const [linkId, links] of linksById) {
            const isActive = linkId === id;
            for (const link of links) {
                link.toggleAttribute("data-active", isActive);
                if (isActive) {
                    link.setAttribute("aria-current", "location");
                } else {
                    link.removeAttribute("aria-current");
                }
            }
        }
        for (const link of linksById.get(id) ?? []) {
            ensureVisible(link);
        }
    }

    function update() {
        // At the very top before the first section reaches the line, the first heading is the next one to show.
        const heading = findActiveHeading() ?? headings[0];
        if (!heading) {
            return;
        }
        const text = (heading.textContent ?? "").trim();
        if (mobileHeaderTextEl) {
            mobileHeaderTextEl.textContent = text;
        }
        if (heading.id !== activeHeadingId) {
            activeHeadingId = heading.id;
            document.dispatchEvent(
                new CustomEvent<SectionChangeDetail>(SECTION_CHANGE_EVENT, {
                    detail: { id: heading.id, text },
                })
            );
        }
        setActiveLinks(closestLinkedId(heading));
    }

    const observer = new IntersectionObserver(update, {
        rootMargin: `-${TOP_OFFSET}px 0px -70% 0px`,
        threshold: 0,
    });
    for (const heading of headings) {
        observer.observe(heading);
    }

    window.addEventListener("hashchange", update);
    window.addEventListener("resize", update, { passive: true });
    update();
}
