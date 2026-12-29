export const en = {
    header: {
        navLabel: "Site",
        spec: "Spec",
        versions: "Versions",
    },
    footer: {
        columns: {
            specification: "Specification",
            project: "Project",
        },
        links: {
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
            "bconf.abnf": "ABNF grammar",
            "bconf.tmLanguage.json": "TextMate grammar",
            "meta-schema.bconf": "Meta-schema",
        },
    },
    home: {
        hero: {
            tagline: "An enhanced data-serialization format for better configuration files",
            readSpec: "Read the spec",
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
            lead: "Short examples, each with the bconf source and the plain data it resolves to.",
            note: "Output is shown as JSON; key order is up to the implementation.",
            tabsLabel: "Tour topics",
            pauseLabel: "Pause the tour",
            playLabel: "Play the tour",
            outputLabel: "Resolved output",
            outputFormat: "JSON",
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
                dottedKeys: {
                    title: "Dotted keys and indexes",
                    description:
                        "Set a value deep in a block or update an item in an array, without rewriting the structure.",
                },
                importsAndSpreads: {
                    title: "Imports and spreads",
                    description: "Split a config across files and combine blocks. Later keys win.",
                },
                conditionalDefaults: {
                    title: "Conditional defaults",
                    description: "`?=` assigns only when a key has no value yet; an existing value is kept.",
                },
                resolvers: {
                    title: "Resolvers",
                    description: "Choose a value by condition. The first branch that matches wins.",
                },
                modifiers: {
                    title: "Modifiers and directives",
                    description:
                        "Built-ins come with the language, and your app can add its own using the same syntax.",
                },
                typesAndSchemas: {
                    title: "Types and schemas",
                    description:
                        "Describe values with `@type` and check a document against `@schema`. Checking is opt-in.",
                },
            },
        },
        explore: {
            heading: "Explore the specification",
            description: "The language, its built-ins and types, and the ABNF grammar.",
        },
    },
    common: {
        siteName: "bconf",
        siteTitle: "bconf: better configurations",
        homeLabel: "bconf home",
        allVersions: "All versions",
        draft: "Draft",
        resources: "Resources",
        tagline: "A data-serialization format for better configuration files.",
        githubLabel: "bconf GitHub",
    },
    language: {
        // The name of this language in the language itself.
        name: "English",
        // Its Open Graph locale (language_TERRITORY).
        ogLocale: "en_US",
        label: "Language",
        // `{name}` is the `name` of a language.
        trigger: "Language: {name}",
    },
    llms: {
        intro: "The specification is written in Markdown; fetch the .md files below instead of the HTML pages. Links inside each file are relative and resolve against its URL.",
        latestRelease: "Latest release: {version}",
        specification: "Specification ({version})",
        rootPageLabel: "Specification",
        otherVersions: "Other versions",
        draftNote: "unreleased, may change",
        // `{label}` is the grammar page label, such as "Grammar".
        grammarLink: "{label} (ABNF)",
    },
    theme: {
        label: "Theme",
        light: "Light",
        system: "System",
        dark: "Dark",
        // Accessible name of the theme button. `{current}` and `{next}` are the theme names above.
        button: "Theme: {current}. Switch to {next} theme.",
        // Visible hover tooltip, kept short. `{current}` is the theme name above.
        tooltip: "Theme: {current}",
        // `{theme}` is the theme name above.
        selected: "{theme} theme selected",
    },
    search: {
        placeholder: "Search the specification…",
        trigger: "Search…",
        label: "Search the specification",
        results: "Search results",
        jumpTo: "Jump to",
        noResultsFor: "No results for “{query}”",
        noResultsHint: "Try a shorter or different term.",
        searchAllVersions: "Search all versions",
        searching: "Searching…",
        unavailable: "Search is available in the built site.",
        allVersions: "All versions",
        cancel: "Cancel",
        hintMove: "move",
        hintOpen: "open",
        hintClose: "close",
        shortcut: "Ctrl K",
        shortcutApple: "⌘K",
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
        "type-structure": "Type structure",
        grammar: "Grammar",
    },
    spec: {
        closeMenu: "Close menu",
        openMenu: "Open menu",
        closeContents: "Close contents",
        specification: "Specification",
        onThisPage: "On this page",
        contentsLabel: "Specification contents",
        viewSource: "View source",
        editPage: "Edit this page",
        markdown: "Markdown",
        viewMarkdown: "View this page as Markdown",
        pagesLabel: "Spec pages",
        // Links past the subpages of a page to the next main page.
        skipTo: "Skip to {label}",
        linkTo: "Link to {title}",
        backToTop: "Back to top",
        pageTitle: "bconf {version}",
        pageTitleWithLabel: "bconf {version} · {label}",
        description: "{title} — bconf {version} specification",
        lastUpdated: "Last updated",
        released: "Released",
        resources: {
            thisVersion: "This version",
            general: "General",
            subtitle: "Raw files for {version} and the project",
            download: "Download {name}",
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
        sections: "Sections",
        sectionsLabel: "Grammar sections",
    },
    versionsPage: {
        title: "bconf versions",
        description: "Browse every release of the bconf specification, or read the work-in-progress draft.",
        readSpec: "Read the spec",
        readDraft: "Read the draft",
        earlierReleases: "Earlier releases",
        // `{name}` is a version name or "Draft".
        pagesLabel: "{name} pages",
    },
};

export default en;

export type Messages = typeof en;

export type DeepPartial<T> = {
    [K in keyof T]?: T[K] extends string ? T[K] : DeepPartial<T[K]>;
};

// The default export of a language's messages file. Anything it leaves out falls back to English, except its name.
export type Translation = DeepPartial<Messages> & {
    language: Pick<Messages["language"], "name" | "ogLocale">;
};
