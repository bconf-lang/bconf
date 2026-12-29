import { describe, expect, it } from "vitest";
import {
    countChanges,
    findLine,
    listStatements,
    findPath,
    formatPath,
    importKey,
    Tracer,
    type ImportTargets,
    type Segment,
} from "./trace";

/** Reads a path such as `servers.0.$port`. */
function read(path: string): Segment[] {
    return path.split(".").map((name): Segment => {
        if (/^\d+$/.test(name)) {
            return { type: "index", index: Number(name) };
        }
        return { type: name.startsWith("$") ? "variable" : "key", name };
    });
}

function create(source: string, files: Record<string, string> = {}): Tracer {
    const sources = new Map(Object.entries({ "app.bconf": source, ...files }));
    const imports: ImportTargets = {};
    for (const [file, text] of sources) {
        for (const match of text.matchAll(/@import "\.\/([^"]+)"/g)) {
            imports[importKey(file, match.index)] = match[1] ?? "";
        }
    }
    return new Tracer(sources, imports);
}

/** Each step as `status source`, with ` < source` for the statements that it went through. */
function trace(source: string, path: string, files?: Record<string, string>): string[] {
    return create(source, files)
        .trace("app.bconf", read(path))
        .map(({ status, source: text, through }) =>
            [`${status} ${text}`, ...through.map((via) => via.source)].join(" < ")
        );
}

describe("Tracer.trace", () => {
    it("lists every assignment, and which ones were replaced", () => {
        expect(trace("a = 1\nb = 2\na = 3", "a")).toEqual(["replaced a = 1", "used a = 3"]);
    });

    it("includes changes to a part of the value", () => {
        const source = "a = { b = 1 }\na.b = 2\na.c = 3";
        expect(trace(source, "a")).toEqual(["used a = { b = 1 }", "used a.b = 2", "used a.c = 3"]);
        expect(trace(source, "a.b")).toEqual(["replaced b = 1", "used a.b = 2"]);
    });

    it("knows when ?= is skipped", () => {
        expect(trace("a = 1\na ?= 2", "a")).toEqual(["used a = 1", "skipped a ?= 2"]);
        expect(trace("a ?= 2", "a")).toEqual(["used a ?= 2"]);
        expect(trace("a = {}\na ?= { b = 1 }\na.b = 2", "a.b")).toEqual(["skipped b = 1", "used a.b = 2"]);
    });

    it("starts again when the block around it is replaced", () => {
        expect(trace("a.b = 1\na = {}\na.b = 2", "a.b")).toEqual(["replaced a.b = 1", "used a.b = 2"]);
    });

    it("follows spreads and variables", () => {
        const source = "$base = { port = 1; host = 2 }\nserver = {\n    ...$base\n    port = 3\n}";
        expect(trace(source, "server.port")).toEqual(["replaced port = 1 < ...$base", "used port = 3"]);
        expect(trace(source, "server.host")).toEqual(["used host = 2 < ...$base"]);
    });

    it("only uses what a variable had when it was read", () => {
        expect(trace("$a = 1\nb = $a\n$a = 2", "b")).toEqual(["used $a = 1 < b = $a"]);
    });

    it("finds variables like the evaluation does", () => {
        const source = "$a = 1\nb = {\n    c = $a\n    $a = 2\n    d = $a\n}\ne = $a";
        expect(trace(source, "b.c")).toEqual(["used $a = 1 < c = $a"]);
        expect(trace(source, "b.d")).toEqual(["used $a = 2 < d = $a"]);
        expect(trace(source, "e")).toEqual(["used $a = 1 < e = $a"]);
    });

    it("follows imports and exports", () => {
        const files = {
            "x.bconf": '$v = 1\nport = 2\n@export { $v; $w = { z = 3 } }\n...@import "./y.bconf"',
            "y.bconf": "deep = 4",
        };
        const source = '$x = @import "./x.bconf"\na = $x.port\nb = $x.$v\nc = $x.$w.z\n...$x';
        const load = '$x = @import "./x.bconf"';
        expect(trace(source, "a", files)).toEqual([`used port = 2 < ${load} < a = $x.port`]);
        expect(trace(source, "b", files)).toEqual([`used $v = 1 < ${load} < b = $x.$v`]);
        expect(trace(source, "c", files)).toEqual([`used z = 3 < ${load} < c = $x.$w.z`]);
        expect(trace(source, "deep", files)).toEqual([`used deep = 4 < ...@import "./y.bconf" < ${load} < ...$x`]);
    });

    it("follows the items of an array", () => {
        const source = "a = [{ b = 1 }, { b = 2 }]\na[1].b = 3";
        expect(trace(source, "a.0.b")).toEqual(["used b = 1"]);
        expect(trace(source, "a.1.b")).toEqual(["replaced b = 2", "used a[1].b = 3"]);
        // The positions after a spread are not known.
        expect(trace("$x = [1]\na = [...$x, 2]", "a.1")).toEqual(["used a = [...$x, 2]"]);
    });

    it("does not guess what only an evaluation can tell", () => {
        expect(trace('a = 1\n...ref("b")', "a")).toEqual(["used a = 1", 'possible ...ref("b")']);
        expect(trace('"${$x}" = 1', "a")).toEqual(['possible "${$x}" = 1']);
        expect(trace("a = (true => { b = 1 } | {})", "a.b")).toEqual(["possible a = (true => { b = 1 } | {})"]);
    });

    it("returns nothing for a value that does not exist, or that takes too long to follow", () => {
        expect(trace("a = 1", "b")).toEqual([]);
        const lines = Array.from({ length: 40 }, (_, index) => `x${"i".repeat(index)}.a ?= x\nx ?= { a ?= 1 }`);
        expect(create(lines.join("\n")).trace("app.bconf", read("x.a")).length).toBeLessThan(100);
    });
});

describe("Tracer.findDeclarations", () => {
    it("finds the variables of every block", () => {
        const source = "$a = 1\n$a.b = 2\nc = { $d = 1 }\ne = [{ $f = 1 }]\n@export { $a; $g = 1 }\n@x { $h = 1 }";
        const declarations = create(source).findDeclarations("app.bconf");
        expect(declarations.map(({ path, isExported }) => [formatPath(path), isExported])).toEqual([
            ["$a", true],
            ["c.$d", false],
            ["e[0].$f", false],
        ]);
    });
});

describe("Tracer.nameDirective", () => {
    it("names a type after what it is assigned to", () => {
        const source = "$a = @type int\nb = { c = @type int }\n@schema @type int\nd = [@type int]";
        const tracer = create(source);
        const names = [...source.matchAll(/@type/g)].map(({ index }) => tracer.nameDirective("app.bconf", index));
        expect(names).toEqual(["$a", "b.c", "@schema", "d"]);
    });
});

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
        const paths = lines.map((_, index) => formatPath(findPath((line) => lines[line] ?? "", index)));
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

describe("listStatements", () => {
    const list = (source: string, name: string): string[] => {
        const steps = new Tracer(new Map([["app.bconf", source]]), {}).trace("app.bconf", [{ type: "key", name }]);
        return listStatements(steps).map(({ location, status }) => `${status} ${location.source}`);
    };

    it("has a statement that several steps went through once, after them", () => {
        expect(list("$a = { x = 1 }\n$a.x = 2\n$b = $a\nc = $b", "c")).toEqual([
            "used $a = { x = 1 }",
            "used $a.x = 2",
            "through $b = $a",
            "through c = $b",
        ]);
    });

    it("keeps the order of changes", () => {
        expect(list("$a = 1\nb = $a\nb = 2\nb ?= 3", "b")).toEqual([
            "replaced $a = 1",
            "through b = $a",
            "used b = 2",
            "skipped b ?= 3",
        ]);
    });
});

describe("countChanges", () => {
    const count = (source: string): number =>
        countChanges(
            new Tracer(new Map([["app.bconf", source]]), {}).trace("app.bconf", [{ type: "variable", name: "$x" }])
        );

    it("counts the statements after the first one that had an effect", () => {
        expect(count("$x = 1")).toBe(0);
        expect(count("$x = 1\n$x = 2\n$x ?= 3")).toBe(1);
        expect(count("$y = { a = 1 }\n$y.a = 2\n$x = $y")).toBe(0);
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
