import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { listVersionMarkdown } from "./files";

describe("listVersionMarkdown", () => {
    let tempDir: string | undefined;

    afterEach(() => {
        if (tempDir) {
            rmSync(tempDir, { recursive: true, force: true });
            tempDir = undefined;
        }
    });

    it("lists markdown files with paths relative to each version folder", () => {
        tempDir = mkdtempSync(join(tmpdir(), "bconf-versions-"));
        mkdirSync(join(tempDir, "v0.6.0", "fr"), { recursive: true });
        writeFileSync(join(tempDir, "v0.6.0", "spec.md"), "# spec\n");
        writeFileSync(join(tempDir, "v0.6.0", "bconf.abnf"), "rule = 1\n");
        writeFileSync(join(tempDir, "v0.6.0", "fr", "spec.md"), "# spec fr\n");
        mkdirSync(join(tempDir, "draft"));
        writeFileSync(join(tempDir, "draft", "types.md"), "# types\n");

        expect(listVersionMarkdown(tempDir)).toEqual([
            { version: "draft", path: "types.md", filePath: join(tempDir, "draft", "types.md") },
            { version: "v0.6.0", path: "fr/spec.md", filePath: join(tempDir, "v0.6.0", "fr", "spec.md") },
            { version: "v0.6.0", path: "spec.md", filePath: join(tempDir, "v0.6.0", "spec.md") },
        ]);
    });

    it("finds this repository's spec markdown files", () => {
        const files = listVersionMarkdown();
        expect(files).toContainEqual(expect.objectContaining({ version: "v0.6.0", path: "spec.md" }));
        expect(files).toContainEqual(expect.objectContaining({ version: "v0.6.0", path: "types.md" }));
        expect(files).toContainEqual(expect.objectContaining({ version: "v0.6.0", path: "builtins.md" }));
        expect(files).toContainEqual(expect.objectContaining({ version: "draft", path: "spec.md" }));
        expect(files.every((file) => file.path.endsWith(".md"))).toBe(true);
    });
});
