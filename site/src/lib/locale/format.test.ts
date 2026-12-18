import { describe, expect, it } from "vitest";
import { format } from "./format";

describe("format", () => {
    it("replaces named placeholders", () => {
        expect(format("bconf {version} · {label}", { version: "v0.5.2", label: "Types" })).toBe("bconf v0.5.2 · Types");
    });

    it("replaces repeated placeholders", () => {
        expect(format("{name} and {name}", { name: "bconf" })).toBe("bconf and bconf");
    });

    it("leaves unknown placeholders as-is", () => {
        expect(format("Hello {name}, {missing}!", { name: "Ada" })).toBe("Hello Ada, {missing}!");
    });

    it("accepts numbers and other values", () => {
        expect(format("Line {line} of {total}", { line: 2, total: 10 })).toBe("Line 2 of 10");
        expect(format("{count}", { count: 0 })).toBe("0");
        expect(format("{text}", { text: "" })).toBe("");
    });

    it("leaves placeholders whose value is undefined", () => {
        expect(format("Value: {value}", { value: undefined as unknown as string })).toBe("Value: {value}");
    });
});
