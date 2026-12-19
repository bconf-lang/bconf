import { describe, expect, it } from "vitest";
import { en } from "@lib/locale/messages/en";
import { featureIds, tourCards, tourPanelId, tourTabId } from "./content";

// The house style for tour output: every block over several lines, lists of plain values on one line.
function formatTourJson(value: unknown, indent = ""): string {
    const inner = indent + "  ";
    if (Array.isArray(value)) {
        if (value.every((item) => item === null || typeof item !== "object")) {
            return `[${value.map((item) => JSON.stringify(item)).join(", ")}]`;
        }
        if (value.length === 0) {
            return "[]";
        }
        return `[\n${value.map((item) => inner + formatTourJson(item, inner)).join(",\n")}\n${indent}]`;
    }
    if (value !== null && typeof value === "object") {
        const entries = Object.entries(value);
        if (entries.length === 0) {
            return "{}";
        }
        const lines = entries.map(([key, item]) => `${inner}${JSON.stringify(key)}: ${formatTourJson(item, inner)}`);
        return `{\n${lines.join(",\n")}\n${indent}}`;
    }
    return JSON.stringify(value);
}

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

    it("formats every tour card output the same way", () => {
        for (const card of tourCards) {
            expect(card.output, `tour card "${card.id}" output style`).toBe(formatTourJson(JSON.parse(card.output)));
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
