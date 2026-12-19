import { describe, expect, it } from "vitest";
import type { SpecPage } from "../specs/pages";
import type { ResourceFile } from "./catalog";
import { getGeneralResources, getSidebarResourceGroups } from "./sidebar";

function resource(urlPath: string): ResourceFile {
    return { urlPath, filePath: `/repo/${urlPath}`, contentType: "application/octet-stream" };
}

const resources: ResourceFile[] = [
    resource("LICENSE.txt"),
    resource("logos/bconf-400.png"),
    resource("logos/bconf.svg"),
    resource("logos/bconf-200.png"),
    resource("logos/bconf-100.png"),
    resource("v0.6.0/spec.md"),
    resource("v0.6.0/bconf.abnf"),
    resource("v0.6.0/img/fig.png"),
];

const page: SpecPage = {
    lang: "en",
    version: "v0.6.0",
    page: "spec",
    kind: "markdown",
    label: "Language",
    url: "/en/specs/v0.6.0",
    title: "bconf v0.6.0",
    sourcePath: "versions/v0.6.0/spec.md",
};

describe("getGeneralResources", () => {
    it("builds the licence row and the logo formats row with its declared primary", () => {
        const general = getGeneralResources("en", resources);

        expect(general).toEqual([
            {
                label: "License",
                row: { kind: "file", label: "License", href: "/resources/LICENSE.txt", detail: "LICENSE" },
                primaryHref: "/resources/LICENSE.txt",
            },
            {
                label: "Logo",
                row: {
                    kind: "formats",
                    label: "Logo",
                    links: [
                        { text: "SVG", href: "/resources/logos/bconf.svg" },
                        { text: "100px", href: "/resources/logos/bconf-100.png" },
                        { text: "200px", href: "/resources/logos/bconf-200.png" },
                        { text: "400px", href: "/resources/logos/bconf-400.png" },
                    ],
                },
                primaryHref: "/resources/logos/bconf.svg",
            },
        ]);
    });
});

describe("getSidebarResourceGroups", () => {
    it("groups the version formats and assets, then the general resources", () => {
        const groups = getSidebarResourceGroups("v0.6.0", "en", [page], resources);

        expect(groups).toEqual([
            {
                title: "This version",
                rows: [
                    {
                        kind: "formats",
                        label: "Markdown",
                        links: [{ text: "spec", href: "/resources/v0.6.0/spec.md" }],
                    },
                    {
                        kind: "file",
                        label: "ABNF grammar",
                        href: "/resources/v0.6.0/bconf.abnf",
                        detail: "bconf.abnf",
                    },
                    {
                        kind: "file",
                        label: "img/fig.png",
                        href: "/resources/v0.6.0/img/fig.png",
                        detail: "img/fig.png",
                    },
                ],
            },
            {
                title: "General",
                rows: [
                    { kind: "file", label: "License", href: "/resources/LICENSE.txt", detail: "LICENSE" },
                    {
                        kind: "formats",
                        label: "Logo",
                        links: [
                            { text: "SVG", href: "/resources/logos/bconf.svg" },
                            { text: "100px", href: "/resources/logos/bconf-100.png" },
                            { text: "200px", href: "/resources/logos/bconf-200.png" },
                            { text: "400px", href: "/resources/logos/bconf-400.png" },
                        ],
                    },
                ],
            },
        ]);
    });
});
