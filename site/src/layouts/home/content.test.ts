import { describe, expect, it } from "vitest";
import { en } from "@lib/locale/messages/en";
import { featureIds, tourCards, tourPanelId, tourTabId } from "./content";

function expectEachKeyUsedOnce(kind: string, messageKeys: readonly string[], usedIds: readonly string[]): void {
    for (const key of messageKeys) {
        const count = usedIds.filter((id) => id === key).length;
        expect(count, `${kind} "${key}" should be used once`).toBe(1);
    }
    for (const id of usedIds) {
        expect(messageKeys, `${kind} "${id}" should have copy`).toContain(id);
    }
}

describe("home content", () => {
    it("uses every feature copy entry exactly once", () => {
        expectEachKeyUsedOnce("feature", Object.keys(en.home.features.items), featureIds);
    });

    it("uses every tour card copy entry exactly once", () => {
        expectEachKeyUsedOnce(
            "tour card",
            Object.keys(en.home.tour.cards),
            tourCards.map((card) => card.id)
        );
    });

    it("gives every tour card valid JSON output", () => {
        for (const card of tourCards) {
            expect(() => JSON.parse(card.output), `tour card "${card.id}" output should be JSON`).not.toThrow();
        }
    });

    it("gives every tour card a source sample and a unique panel and tab id", () => {
        const panelIds = new Set<string>();
        const tabIds = new Set<string>();
        for (const card of tourCards) {
            expect(card.sources.length, `tour card "${card.id}" should have a source`).toBeGreaterThan(0);
            for (const source of card.sources) {
                expect(source.code.trim().length, `tour card "${card.id}" source should not be empty`).toBeGreaterThan(
                    0
                );
            }
            panelIds.add(tourPanelId(card.id));
            tabIds.add(tourTabId(card.id));
        }
        expect(panelIds.size).toBe(tourCards.length);
        expect(tabIds.size).toBe(tourCards.length);
    });
});
