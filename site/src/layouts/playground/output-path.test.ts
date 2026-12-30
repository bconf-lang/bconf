import { writeKeyPath } from "@bconf/language-service/utils";
import { describe, expect, it } from "vitest";
import { findLine, findPath } from "./output-path";

describe("findPath", () => {
    const lines = `{
  "a": 1,
  "b": {
    "c d": [
      {
        "e": true
      },
      {
        "f": "x: {"
      }
    ],
    "g": [1, 2]
  }
}`.split("\n");

    it("finds the value of each line", () => {
        const paths = lines.map((_, index) => writeKeyPath(findPath((line) => lines[line] ?? "", index)));
        expect(paths).toEqual([
            "",
            "a",
            "b",
            'b."c d"',
            'b."c d"[0]',
            'b."c d"[0].e',
            'b."c d"[0]',
            'b."c d"[1]',
            'b."c d"[1].f',
            'b."c d"[1]',
            'b."c d"',
            "b.g",
            "b",
            "",
        ]);
    });
});

describe("findPath in a preview", () => {
    const lines = ["{", '  "a"?: string,', '  "b": {', '    "c": int | null,', "    …", "  }", "}"];

    it("finds keys that may not exist, and nothing for keys that are not known", () => {
        const paths = [1, 3, 4].map((index) => writeKeyPath(findPath((line) => lines[line] ?? "", index)));
        expect(paths).toEqual(["a", "b.c", ""]);
    });
});

describe("findLine", () => {
    const lines = [
        "{",
        '  "a": {',
        '    "b": 1',
        "  },",
        '  "c": [',
        "    {",
        '      "b": 2',
        "    },",
        "    3",
        "  ]",
        "}",
    ];

    it("is the opposite of findPath", () => {
        for (const index of [1, 2, 4, 5, 6, 8]) {
            const path = findPath((line) => lines[line] ?? "", index);
            expect(findLine((line) => lines[line] ?? "", lines.length, path)).toBe(index);
        }
    });

    it("finds nothing for a value that is gone", () => {
        const find = (...names: string[]): number | undefined =>
            findLine(
                (line) => lines[line] ?? "",
                lines.length,
                names.map((name) => ({ type: "key", name }))
            );
        expect(find("b")).toBeUndefined();
        expect(find("a", "c")).toBeUndefined();
        expect(find("a", "b", "c")).toBeUndefined();
    });
});
