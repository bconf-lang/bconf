import { describe, expect, it } from "vitest";
import { listResources, type ResourceSource } from "./catalog";

const site = { versionsDir: "/versions", ignored: [] };

function source(files: { urlPath: string; filePath: string }[]): ResourceSource {
    return { kind: "version-files", files: () => files };
}

describe("listResources", () => {
    it("collects served files, ignores hidden paths, and sets content types", () => {
        const resources = listResources(
            [
                source([
                    { urlPath: "v1.0.0/spec.md", filePath: "/versions/v1.0.0/spec.md" },
                    { urlPath: "v1.0.0/img/fig.png", filePath: "/versions/v1.0.0/img/fig.png" },
                    { urlPath: "v1.0.0/.secret.txt", filePath: "/versions/v1.0.0/.secret.txt" },
                    { urlPath: "v1.0.0/.hidden/fig.png", filePath: "/versions/v1.0.0/.hidden/fig.png" },
                ]),
                source([{ urlPath: "LICENSE.txt", filePath: "/LICENSE" }]),
            ],
            site
        );

        expect(resources).toEqual([
            {
                urlPath: "LICENSE.txt",
                filePath: "/LICENSE",
                contentType: "text/plain; charset=utf-8",
            },
            {
                urlPath: "v1.0.0/img/fig.png",
                filePath: "/versions/v1.0.0/img/fig.png",
                contentType: "image/png",
            },
            {
                urlPath: "v1.0.0/spec.md",
                filePath: "/versions/v1.0.0/spec.md",
                contentType: "text/markdown; charset=utf-8",
            },
        ]);
    });

    it("throws on a duplicate URL path", () => {
        expect(() =>
            listResources(
                [
                    source([{ urlPath: "logos/a.svg", filePath: "/logos/a.svg" }]),
                    source([{ urlPath: "logos/a.svg", filePath: "/versions/logos/a.svg" }]),
                ],
                site
            )
        ).toThrow(/Duplicate resource URL "\/resources\/logos\/a\.svg"/);
    });
});
