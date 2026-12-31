import { describe, expect, it } from "vitest";
import { examples } from "./examples";
import {
    createFileName,
    decodeProject,
    encodeProject,
    isValidFileName,
    parseProject,
    readProjectFiles,
    toSharedProject,
} from "./project";

describe("isValidFileName", () => {
    it.each(["app.bconf", "lib/base.bconf", "a-b_c.1"])("accepts %s", (name) => {
        expect(isValidFileName(name)).toBe(true);
    });

    it.each(["", "/app.bconf", "a//b", "../a", "a/../b", "a/.", "a b", "a#b", "https://a.test"])(
        "rejects %j",
        (name) => {
            expect(isValidFileName(name)).toBe(false);
        }
    );
});

describe("createFileName", () => {
    it("skips the names that are used", () => {
        expect(createFileName([])).toBe("file.bconf");
        expect(createFileName([{ name: "file.bconf", source: "" }])).toBe("file-2.bconf");
    });
});

describe("toSharedProject", () => {
    it("only has the chosen part of the environment variables", () => {
        const files = [{ name: "a.bconf", source: "a = 1" }];
        const project = { files, env: [{ name: "KEY", value: "secret" }] };
        expect(toSharedProject(project, "none")).toEqual({ files, env: [] });
        expect(toSharedProject(project, "names")).toEqual({ files, env: [{ name: "KEY", value: "" }] });
        expect(toSharedProject(project, "values")).toEqual(project);
    });
});

describe("sharing", () => {
    it("restores every example, and text in any language", async () => {
        const project = {
            files: [{ name: "a.bconf", source: 'a = "héllo 世界 🎉"' }],
            env: [{ name: "A", value: "é" }],
        };
        for (const item of [project, ...examples.map((example) => example.project)]) {
            const encoded = await encodeProject(item);
            expect(encoded).toMatch(/^[\w-]+$/);
            expect(await decodeProject(encoded)).toEqual(item);
        }
    });

    it("rejects links that are damaged or too large", async () => {
        expect(await decodeProject("")).toBeUndefined();
        expect(await decodeProject("not base64 %")).toBeUndefined();
        const large = { files: [{ name: "a", source: "x".repeat(6_000_000) }], env: [] };
        expect(await decodeProject(await encodeProject(large))).toBeUndefined();
    });

    it.each([
        "[]",
        '{"files":[],"env":[]}',
        '{"files":[{"name":"../a","source":""}],"env":[]}',
        '{"files":[{"name":"a","source":1}],"env":[]}',
        '{"files":[{"name":"a","source":""},{"name":"a","source":""}],"env":[]}',
        '{"files":[{"name":"a","source":""}],"env":[1]}',
    ])("rejects %s", (text) => {
        expect(parseProject(text)).toBeUndefined();
    });
});

describe("readProjectFiles", () => {
    it("opens a downloaded project", async () => {
        const project = { files: [{ name: "a.bconf", source: "a = 1" }], env: [{ name: "A", value: "1" }] };
        expect(await readProjectFiles([new File([JSON.stringify(project)], "playground.json")])).toEqual(project);
    });

    it("opens bconf files, with app.bconf as the main one", async () => {
        const files = [new File(["b = 1"], "my file.bconf"), new File(["a = 1"], "app.bconf")];
        expect(await readProjectFiles(files)).toEqual({
            files: [
                { name: "app.bconf", source: "a = 1" },
                { name: "my-file.bconf", source: "b = 1" },
            ],
            env: [],
        });
    });

    it("rejects everything else", async () => {
        expect(await readProjectFiles([new File(["{}"], "package.json")])).toBeUndefined();
        expect(await readProjectFiles([new File(["a"], "a.txt")])).toBeUndefined();
        expect(await readProjectFiles([])).toBeUndefined();
    });
});
