export const en = {
    header: {
        navLabel: "Site",
        spec: "Spec",
        versions: "Versions",
        playground: "Playground",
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
            description:
                "The language, its built-ins and types, the ABNF grammar, and a test suite for implementations.",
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
        tests: "Test suite",
        "tests/spec": "Language",
        "tests/builtins": "Built-ins",
        "tests/types": "Types",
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
    tests: {
        title: "bconf test suite",
        // The name of a page with the cases of one folder. `{folder}` is its label, such as "Built-ins".
        folderLabel: "Tests: {folder}",
        lead: "Cases that every implementation of this version can check itself against. Each one is a bconf document with what it resolves to, or the rule that it breaks.",
        download: "Download the test suite",
        // `{size}` has its unit, such as "85 kB".
        contents: "{cases} cases in {files} JSON files, {size} zip",
        covered: "What is covered",
        // Above the lists of files, which show the number of cases in each one.
        coveredLead: "Each file is about one part of the language. The number next to it is how many cases it has.",
        specLink: "Section {section} of the specification",
        playground: "Playground",
        playgroundLink: "Open in the playground: {name}",
        environment: "Environment",
        checksSchemas: "Schemas are checked",
        mustFail: "Must fail.",
        respondsWith: "Responds with the status {status}",
        redirectsTo: "Redirects to {url}",
    },
    playground: {
        title: "bconf playground",
        heading: "Playground",
        description: "Write bconf in the browser and see what it resolves to, including its types and variables.",
        // `{version}` is a spec version, such as "v0.7.1".
        version: "bconf {version}",
        outdated: "Newer syntax from {latest} does not work here yet.",
        // `{link}` is the version of bconfjs, such as "bconfjs v0.4.0".
        implementation:
            "It runs on {link}, a JavaScript implementation of bconf that you can use in your own projects.",
        example: "Example",
        chooseExample: "Choose an example",
        examples: {
            imports: "Imports and environment",
            types: "Types and schemas",
            invalid: "A value that breaks its schema",
            modifiers: "Modifiers",
            remote: "Remote files",
        },
        startEmpty: "Start empty",
        openFile: "Open file",
        share: {
            button: "Share",
            title: "Share this playground",
            close: "Close",
            copy: "Copy link",
            download: "Download",
            tooLong: "Too long for a link",
            environment: "Environment variables",
            environmentOptions: {
                none: "Leave out",
                names: "Names only",
                values: "Names and values",
            },
            environmentDetails: {
                none: undefined,
                names: "The values are left empty.",
                values: "Anyone you share this with can see them.",
            },
        },
        files: "Files",
        addFile: "Add file",
        environment: "Environment",
        environmentVariables: "Environment variables to mock env()",
        environmentHint: "Only shared if you choose to.",
        addVariable: "Add variable",
        results: "Results",
        views: {
            output: "Output",
            types: "Types",
            variables: "Variables",
            tree: "Syntax tree",
        },
        problems: "Problems",
        filters: {
            error: "Errors",
            warning: "Warnings",
            info: "Info",
        },
        // What the lines between the parts of the page change.
        resize: {
            panes: "Width of the files",
            cursor: "Height of the details of a name",
            origin: "Height of where a value comes from",
            environment: "Height of the environment",
            problems: "Height of the problems",
        },
        copy: "Copy",
        originUnknown: "It is not known where this value comes from.",
        written: "Written as",
        value: "Value",
        exported: "exported",
        remoteFiles: "Remote files",
        permission: {
            question: "If you allow it, what can be loaded?",
            scopes: {
                file: "Only this file",
                imports: "This file and everything it imports",
            },
            details: {
                file: "You are asked again for each file that it imports.",
                imports: "From any server, as deep as the imports go.",
                server: "Whichever file imports it. Other servers still ask.",
            },
            allow: "Allow",
            deny: "Deny",
            note: "The server sees a request from your browser. If you deny it, the import fails.",
        },
        reload: "Reload",
        change: "Change",
        noScript: "The playground needs JavaScript.",
        // Text that the browser script puts on the page.
        dynamic: {
            linkCopied: "Link copied",
            linkInUrl: "The link is in the address bar",
            // `{length}` and `{limit}` are numbers of characters, such as "30,000".
            linkLength: "Link of {length} characters. Anyone with it can see your files.",
            linkTooLong: "{length} of {limit} characters. Send the downloaded file, which can be opened here.",
            copied: "Copied",
            copyFailed: "The browser did not allow copying",
            invalidLink: "This link does not contain a valid playground.",
            invalidFile: "Open .bconf files, or a file that was downloaded here.",
            confirmReplace: "Replace your files? This cannot be undone.",
            confirmRemove: "Remove {name}?",
            mainFile: "Main file, which is evaluated",
            fileName: "File name",
            invalidName: "Use letters, numbers, `.`, `-`, `_` and `/`, and a name that no other file has.",
            rename: "Rename {name}",
            remove: "Remove {name}",
            remoteFile: "Remote file: {url}",
            editor: "Content of {name}",
            variableName: "Variable name",
            variableValue: "Value of the variable",
            removeVariable: "Remove the variable",
            // `{place}` is a file and line, such as "app.bconf:4".
            importedBy: "imported by {place}",
            remote: {
                // `{host}` is a server, such as "example.com".
                heading: "{file} wants to import a file from {host}",
                server: "Everything from {host}",
                denied: "Denied",
                failed: "Could not load",
                // After the server that a file is from.
                scopes: {
                    file: "only this file",
                    imports: "and everything it imports",
                    server: "everything from this server",
                },
            },
            line: "line {row}",
            openFile: "Open {file} at line {row}",
            changedOnce: "changed once",
            changed: "changed {count} times",
            // `{path}` is a block, such as "server".
            within: "in {path}",
            largeValue: "Too large to show here.",
            unknownValue: "It has no value that can be shown.",
            // What a statement did for a value. The ones without a text need no explanation.
            steps: {
                used: "",
                through: "",
                replaced: "replaced later",
                skipped: "not used, because there already was a value",
                possible: "may set it",
            },
            // `{functions}` and `{variables}` are lists of names, such as "`secret()` and `@deny`".
            preview: {
                oneDeclared:
                    "Not run, because {functions} is only declared. Values that depend on it are shown as their type.",
                manyDeclared:
                    "Not run, because {functions} are only declared. Values that depend on them are shown as their type.",
                unsetVariables: "This also goes for environment variables without a value here: {variables}.",
            },
            noProblems: "No errors in this file",
            oneError: "1 error",
            errors: "{count} errors",
            hiddenProblems: "The filters hide the errors in this file",
            cursorHint: "Put the cursor on a name to see its value.",
            originHint: "Select a value to see where it comes from.",
            describe: {
                definition: "Go to {place}",
                required: "required",
                hasToMatch: "Has to match",
                uncertain: "It may not exist.",
                unknown: "The value is only known when the document runs.",
            },
            running: "Running…",
            waiting: "Waiting for permission to load remote files",
            timeout: "Stopped, because it took longer than {seconds} seconds",
            failed: "The playground could not start. Reload the page to try again.",
            noResults: "Fix the problems below to see the result.",
            noTypes: "No @type was evaluated.",
            noVariables: "No variables are declared.",
        },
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
