import { getAllPages, getPageHeadings } from "@lib/specs/pages";
import type { TourCardData } from "./content";

// Card anchors point into the spec page the home page links to; a stale anchor would dead-end readers.
export async function checkTourAnchors(cards: readonly TourCardData[], specUrl: string): Promise<void> {
    const page = (await getAllPages()).find((candidate) => candidate.url === specUrl);
    if (!page) {
        throw new Error(`Tour cards link to "${specUrl}", which is not a spec page`);
    }

    const headingIds = new Set((await getPageHeadings(page)).map((heading) => heading.slug));
    for (const card of cards) {
        if (!headingIds.has(card.anchor)) {
            throw new Error(`Tour card "${card.id}" links to missing heading "#${card.anchor}" on "${specUrl}"`);
        }
    }
}
