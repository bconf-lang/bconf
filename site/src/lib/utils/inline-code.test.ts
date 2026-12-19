import { describe, expect, it } from "vitest";
import { parseInlineCode } from "./inline-code";

describe("parseInlineCode", () => {
    it("returns plain text as one non-code part", () => {
        expect(parseInlineCode("Plain text")).toEqual([{ text: "Plain text", code: false }]);
    });

    it("marks the pieces between backticks as code", () => {
        expect(parseInlineCode("Use `foo` and `bar` here")).toEqual([
            { text: "Use ", code: false },
            { text: "foo", code: true },
            { text: " and ", code: false },
            { text: "bar", code: true },
            { text: " here", code: false },
        ]);
    });

    it("keeps empty pieces around adjacent backticks", () => {
        expect(parseInlineCode("a``b")).toEqual([
            { text: "a", code: false },
            { text: "", code: true },
            { text: "b", code: false },
        ]);
    });
});
