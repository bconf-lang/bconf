import { inflateRawSync } from "node:zlib";
import { afterEach, describe, expect, it, vi } from "vitest";
import { decodeProject } from "@layouts/playground/project";
import { siteConfig } from "../config";
import { createTestArchive } from "./archive";
import { readFormat } from "./format";
import { getPlaygroundLink } from "./playground-link";
import worker from "../../../worker/tests.js";
import { collectRemoteFiles, collectServerResponses } from "./remote-files";
import {
    getCaseIds,
    listTestVersions,
    parseTestPath,
    readTestSuite,
    toPlainJson,
    type TestCase,
    type TestResponse,
} from "./suite";
import { createZip } from "./zip";

const site = new URL("https://bconf-lang.org");

function createCase(test: Partial<TestCase>): TestCase {
    return { name: "A case", spec: "spec.md#keys", input: "port = 8080", expected: { error: "It fails" }, ...test };
}

function suiteOf(version: string, cases: TestCase[]) {
    return { version, folders: [{ name: "spec", files: [{ name: "keys", cases }] }], fileCount: 1, caseCount: 1 };
}

describe("test suites", () => {
    it("reads every suite in this repository, and creates its remote files", () => {
        const suites = listTestVersions(siteConfig).map((version) => readTestSuite(siteConfig, version)!);
        expect(suites.length).toBeGreaterThan(0);
        expect(suites.every(({ caseCount }) => caseCount > 0)).toBe(true);
        expect(collectRemoteFiles(suites, site).get("invalid.bconf")).toBe("port = 07");
    });

    it("only takes .json files in a folder as cases", () => {
        expect(parseTestPath("spec/numbers.json")).toEqual({ folder: "spec", name: "numbers" });
        expect(["README.md", "numbers.json", "spec/a/b.json", "spec/a.txt"].map(parseTestPath)).toEqual(
            Array(4).fill(undefined)
        );
    });

    it("gives cases with similar names different ids", () => {
        const cases = ["`a` is set", "a is set", "$a"].map((name) => createCase({ name }));
        expect(getCaseIds({ name: "keys", cases })).toEqual(["keys-a-is-set", "keys-a-is-set-2", "keys-a"]);
    });

    it("prints values as plain JSON without changing numbers", () => {
        const text = toPlainJson({
            type: "block",
            value: {
                big: { type: "int", value: "9223372036854775807" },
                list: {
                    type: "array",
                    value: [
                        { type: "float", value: "1.0" },
                        { type: "null", value: null },
                    ],
                },
                empty: { type: "block", value: {} },
            },
        });
        expect(text).toBe(`{\n  "big": 9223372036854775807,\n  "list": [1.0, null],\n  "empty": {}\n}`);
    });

    it("takes only the format from the README", () => {
        expect(readFormat("# Suite\n\n## Format\n\nText\n\n### Values\n\n## Adding cases\n\nMore\n")).toBe(
            "## Format\n\nText\n\n### Values"
        );
        expect(() => readFormat("# Suite\n")).toThrow(/needs a "## Format" section/);
    });
});

describe("collectRemoteFiles", () => {
    const remote = (url: string, response: { status: number; body?: string }) =>
        createCase({ setup: { remote: { [url]: response } } });

    it("creates the files on the site, but not the ones that must not exist or are elsewhere", () => {
        const cases = [
            remote("https://bconf-lang.org/test-suite/a/main.bconf?version=1", { status: 200, body: "a = 1" }),
            remote("https://bconf-lang.org/test-suite/missing.bconf", { status: 404 }),
            remote("https://example.com/test-suite/b.bconf", { status: 503 }),
        ];
        expect([...collectRemoteFiles([suiteOf("draft", cases)], site)]).toEqual([["a/main.bconf", "a = 1"]]);
    });

    it("rejects a response that the site cannot give", () => {
        const url = "https://bconf-lang.org/test-suite/a.bconf";
        const first = suiteOf("draft", [remote(url, { status: 200, body: "a = 1" })]);
        for (const other of [{ status: 503 }, { status: 404 }, { status: 200, body: "a = 2" }]) {
            expect(() => collectRemoteFiles([first, suiteOf("v1.0.0", [remote(url, other)])], site)).toThrow(url);
        }
    });
});

describe("the second server", () => {
    const base = "https://tests.bconf-lang.org";
    const suite = (remote: Record<string, TestResponse>) => suiteOf("draft", [createCase({ setup: { remote } })]);
    const responses = {
        [`${base}/a.bconf`]: { status: 200, body: "a = 1" },
        [`${base}/moved.bconf`]: { status: 302, location: `${base}/a.bconf` },
        [`${base}/failing.bconf`]: { status: 503 },
    };

    afterEach(() => vi.unstubAllGlobals());

    it("has its own responses, which are the same in every case", () => {
        const elsewhere = { "https://bconf-lang.org/test-suite/a.bconf": { status: 404 } };
        const suites = [suite({ ...responses, ...elsewhere }), suite(responses)];
        expect(collectServerResponses(suites, site)).toEqual(responses);

        const other = suite({ [`${base}/a.bconf`]: { status: 404 } });
        expect(() => collectServerResponses([...suites, other], site)).toThrow(`${base}/a.bconf`);
    });

    it("responds like the cases say, and allows other websites to read it", async () => {
        vi.stubGlobal("fetch", async () => Response.json(responses));
        const missing = { [`${base}/missing.bconf`]: { status: 404 }, [`${base}/toString`]: { status: 404 } };
        for (const [url, { status, body, location }] of Object.entries<TestResponse>({ ...responses, ...missing })) {
            const response = await worker.fetch(new Request(url));
            expect([response.status, await response.text()]).toEqual([status, body ?? ""]);
            expect(response.headers.get("Location")).toBe(location ?? null);
            expect(response.headers.get("Access-Control-Allow-Origin")).toBe("*");
        }
    });
});

describe("getPlaygroundLink", () => {
    it("has every file and variable, with the document first", async () => {
        const test = createCase({ setup: { files: { "a.bconf": "a = 1" }, env: { BCONF_TEST_A: "x" } } });
        const link = await getPlaygroundLink(test, "en", site);
        expect(link).toMatch(/^\/en\/playground#code=/);
        expect(await decodeProject(link!.split("#code=")[1])).toEqual({
            files: [
                { name: "main.bconf", source: "port = 8080" },
                { name: "a.bconf", source: "a = 1" },
            ],
            env: [{ name: "BCONF_TEST_A", value: "x" }],
        });
    });

    it("is missing if the playground would have another result", async () => {
        const remote = (url: string) => ({ setup: { remote: { [url]: { status: 404 } } } });
        const isLinked = async (test: Partial<TestCase>) =>
            (await getPlaygroundLink(createCase(test), "en", site)) !== undefined;

        expect(await isLinked({ input: "@schema { }" })).toBe(false);
        expect(await isLinked({ input: "@schema { }", setup: { checkSchemas: true } })).toBe(true);
        expect(await isLinked({ input: "\uFEFFport = 1" })).toBe(false);
        expect(await isLinked({ input: "@declare modifier f\na = f()" })).toBe(false);
        expect(await isLinked(remote("https://example.com/a.bconf"))).toBe(false);
        expect(await isLinked(remote("http://bconf-lang.org/test-suite/a.bconf"))).toBe(false);
        expect(await isLinked(remote("https://bconf-lang.org/test-suite/a.bconf"))).toBe(true);
        expect(await isLinked(remote("https://tests.bconf-lang.org/a.bconf"))).toBe(true);
    });
});

describe("the archive", () => {
    it("has the compressed files after their headers", () => {
        const zip = Buffer.from(createZip([{ path: "a/ä.txt", contents: Buffer.from("content") }]));
        expect(zip.readUInt32LE(0)).toBe(0x04034b50);
        const start = 30 + zip.readUInt16LE(26);
        expect(zip.subarray(30, start).toString()).toBe("a/ä.txt");
        expect(inflateRawSync(zip.subarray(start, start + zip.readUInt32LE(18))).toString()).toBe("content");
        // The end of the directory has the number of files and where the directory starts.
        const end = zip.length - 22;
        expect(zip.readUInt16LE(end + 10)).toBe(1);
        expect(zip.readUInt32LE(zip.readUInt32LE(end + 16))).toBe(0x02014b50);
    });

    it("is the same every time", () => {
        const create = () => createTestArchive(siteConfig, listTestVersions(siteConfig)[0], site, "en");
        expect(Buffer.from(create()).equals(Buffer.from(create()))).toBe(true);
    });
});
