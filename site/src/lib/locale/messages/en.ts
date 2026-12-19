export const en = {
    header: {
        homeLabel: "bconf home",
        navLabel: "Site",
        versions: "Versions",
    },
    footer: {
        homeLabel: "bconf home",
        tagline: "A data-serialization format for better configuration files.",
        columns: {
            specification: "Specification",
            resources: "Resources",
            project: "Project",
        },
        links: {
            draft: "Draft",
            allVersions: "All versions",
            grammar: "Grammar",
            textMateGrammar: "TextMate grammar",
            github: "GitHub",
            reportIssue: "Report an issue",
        },
        createdBy: "Created by",
    },
    badges: {
        latest: "Latest",
        wip: "WIP",
        prerelease: "Pre-release",
    },
    resources: {
        license: "License",
        logo: "Logo",
        versionFiles: {
            abnf: "ABNF grammar",
            textMate: "TextMate grammar",
        },
    },
    home: {
        hero: {
            title: "bconf",
            tagline: "An enhanced data-serialization format for better configuration files",
            readSpec: "Read the spec",
            allVersions: "All versions",
        },
        features: {
            label: "Features",
            items: {
                plainData: {
                    title: "Resolves to plain data",
                    description:
                        "Every file ends up as an ordinary map of values, so your app never sees the extra syntax.",
                },
                reuse: {
                    title: "Made for reuse",
                    description: "Imports, spreads and variables, and variables never end up in the output.",
                },
                extend: {
                    title: "One syntax to extend",
                    description: "Apps add their own modifiers and directives without any new grammar.",
                },
            },
        },
        tour: {
            heading: "A quick tour",
            readMore: "Read more",
            readMoreAbout: "about {title}",
            cards: {
                keysAndValues: {
                    title: "Keys and values",
                    description: "Blocks, arrays, numbers and booleans. A key on its own means true.",
                },
                strings: {
                    title: "Strings",
                    description: "Single-line and multi-line, with values embedded using `${…}`.",
                },
                variables: {
                    title: "Variables",
                    description: "Name a value once and use it anywhere. Variables never end up in the output.",
                },
                resolvers: {
                    title: "Resolvers",
                    description: "Choose a value by condition. The first branch that matches wins.",
                },
                importsAndSpreads: {
                    title: "Imports and spreads",
                    description: "Split a config across files and combine blocks. Later keys win.",
                },
                modifiers: {
                    title: "Modifiers and directives",
                    description:
                        "Built-ins come with the language, and your app can add its own using the same syntax.",
                },
            },
        },
    },
    common: {
        siteTitle: "bconf: better configurations",
        githubLabel: "bconf GitHub",
    },
    theme: {
        label: "Theme",
        light: "Light theme",
        system: "System theme",
        dark: "Dark theme",
    },
    search: {
        placeholder: "Search",
        label: "Search the specification",
        results: "Search results",
        noResults: "No results",
        searching: "Searching…",
        unavailable: "Search is available in the built site.",
    },
    notices: {
        draft: "This is an unreleased draft of the next version of bconf. It can change at any time.",
        outdated: "This is not the latest version of the spec.",
        // bconf is unstable before v1.0.0. Change or remove this when v1.0.0 is released.
        latest: "This spec is still under heavy development and is considered unstable. It is recommended to wait for the v1.0.0 release for actual use.",
        // `{version}` is replaced with the latest version, such as "v0.5.2".
        latestLink: "Read the latest version ({version})",
    },
    specPages: {
        spec: "Language",
        builtins: "Built-ins",
        types: "Types",
        grammar: "Grammar",
    },
    spec: {
        homeLabel: "bconf home",
        closeMenu: "Close menu",
        openMenu: "Open menu",
        contentsLabel: "Specification contents",
        allVersions: "All versions →",
        toggleTreeItem: "Toggle {label}",
        viewSource: "View source",
        markdown: "Markdown",
        viewMarkdown: "View this page as Markdown",
        pagesLabel: "Spec pages",
        linkTo: "Link to {title}",
        backToTop: "Back to top",
        pageTitle: "bconf {version}",
        pageTitleWithLabel: "bconf {version} · {label}",
        description: "{title} — bconf {version} specification",
        lastUpdated: "Last updated",
        released: "Released",
        resources: {
            heading: "Resources",
            thisVersion: "This version",
            general: "General",
        },
        copy: {
            label: "Copy code to clipboard",
            copied: "Copied",
        },
    },
    grammar: {
        title: "bconf grammar",
        rawFile: "Raw file:",
        usedBy: "Used by:",
        none: "none",
    },
    versionsPage: {
        title: "bconf versions",
        description: "Browse every release of the bconf specification, or read the work-in-progress draft.",
        draft: "Draft",
    },
};

export type Messages = typeof en;

export type DeepPartial<T> = {
    [K in keyof T]?: T[K] extends string ? T[K] : DeepPartial<T[K]>;
};
