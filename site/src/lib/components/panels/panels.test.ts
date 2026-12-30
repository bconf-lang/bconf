import { describe, expect, it } from "vitest";
import { parsePanelState } from "./panels";

describe("parsePanelState", () => {
    it("is empty if nothing valid was saved", () => {
        const empty = { split: undefined, heights: {}, open: {} };
        for (const text of [null, "", "null", "1", "[]", '{"split":"a","heights":{"a":"b"},"open":{"a":1}}']) {
            expect(parsePanelState(text)).toEqual(empty);
        }
    });

    it("keeps sizes within the limits", () => {
        const saved = { split: 99, heights: { a: 1, b: 300 }, open: { a: false, b: true } };
        expect(parsePanelState(JSON.stringify(saved))).toEqual({
            split: 75,
            heights: { a: 84, b: 300 },
            open: { a: false, b: true },
        });
    });
});
