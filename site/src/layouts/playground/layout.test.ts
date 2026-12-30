import { describe, expect, it } from "vitest";
import { parseLayout } from "./layout";

describe("parseLayout", () => {
    it("has defaults if nothing valid was saved", () => {
        const empty = { split: undefined, heights: {}, closed: [] };
        for (const text of [null, "", "null", "[1]", '"a"', '{"split":"a","heights":[1],"closed":"files"}']) {
            expect(parseLayout(text)).toEqual(empty);
        }
    });

    it("keeps sizes within the limits, and leaves out what it does not know", () => {
        const saved = { split: 99, heights: { files: 1, problems: 300, other: 5 }, closed: ["files", "other"] };
        expect(parseLayout(JSON.stringify(saved))).toEqual({
            split: 75,
            heights: { files: 84, problems: 300 },
            closed: ["files"],
        });
    });
});
