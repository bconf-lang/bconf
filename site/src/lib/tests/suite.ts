import { readFileSync } from "node:fs";
import type { SiteFiles } from "../../../plugins/astro/bconfSite";
import { TESTS_FOLDER } from "../specs/paths";
import { listVersionFiles } from "../specs/source";

// The test suite of a version: versions/<version>/tests. Its README.md describes the format, and
// scripts/check-tests.mjs checks it, so the cases are not checked again here.

/** A value with its type. Numbers are strings, so that JSON does not round them. */
export type TestValue =
    | { type: "block"; value: Record<string, TestValue> }
    | { type: "array"; value: TestValue[] }
    | { type: "string" | "int" | "float"; value: string }
    | { type: "boolean"; value: boolean }
    | { type: "null"; value: null };

/** `body` is only there for the status 200, and `location` for 302. */
export type TestResponse = { status: number; body?: string; location?: string };

export type TestSetup = {
    checkSchemas?: true;
    env?: Record<string, string>;
    files?: Record<string, string>;
    remote?: Record<string, TestResponse>;
};

export type TestCase = {
    name: string;
    /** The section that the case checks, such as `spec.md#numbers`. */
    spec: string;
    input: string;
    setup?: TestSetup;
    expected: { output: TestValue; error?: undefined } | { output?: undefined; error: string };
};

/** The cases about one part of the language, such as `numbers` for `spec/numbers.json`. */
export type TestFile = { name: string; cases: TestCase[] };

export type TestFolder = { name: string; files: TestFile[] };

export type TestSuite = {
    version: string;
    folders: TestFolder[];
    fileCount: number;
    caseCount: number;
};

/** The files of a suite, by their path in it, such as `README.md` or `spec/numbers.json`. */
export function listTestFiles(site: SiteFiles, version: string): { path: string; filePath: string }[] {
    return listVersionFiles(site)
        .filter((file) => file.kind === "test" && file.version === version)
        .map(({ path, filePath }) => ({ path: path.slice(TESTS_FOLDER.length + 1), filePath }));
}

/** The folder and name of a file with cases, or `undefined` for any other file. */
export function parseTestPath(path: string): { folder: string; name: string } | undefined {
    const [, folder, name] = /^([\w-]+)\/([\w-]+)\.json$/.exec(path) ?? [];
    return folder && name ? { folder, name } : undefined;
}

export function listTestVersions(site: SiteFiles): string[] {
    return [
        ...new Set(
            listVersionFiles(site)
                .filter((file) => file.kind === "test")
                .map((file) => file.version)
        ),
    ];
}

/** Reads the suite of a version, or returns `undefined` if it has none. */
export function readTestSuite(site: SiteFiles, version: string): TestSuite | undefined {
    const folders = new Map<string, TestFile[]>();
    for (const { path, filePath } of listTestFiles(site, version)) {
        const parsed = parseTestPath(path);
        if (parsed) {
            const files = folders.get(parsed.folder) ?? [];
            files.push({ name: parsed.name, cases: readCases(filePath) });
            folders.set(parsed.folder, files);
        }
    }
    if (folders.size === 0) {
        return undefined;
    }

    const files = [...folders.values()].flat();
    return {
        version,
        folders: [...folders].map(([name, folderFiles]) => ({ name, files: folderFiles })),
        fileCount: files.length,
        caseCount: files.reduce((count, file) => count + file.cases.length, 0),
    };
}

function readCases(filePath: string): TestCase[] {
    try {
        return JSON.parse(readFileSync(filePath, "utf8"));
    } catch (error) {
        throw new Error(`Could not read the test cases in ${filePath}`, { cause: error });
    }
}

/** Gives every case of a file an id for links to it, made from its name. */
export function getCaseIds(file: TestFile): string[] {
    const used = new Set<string>();
    return file.cases.map(({ name }) => {
        const slug = name.toLowerCase().replaceAll(/[^\p{L}\p{N}]+/gu, "-");
        const base = `${file.name}-${slug.replaceAll(/^-|-$/g, "")}`;
        let id = base;
        for (let count = 2; used.has(id); count += 1) {
            id = `${base}-${count}`;
        }
        used.add(id);
        return id;
    });
}

const MAX_LINE_LENGTH = 48;

/** The value as plain JSON, without the types. Short arrays stay on one line. */
export function toPlainJson(value: TestValue, indent = ""): string {
    const inner = `${indent}  `;
    switch (value.type) {
        case "block": {
            const entries = Object.entries(value.value);
            const lines = entries.map(([key, item]) => `${inner}${JSON.stringify(key)}: ${toPlainJson(item, inner)}`);
            return lines.length > 0 ? `{\n${lines.join(",\n")}\n${indent}}` : "{}";
        }
        case "array": {
            const items = value.value.map((item) => toPlainJson(item, inner));
            const line = `[${items.join(", ")}]`;
            if (line.length <= MAX_LINE_LENGTH && !line.includes("\n")) {
                return line;
            }
            return `[\n${items.map((item) => inner + item).join(",\n")}\n${indent}]`;
        }
        case "int":
        case "float":
            return value.value;
        default:
            return JSON.stringify(value.value);
    }
}
