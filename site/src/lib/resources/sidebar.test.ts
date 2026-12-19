import { describe, expect, it } from "vitest";
import type { SpecPage } from "../specs/pages";
import type { ResourceFile } from "./catalog";
import { getGeneralResources, getResourceIcon, getSidebarResourceGroups } from "./sidebar";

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
    resource("v0.6.0/notes.txt"),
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

describe("getResourceIcon", () => {
    it("derives the file-type icon from the file name", () => {
        expect(getResourceIcon("v0.6.0/spec.md")).toBe("markdown");
        expect(getResourceIcon("v0.6.0/fr/spec.md")).toBe("markdown");
        expect(getResourceIcon("v0.6.0/bconf.abnf")).toBe("code");
        expect(getResourceIcon("v0.6.0/bconf.tmLanguage.json")).toBe("code");
        expect(getResourceIcon("LICENSE.txt")).toBe("license");
        expect(getResourceIcon("LICENSE")).toBe("license");
        expect(getResourceIcon("logos/bconf.svg")).toBe("image");
        expect(getResourceIcon("logos/bconf-100.png")).toBe("image");
        expect(getResourceIcon("v0.6.0/notes.txt")).toBe("file");
    });
});

describe("getGeneralResources", () => {
    it("builds the licence row and the logo formats row with its declared primary", () => {
        const general = getGeneralResources("en", resources);

        expect(general).toEqual([
            {
                label: "License",
                row: {
                    label: "License",
                    icon: "license",
                    downloads: [
                        {
                            text: "LICENSE.txt",
                            label: "Download LICENSE.txt",
                            href: "/resources/LICENSE.txt",
                            mono: true,
                        },
                    ],
                },
                primaryHref: "/resources/LICENSE.txt",
            },
            {
                label: "Logo",
                row: {
                    label: "Logo",
                    icon: "image",
                    downloads: [
                        {
                            text: "SVG",
                            label: "Download SVG logo",
                            href: "/resources/logos/bconf.svg",
                            mono: false,
                        },
                        {
                            text: "100px",
                            label: "Download 100px PNG logo",
                            href: "/resources/logos/bconf-100.png",
                            mono: false,
                        },
                        {
                            text: "200px",
                            label: "Download 200px PNG logo",
                            href: "/resources/logos/bconf-200.png",
                            mono: false,
                        },
                        {
                            text: "400px",
                            label: "Download 400px PNG logo",
                            href: "/resources/logos/bconf-400.png",
                            mono: false,
                        },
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
                        label: "Markdown",
                        icon: "markdown",
                        downloads: [
                            {
                                text: "spec.md",
                                label: "Download spec.md",
                                href: "/resources/v0.6.0/spec.md",
                                mono: true,
                            },
                        ],
                    },
                    {
                        label: "ABNF grammar",
                        icon: "code",
                        downloads: [
                            {
                                text: "bconf.abnf",
                                label: "Download bconf.abnf",
                                href: "/resources/v0.6.0/bconf.abnf",
                                mono: true,
                            },
                        ],
                    },
                    {
                        label: "img/fig.png",
                        icon: "image",
                        downloads: [
                            {
                                text: "img/fig.png",
                                label: "Download img/fig.png",
                                href: "/resources/v0.6.0/img/fig.png",
                                mono: true,
                            },
                        ],
                    },
                    {
                        label: "notes.txt",
                        icon: "file",
                        downloads: [
                            {
                                text: "notes.txt",
                                label: "Download notes.txt",
                                href: "/resources/v0.6.0/notes.txt",
                                mono: true,
                            },
                        ],
                    },
                ],
            },
            {
                title: "General",
                rows: [
                    {
                        label: "License",
                        icon: "license",
                        downloads: [
                            {
                                text: "LICENSE.txt",
                                label: "Download LICENSE.txt",
                                href: "/resources/LICENSE.txt",
                                mono: true,
                            },
                        ],
                    },
                    {
                        label: "Logo",
                        icon: "image",
                        downloads: [
                            {
                                text: "SVG",
                                label: "Download SVG logo",
                                href: "/resources/logos/bconf.svg",
                                mono: false,
                            },
                            {
                                text: "100px",
                                label: "Download 100px PNG logo",
                                href: "/resources/logos/bconf-100.png",
                                mono: false,
                            },
                            {
                                text: "200px",
                                label: "Download 200px PNG logo",
                                href: "/resources/logos/bconf-200.png",
                                mono: false,
                            },
                            {
                                text: "400px",
                                label: "Download 400px PNG logo",
                                href: "/resources/logos/bconf-400.png",
                                mono: false,
                            },
                        ],
                    },
                ],
            },
        ]);
    });
});
