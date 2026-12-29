import { readFile } from "node:fs/promises";
import { describe, expect, it } from "vitest";
import { siteConfig } from "@lib/config";
import { evaluate, type EvaluationRequest, type RemoteLoader, type RemoteResponse } from "./engine";
import { examples } from "./examples";
import { findLine, findPath, Tracer } from "./trace";

const noRemote: RemoteLoader = async () => ({ status: "blocked" });

function run(source: string, options: Partial<EvaluationRequest> = {}, loadRemote = noRemote) {
    const { files, ...rest } = options;
    return evaluate(
        { files: { "app.bconf": source, ...files }, main: "app.bconf", env: {}, tree: "app.bconf", ...rest },
        loadRemote
    );
}

describe("evaluate", () => {
    it("shows the output with the types of numbers", async () => {
        const { output, problems } = await run("a = 5.0\nb = 5\nc = 9007199254740993\nd = [1, 2.5]\ne = {}");
        expect(problems).toEqual([]);
        expect(output).toBe('{\n  "a": 5.0,\n  "b": 5,\n  "c": 9007199254740993,\n  "d": [1, 2.5],\n  "e": {}\n}');
    });

    it("shows the variables of every file, and how they got their value", async () => {
        const { variables, output } = await run(
            '$x = @import "./lib/x.bconf"\n$x.b = 1\nserver = {\n    $port = 1\n    port = $port\n}',
            { files: { "lib/x.bconf": '...@import "../y.bconf"\n$z = 2\n@export { $z }', "y.bconf": "a = true" } }
        );
        expect(output).toBe('{\n  "server": {\n    "port": 1\n  }\n}');
        expect(variables).toMatchObject([
            {
                file: "app.bconf",
                items: [
                    {
                        name: "$x",
                        kind: "block",
                        row: 1,
                        isExported: false,
                        value: '{\n  $z: 2,\n  "a": true,\n  "b": 1\n}',
                        steps: [{ row: 1 }, { row: 2, source: "$x.b = 1" }],
                    },
                    { name: "$port", within: "server", kind: "int", row: 4, value: "1" },
                ],
            },
            { file: "lib/x.bconf", items: [{ name: "$z", isExported: true, row: 2, value: "2" }] },
        ]);
    });

    it("shows the data of each outermost type, named after its variable", async () => {
        const { types, variables } = await run("$a = @type { b = @type int }\nc = { d = @type $a }");
        expect(types).toMatchObject([
            {
                file: "app.bconf",
                items: [
                    { name: "$a", kind: "block", row: 1 },
                    { name: "c.d", kind: "block", row: 2 },
                ],
            },
        ]);
        expect(types[0]?.items[0]?.value).toContain('"kind": "int"');
        expect(variables[0]?.items[0]?.kind).toBe("type");
    });

    it("shows the types of a file once, also if it is imported twice", async () => {
        const { types } = await run('$a = @import "./t.bconf"\n$b = @import "./t.bconf"', {
            files: { "t.bconf": "$t = @type int" },
        });
        expect(types).toMatchObject([{ file: "t.bconf", items: [{ name: "$t" }] }]);
    });

    it("only reads the environment it is given", async () => {
        expect((await run('a = env("A")', { env: { A: "1" } })).output).toBe('{\n  "a": "1"\n}');
        const { problems, output } = await run('a = env("HOME")');
        expect(output).toBeNull();
        expect(problems[0]?.reason).toContain("`HOME` is not set");
    });

    it("finds every syntax problem in a file", async () => {
        const { problems } = await run("a = ]\nb = 1\nc = ]");
        expect(problems.map(({ position }) => position)).toEqual([
            { row: 1, column: 5, from: 4, to: 5 },
            { row: 3, column: 5, from: 16, to: 17 },
        ]);
    });

    it("reports problems in the file that has them", async () => {
        const { problems } = await run('a = @import "./b.bconf"', { files: { "b.bconf": "\nb = $c" } });
        expect(problems).toMatchObject([{ file: "b.bconf", position: { row: 2, column: 5 } }]);
    });

    it("reports a file that does not exist", async () => {
        const { problems } = await run('a = @import "./b.bconf"');
        expect(problems[0]).toMatchObject({ file: "app.bconf", position: { row: 1 } });
        expect(problems[0]?.reason).toContain("the playground has no file with that name");
    });

    it("explains why an optional import was skipped", async () => {
        const { output, problems } = await run('a = @import "./b.bconf" { optional = true }');
        expect(output).toBe('{\n  "a": {}\n}');
        expect(problems).toEqual([
            {
                reason: "Skipped ./b.bconf: the playground has no file with that name",
                file: "app.bconf",
                position: { row: 1, column: 5, from: 4, to: 11 },
                isWarning: true,
            },
        ]);
    });

    it("still shows the output that a schema rejects", async () => {
        const { output, problems } = await run("@schema { a = @type int }\na = true");
        expect(problems).toHaveLength(1);
        expect(output).toBe('{\n  "a": true\n}');
    });

    it("has no custom functions", async () => {
        expect((await run('@allow "x"')).problems[0]?.reason).toContain("Unknown directive");
        expect((await run("a = secret()")).problems[0]?.reason).toContain("Unknown modifier");
    });

    it("stops printing a result that is too large", async () => {
        const lines = Array.from({ length: 21 }, (_, index) => `$a${index + 1} = [$a${index}, $a${index}]`);
        const { output, problems } = await run(`$a0 = [1, 1]\n${lines.join("\n")}\nr = $a21`);
        expect(output).toBeNull();
        expect(problems[0]?.reason).toContain("too large");
    });

    it("keeps the syntax tree of a file that cannot be evaluated", async () => {
        const { tree } = await run("a = ]\nb = 1");
        expect(tree).toContain('"badExpression"');
    });
});

describe("remote files", () => {
    const remote = 'a = @import "https://a.test/one.bconf"\nb = @import "https://b.test/two.bconf"';

    it("asks for every file it finds, and has no results until they are allowed", async () => {
        const { remoteImports, output, problems, variables } = await run(remote);
        expect(remoteImports).toMatchObject([
            { url: "https://a.test/one.bconf", status: "blocked", file: "app.bconf", row: 1 },
            {
                url: "https://b.test/two.bconf",
                status: "blocked",
                row: 2,
                line: 'b = @import "https://b.test/two.bconf"',
            },
        ]);
        expect([output, problems, variables]).toEqual([null, [], []]);
    });

    it("fails when a file is denied, unless it is optional", async () => {
        const deny: RemoteLoader = async () => ({ status: "denied" });
        const required = await run('a = @import "https://a.test/x"', {}, deny);
        expect(required.problems[0]).toMatchObject({ reason: expect.stringContaining("you denied it") });
        expect(required.problems[0]?.isWarning).toBeUndefined();
        const optional = await run('a = @import "https://a.test/x" { optional = true }', {}, deny);
        expect(optional.output).toBe('{\n  "a": {}\n}');
        expect(optional.problems).toMatchObject([{ isWarning: true }]);
    });

    it("asks again for the files that an allowed one imports", async () => {
        const loadRemote = async (url: string): Promise<RemoteResponse> =>
            url.startsWith("https://a.test/")
                ? { status: "loaded", url, source: 'c = @import "./three.bconf"\nd = @import "https://c.test/x"' }
                : { status: "blocked" };
        const { remoteImports } = await run('a = @import "https://a.test/one.bconf"', {}, async (url) =>
            url.endsWith("three.bconf") ? { status: "loaded", url, source: "" } : loadRemote(url)
        );
        expect(remoteImports.filter(({ status }) => status === "blocked")).toMatchObject([
            { url: "https://c.test/x", file: "https://a.test/one.bconf", row: 2 },
        ]);
    });

    it("resolves imports from where a redirect led to", async () => {
        const requested: string[] = [];
        await run('a = @import "https://a.test/one.bconf"', {}, async (url) => {
            requested.push(url);
            return requested.length === 1
                ? { status: "loaded", url: "https://b.test/dir/one.bconf", source: 'x = @import "./two.bconf"' }
                : { status: "blocked" };
        });
        expect(requested).toEqual(["https://a.test/one.bconf", "https://b.test/dir/two.bconf"]);
    });

    it("cannot read the files of the playground", async () => {
        const { problems } = await run('a = @import "https://a.test/one.bconf"', {}, async (url) => ({
            status: "loaded",
            url,
            source: 'x = @import "file:///app.bconf"',
        }));
        expect(problems[0]?.reason).toContain("a remote file cannot import local files");
    });

    it("explains why a file could not be loaded", async () => {
        const { problems } = await run('a = @import "https://a.test/x"', {}, async () => ({
            status: "failed",
            reason: "it broke",
        }));
        expect(problems[0]?.reason).toContain("it broke");
    });
});

describe("examples", () => {
    // The site serves these files itself.
    async function loadRemote(url: string): Promise<RemoteResponse> {
        const { origin, pathname } = new URL(url);
        expect(origin).toBe("https://bconf-lang.org");
        const source = await readFile(new URL(`../../../public${pathname}`, import.meta.url), "utf8");
        return { status: "loaded", url, source };
    }

    it.each(examples)("$id", async ({ id, project }) => {
        const files = Object.fromEntries(project.files.map(({ name, source }) => [name, source]));
        const main = project.files[0]?.name ?? "";
        const { problems, output, imports, remoteFiles } = await evaluate(
            {
                files,
                main,
                env: Object.fromEntries(project.env.map(({ name, value }) => [name, value])),
                tree: "",
            },
            loadRemote
        );
        expect(problems).toHaveLength(id === "invalid" ? 1 : 0);
        expect(output).not.toBeNull();

        // Every line of the output can be explained.
        const lines = output?.split("\n") ?? [];
        const remote = remoteFiles.map(({ url, source }) => [url, source] as const);
        const tracer = new Tracer(new Map([...Object.entries(files), ...remote]), imports);
        for (const index of lines.keys()) {
            const path = findPath((line) => lines[line] ?? "", index);
            expect(findLine((line) => lines[line] ?? "", lines.length, path)).toBeLessThanOrEqual(index);
            const used = tracer.trace(main, path).filter(({ status }) => status === "used");
            expect(path.length === 0 || used.length > 0, `line ${index + 1}: ${lines[index]}`).toBe(true);
        }
    });
});

describe("the configured version", () => {
    it("is the one that bconfjs implements", async () => {
        const version = siteConfig.playground.version.replace(/^v/, "");
        expect((await run(`@bconf { version = "${version}" }`)).problems).toEqual([]);
    });
});
