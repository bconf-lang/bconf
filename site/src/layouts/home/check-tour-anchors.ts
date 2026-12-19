import { getAllPages, getPageHeadings, type SpecPage } from "@lib/specs/pages";
import type { TourCardData } from "./content";

// Card anchors point into a page of the latest spec version; a stale anchor or a page the version lacks would
// dead-end readers, so the build fails and names the page.
export async function checkTourAnchors(cards: readonly TourCardData[], specUrl: string): Promise<void> {
    const pages = await getAllPages();
    const rootPage = pages.find((candidate) => candidate.url === specUrl);
    if (!rootPage) {
        throw new Error(`Tour cards link to "${specUrl}", which is not a spec page`);
    }

    const headingIds = new Map<string, Set<string>>();
    async function headingsOf(page: SpecPage): Promise<Set<string>> {
        let ids = headingIds.get(page.url);
        if (!ids) {
            ids = new Set((await getPageHeadings(page)).map((heading) => heading.slug));
            headingIds.set(page.url, ids);
        }
        return ids;
    }

    for (const card of cards) {
        const page = card.page
            ? pages.find(
                  (candidate) =>
                      candidate.lang === rootPage.lang &&
                      candidate.version === rootPage.version &&
                      candidate.page === card.page
              )
            : rootPage;
        if (!page) {
            throw new Error(
                `Tour card "${card.id}" links to page "${card.page}", which version "${rootPage.version}" (${rootPage.lang}) does not have`
            );
        }

        const ids = await headingsOf(page);
        if (!ids.has(card.anchor)) {
            throw new Error(
                `Tour card "${card.id}" links to missing heading "#${card.anchor}" on page "${page.page}" (${page.url})`
            );
        }
    }
}
