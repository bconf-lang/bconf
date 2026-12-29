import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { siteConfig } from "../config";
import { listVersionFiles } from "./source";

describe("listVersionFiles", () => {
    let tempDir: string | undefined;

    afterEach(() => {
        if (tempDir) {
            rmSync(tempDir, { recursive: true, force: true });
            tempDir = undefined;
        }
    });

    it("lists markdown files and assets with paths relative to each version folder", () => {
        tempDir = mkdtempSync(join(tmpdir(), "bconf-versions-"));
        mkdirSync(join(tempDir, "v0.6.0", "fr"), { recursive: true });
        writeFileSync(join(tempDir, "v0.6.0", "spec.md"), "# spec\n");
        writeFileSync(join(tempDir, "v0.6.0", "bconf.abnf"), "rule = 1\n");
        writeFileSync(join(tempDir, "v0.6.0", "fr", "spec.md"), "# spec fr\n");
        mkdirSync(join(tempDir, "draft"));
        writeFileSync(join(tempDir, "draft", "types.md"), "# types\n");

        expect(listVersionFiles({ versionsDir: tempDir, ignored: [] })).toEqual([
            {
                version: "draft",
                path: "types.md",
                filePath: join(tempDir, "draft", "types.md"),
                kind: "markdown",
            },
            {
                version: "v0.6.0",
                path: "bconf.abnf",
                filePath: join(tempDir, "v0.6.0", "bconf.abnf"),
                kind: "asset",
            },
            {
                version: "v0.6.0",
                path: "fr/spec.md",
                filePath: join(tempDir, "v0.6.0", "fr", "spec.md"),
                kind: "markdown",
            },
            {
                version: "v0.6.0",
                path: "spec.md",
                filePath: join(tempDir, "v0.6.0", "spec.md"),
                kind: "markdown",
            },
        ]);
    });

    it("skips hidden files and folders at any depth", () => {
        tempDir = mkdtempSync(join(tmpdir(), "bconf-versions-"));
        mkdirSync(join(tempDir, "v0.6.0", ".hidden"), { recursive: true });
        writeFileSync(join(tempDir, "v0.6.0", ".DS_Store"), "");
        writeFileSync(join(tempDir, "v0.6.0", ".hidden", "spec.md"), "# hidden\n");
        writeFileSync(join(tempDir, "v0.6.0", "spec.md"), "# spec\n");
        mkdirSync(join(tempDir, ".git"));
        writeFileSync(join(tempDir, ".git", "HEAD"), "ref: refs/heads/main\n");

        expect(listVersionFiles({ versionsDir: tempDir, ignored: [] })).toEqual([
            {
                version: "v0.6.0",
                path: "spec.md",
                filePath: join(tempDir, "v0.6.0", "spec.md"),
                kind: "markdown",
            },
        ]);
    });

    it("skips ignored files and folders", () => {
        tempDir = mkdtempSync(join(tmpdir(), "bconf-versions-"));
        mkdirSync(join(tempDir, "draft", "examples"), { recursive: true });
        mkdirSync(join(tempDir, "drafts"));
        writeFileSync(join(tempDir, "draft", "spec.md"), "# spec\n");
        writeFileSync(join(tempDir, "draft", "notes.md"), "# notes\n");
        writeFileSync(join(tempDir, "draft", "examples", "a.bconf"), "a = 1\n");

        const paths = listVersionFiles({ versionsDir: tempDir, ignored: ["notes.md", "draft/examples", "drafts"] }).map(
            (file) => file.path
        );
        expect(paths).toEqual(["spec.md"]);
    });

    it("throws for a folder whose name is not a version", () => {
        tempDir = mkdtempSync(join(tmpdir(), "bconf-versions-"));
        mkdirSync(join(tempDir, "latest"));
        expect(() => listVersionFiles({ versionsDir: tempDir!, ignored: [] })).toThrow(
            'Spec folder "versions/latest" must be named "draft" or "v<major>.<minor>.<patch>"'
        );
    });

    it("finds this repository's spec markdown files and assets", () => {
        const files = listVersionFiles(siteConfig);
        expect(files).toContainEqual(expect.objectContaining({ version: "v0.6.0", path: "spec.md", kind: "markdown" }));
        expect(files).toContainEqual(
            expect.objectContaining({ version: "v0.6.0", path: "types.md", kind: "markdown" })
        );
        expect(files).toContainEqual(
            expect.objectContaining({ version: "v0.6.0", path: "builtins.md", kind: "markdown" })
        );
        expect(files).toContainEqual(expect.objectContaining({ version: "draft", path: "spec.md", kind: "markdown" }));
        expect(files).toContainEqual(expect.objectContaining({ version: "v0.6.0", path: "bconf.abnf", kind: "asset" }));
    });
});
