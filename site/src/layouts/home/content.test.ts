import { describe, expect, it } from "vitest";
import { en } from "@lib/locale/messages/en";
import { featureIds, tourCards } from "./content";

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
});
