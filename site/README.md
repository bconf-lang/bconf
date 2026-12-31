# bconf-lang.org

Source code for [bconf-lang.org](https://bconf-lang.org), built with [Astro](https://astro.build) and [Tailwind](https://tailwindcss.com).

## Development

You need [pnpm](https://pnpm.io/installation). Run commands from `site/`:

```sh
pnpm install
pnpm dev         # local dev server
pnpm check       # format:check, lint, astro check and test, in that order
pnpm build       # static build and Pagefind index in dist/
pnpm preview     # preview the built site
```

CI runs `pnpm check` and `pnpm build` from [`check.yaml`](../.github/workflows/check.yaml).

## Site settings

The repository URL, the versions folder, the pages with their order and subpages, and the ignored files are options of the `bconfSite` plugin in [`astro.config.mjs`](./astro.config.mjs). The plugin ([`plugins/astro/bconfSite.ts`](./plugins/astro/bconfSite.ts)) also sets up Markdown and highlighting, because both depend on the spec files, and [checks](#files-that-are-not-accounted-for) that no file is forgotten.

The languages are the `locales` and `defaultLocale` of Astro's own `i18n` option, which the plugin reads.

Pages, components, and `src/content.config.ts` read all of these from `siteConfig` in [`src/lib/config.ts`](./src/lib/config.ts), which gets them from the plugin through the virtual module `virtual:bconf-site`. The plugin itself and the code it calls, such as the rehype plugins and `src/lib/specs/source.ts`, run before that module exists. They take the settings as an argument and must not import `siteConfig`.

## Spec content

The specification Markdown lives outside the site, in the repository's [`versions/`](../versions) directory. [`src/content.config.ts`](./src/content.config.ts) loads it as the `specs` content collection through a glob loader over the `versions` folder from the [site settings](#site-settings).

- [`src/lib/specs/paths.ts`](./src/lib/specs/paths.ts) parses paths relative to `versions/` into a version, language and page (`parseSpecPath`), maps them back to file paths (`specPagePath`), and defines the reserved names (`spec` root page, `grammar` and `tests` pages, `bconf.abnf`, `bconf.tmLanguage.json`, and the `tests` folder).
- [`src/lib/specs/source.ts`](./src/lib/specs/source.ts) reads the filesystem: it lists every file in every version folder, skips hidden files and the ones in `ignored`, rejects version folders that are not `draft` or `v<major>.<minor>.<patch>`, and finds the Shiki grammar.
- [`src/lib/specs/pages.ts`](./src/lib/specs/pages.ts) builds the pages for the site: one Markdown page per `.md` file, plus a grammar page for each version that has `bconf.abnf` and the [test suite pages](#test-suites) for each one that has a `tests` folder. Page labels come from the `specPages` message group and page order and subpages from `pages` in the [site settings](#site-settings).
- [`src/lib/specs/unaccounted.ts`](./src/lib/specs/unaccounted.ts) finds files that are not accounted for (see [below](#files-that-are-not-accounted-for)).
- [`src/lib/specs/versions.ts`](./src/lib/specs/versions.ts) and [`src/lib/specs/entries.ts`](./src/lib/specs/entries.ts) derive releases, the latest/main version, notices and language fallbacks from the same collection and folder names.
- [`src/lib/urls.ts`](./src/lib/urls.ts) holds the URL helpers for the site: `homeUrl`, `specsIndexUrl`, `specUrl` (the root page has no trailing `/spec`), `resourceUrl`, `versionFileUrl` and `absoluteUrl`. [`src/lib/repo.ts`](./src/lib/repo.ts) has the ones for GitHub.

A version is a folder such as `versions/v0.5.2/` or `versions/draft/`. Default-language pages live directly in it (`versions/v0.5.2/spec.md`); translations live under a locale folder (`versions/v0.5.2/fr/spec.md`). `spec.md` is the version's root page. Every file in a version folder that is not hidden, ignored or part of the test suite, Markdown included, is also served byte-for-byte at `/resources/<version>/<relative path>`. The grammar page and default-language Markdown pages are listed in `/llms.txt` for the main version, which links to one root Markdown page per other version. Draft pages are marked `noindex`.

Relative links between Markdown files and to supporting files are rewritten at build time by [`plugins/rehype/rewriteLinks.ts`](./plugins/rehype/rewriteLinks.ts): Markdown links become spec page URLs and other files become `/resources/...` URLs. A missing Markdown or resource target, a file the resource catalog does not serve, or a Markdown link that cannot map to a spec page fails the build. External, absolute and `#` links are left alone. Raw HTML inside a Markdown file is parsed after this plugin runs, so links in raw HTML are neither rewritten nor checked.

The Shiki grammar comes from the newest released version that has a `bconf.tmLanguage.json`, falling back to `draft` ([`findBconfGrammarPath`](./src/lib/specs/source.ts)). Dates come from git tags and history ([`src/lib/specs/history.ts`](./src/lib/specs/history.ts)); a missing tag just omits the release date.

### Files that are not accounted for

`pnpm build` fails, and `pnpm dev` warns, when the site would be published without telling readers about a file. The message lists every file at once and says where to add it. A file is not accounted for if it is:

- a page that is missing from `pages` or has no label in `specPages`;
- another file in a version folder that has no label in `resources.versionFiles`;
- a Markdown file outside a version or language folder, or a loose file directly in `versions/`;
- a folder with test cases whose page is missing from `pages` or has no label in `specPages`, or a file in `tests/` that is not `README.md` or `<folder>/<name>.json`;
- a served resource whose extension is not in `CONTENT_TYPES`.

The check only looks for files that the configuration misses. A configured page that a version does not have is fine, because older versions have fewer pages.

To keep a file or folder in `versions/` out of the site, add it to `ignored` in [`astro.config.mjs`](./astro.config.mjs): `"notes.md"` or `"examples"` for every version, `"draft/notes.md"` for one. It then has no page and is not served or listed, and a link to it from a spec page fails the build.

### Test suites

A version can have a [test suite](../versions/draft/tests/README.md) in its `tests` folder. Everything on the site about it is made from those files at build time, by the code in [`src/lib/tests/`](./src/lib/tests/), so adding, changing or removing cases needs no change here:

- `/<lang>/specs/<version>/tests` lists the files with their number of cases, and has the "Format" section of the suite's `README.md`.
- `/<lang>/specs/<version>/tests/<folder>` shows the cases of a folder. These pages are left out of the search, because they would hide the sections of the specification. A new folder needs an entry in `pages` and `specPages`, like any other page.
- `/resources/<version>/bconf-<version>-tests.zip` has the files of the suite and the license.
- `/test-suite/...` has the files that the cases import over HTTP from `https://bconf-lang.org/test-suite/`. All versions share them, and the build fails if two cases need different content at the same URL.
- `/test-suite/responses.json` has the responses of the [second server](#the-second-server), by URL.

A case links to the playground if it has the same result there. It has no link if it depends on schemas not being checked, on responses that the site cannot give, or on a declared function being an error. If the version that the playground runs has a test suite, cases that are not in it have no link either.

The cases are not translated, so these pages only exist in the default language, and other languages link to them.

#### The second server

Some cases need a response that a static site cannot give, such as a redirect, a server error, or a file on another server. These come from `https://tests.bconf-lang.org`, a Cloudflare Worker with the code in [`worker/tests.js`](./worker/tests.js). It looks up the requested URL in `/test-suite/responses.json`, which the site creates from the cases.

The site does not need the Worker, and can be built and deployed without it. The Worker is deployed separately, by pasting the code into its editor in the Cloudflare dashboard. That is only needed when the code changes, and not for new cases.

`node scripts/check-tests.mjs --live`, from the root of the repository, requests every remote file in the cases and checks that both servers respond like the cases say.

## Playground

`/<lang>/playground` evaluates bconf in the browser with the installed [bconfjs](https://github.com/bconf-lang/bconfjs). What it says about a document comes from [`@bconf/language-service`](https://www.npmjs.com/package/@bconf/language-service) and [`@bconf/linter`](https://www.npmjs.com/package/@bconf/linter), which never run it. Its code is in [`src/layouts/playground/`](./src/layouts/playground/):

- [`engine.ts`](./src/layouts/playground/engine.ts) evaluates a document and describes the result, and adds the problems that the service and the linter find. It only has the built-in functions, and only reads the files, variables and remote files it is given.
- [`runner.ts`](./src/layouts/playground/runner.ts) runs the engine in a web worker, and stops it when a document takes too long. [`print.ts`](./src/layouts/playground/print.ts) limits how long a result can be.
- [`remote-files.ts`](./src/layouts/playground/remote-files.ts) loads the remote files that the reader allowed, and [`remote-panel.ts`](./src/layouts/playground/remote-panel.ts) asks for that. Shared links open documents by other people, so nothing is requested before that, and custom modifiers and directives are not supported.
- [`documents.ts`](./src/layouts/playground/documents.ts) gives the files to the language service, and turns what it finds into rows and file names. [`language.ts`](./src/layouts/playground/language.ts) answers what the editor asks while somebody types, in a second web worker that [`language-client.ts`](./src/layouts/playground/language-client.ts) starts.
- [`preview.ts`](./src/layouts/playground/preview.ts) is for documents that use a function which is only declared with `@declare`. They cannot run, so the output has what the service knows, and types for the rest. The service never gets the values of environment variables: they are written into a copy of the files that only the preview uses.
- [`assist.ts`](./src/layouts/playground/assist.ts) has completion, hovers and the help for arguments, and [`description.ts`](./src/layouts/playground/description.ts) and [`explorer.ts`](./src/layouts/playground/explorer.ts) show what a name is, where its value comes from, and the variables and types.
- [`project.ts`](./src/layouts/playground/project.ts) has what people write, which is saved in the browser and put in the `#code=` part of shared links. Neither is sent to a server. The values of environment variables are only shared if someone chooses that. Longer projects are shared as a file, by [`share-panel.ts`](./src/layouts/playground/share-panel.ts).
- [`playground.ts`](./src/layouts/playground/playground.ts) and [`editor.ts`](./src/layouts/playground/editor.ts) are the page, with the markup in [`components/`](./src/layouts/playground/components/). The panes and panels that can be resized and closed are the generic ones in [`src/lib/components/panels/`](./src/lib/components/panels/). The editor is [CodeMirror](https://codemirror.net), and highlights with the lexer of bconfjs.

To update bconfjs, change its version in `package.json`. If it supports a newer spec version, also change `playground.version` in [`astro.config.mjs`](./astro.config.mjs), the [examples](./src/layouts/playground/examples.ts), which the tests evaluate, and update the language service and the linter to versions that support it. The page says so while that version is not the latest one. The "Remote files" example imports the deployed copies of the files in [`public/playground/`](./public/playground/).

## Recipes

### Add a spec version

1. Copy `versions/draft/` to `versions/vX.Y.Z/`. Nothing else in `site/` needs changing: the collection, routes, version switcher, latest helpers, home page, `/<lang>/specs/latest` redirect, notices, resources and `/llms.txt` all derive from the folders in `versions/` and the version names.
2. Optional: tag the release `vX.Y.Z` in git so the versions page can show its release date.

### Add a spec page

1. Add `versions/<version>/<page>.md` (or `versions/<version>/<locale>/<page>.md` for a translation). A new `.md` file automatically gets a page at `/<lang>/specs/<version>/<page>` and is served as a resource; `spec.md` is the version root.
2. Add its label under `specPages` in [`src/lib/locale/messages/en.ts`](./src/lib/locale/messages/en.ts) (and in any translated message files).
3. Add the page to `pages` in [`astro.config.mjs`](./astro.config.mjs) to place it in sidebar and previous/next order, or under `subpages` of another page to indent it below that one. Subpages keep their own file and URL (`/<lang>/specs/<version>/<page>`). The build fails without steps 2 and 3.

### Add a served resource or folder

1. To serve and list a general resource in the sidebar's General group and the footer, add an entry to `GENERAL_RESOURCES` in [`src/lib/resources/sources.ts`](./src/lib/resources/sources.ts): use `file(repoPath, urlPath?)` or `folder(repoPath)` (a folder entry also needs `primary`, a file inside it). Add its label to the `resources` group in [`src/lib/locale/messages/en.ts`](./src/lib/locale/messages/en.ts) and use `messages.resources.<key>` in `label`.
2. To serve something without listing it, add `file(...)` or `folder(...)` to `UNLISTED_SOURCES` in the same file.
3. In `sources.ts`, `repoPath` is relative to the repository root and `urlPath` is served at `/resources/<urlPath>`. The content type comes from the extension via `CONTENT_TYPES` in [`src/lib/resources/catalog.ts`](./src/lib/resources/catalog.ts); an unknown extension or a duplicate URL fails the build. Files already inside `versions/<version>/` are served and listed under "This version" automatically, except for the test suite, which is served as one archive.
4. Label every version file that is not a page: add its path relative to the version folder to `resources.versionFiles` in `en.ts`, such as `"bconf.abnf": "ABNF grammar"`. The build fails without it.

### Add or change copy

1. Edit the English string in [`src/lib/locale/messages/en.ts`](./src/lib/locale/messages/en.ts). `Messages` is inferred from this file, so keys are type-checked. Translations are `DeepPartial<Messages>`; missing keys fall back to English at any depth ([`src/lib/locale/messages/index.ts`](./src/lib/locale/messages/index.ts)).
2. Use `format` from [`src/lib/locale/format.ts`](./src/lib/locale/format.ts) to fill `{name}` placeholders. Unknown placeholders are left as-is.
3. To add a message group, add it to `en.ts` and read it with `getMessages(lang)` in Astro components. Browser scripts cannot import messages: serialize the group on an element with `data-messages={JSON.stringify(...)}` (as [`src/lib/components/search/search-dialog.astro`](./src/lib/components/search/search-dialog.astro) does) and read it with `readMessages<T>(root)` from [`src/lib/locale/client.ts`](./src/lib/locale/client.ts). For simple label swaps, components can instead render localized `data-*` attributes, as the code copy button does.

### Add a home feature or tour card

1. For a feature, add its id to `featureIds` in [`src/layouts/home/content.ts`](./src/layouts/home/content.ts) and add `home.features.items.<id>` with `title` and `description` to [`en.ts`](./src/lib/locale/messages/en.ts) (plus any translations). Array order is display order.
2. For a tour topic, add `{ id, page?, anchor, sources, output }` to `tourCards` in `content.ts` and add `home.tour.cards.<id>` with `title` and `description` to `en.ts`. `page` names a non-root spec page (`"builtins"` or `"types"`); omit it for the root page. `anchor` is a heading slug on that page of the latest spec, `sources` lists one or more `{ file?, code }` bconf samples (shown stacked, with a copy button), and `output` is the JSON it resolves to. The panel and tab ids (`tour-<kebab id>`, `tour-tab-<kebab id>`) derive from `id`; the order of `tourCards` is the order of the tabs. The hero sample is `heroExample` in the same file.
3. [`src/layouts/home/content.test.ts`](./src/layouts/home/content.test.ts) checks every feature and card id matches one message key exactly and that each card's `output` is valid JSON. [`src/layouts/home/check-tour-anchors.ts`](./src/layouts/home/check-tour-anchors.ts) runs on the home page build and fails the build if a card's `page` is missing from the latest version or if its `anchor` is missing from that page.

### Add a language

1. Add `src/lib/locale/messages/<lang>.ts`, named after the language code, with a partial copy of English as its default export: `export default { language: { name: "Français", ogLocale: "fr_FR" }, ... } satisfies Translation;` (import the type from [`en.ts`](./src/lib/locale/messages/en.ts)). `name` and `ogLocale` are required, and everything else falls back to English.
2. Add the code to `i18n.locales` in [`astro.config.mjs`](./astro.config.mjs). The build fails if a language there has no messages file. A messages file of a language that is not listed is not used.
3. Optional: add translated spec files at `versions/<version>/<lang>/<page>.md` plus their `specPages` labels in the language's message file. Site pages for a language without translated spec pages fall back to the default language's spec (`getSpecLanguage` in [`src/lib/specs/entries.ts`](./src/lib/specs/entries.ts)), and the language switcher only lists languages that have at least one spec page.

## Styling

- **Theme tokens.** The tokens and their roles are documented at the top of [`src/styles/global.css`](./src/styles/global.css): type sizes, radii and spacing notes in `@theme`, and light and dark colours declared once in `:root` with `light-dark()`. `color-scheme` picks the active side: `[data-theme="light"|"dark"]` on `<html>` when the theme script runs, or the device preference when the attribute is absent (no JavaScript). Components use token classes (`bg-page`, `text-muted`, `border-line`, `bg-raised`, `text-accent-fg`, ...) or `var(--...)`; colours come only from the Tailwind theme there, never ad hoc values.
- **Shared utilities.** Defined in `global.css`:
    - `focus-ring`: the one keyboard focus outline for controls and links; a surface can change its colour via `--focus-color`.
    - `link-muted`: links in site chrome (header, footer, sidebar): muted at rest, body colour and underlined on hover.
    - `link-accent`: accent text link, such as a card's "Read more".
    - `row`: compact list row; callers add hover, active and focus state.
    - `row-comfortable`: roomier padded row for divided lists such as the versions page.
    - `section-label`: small muted group heading above lists of links.
    - `field`: text input with a control-strength border and focus ring.
    - `surface-accent`: solid accent band such as the footer bar; switches text and focus outlines to `on-accent`.
    - `accent-bar-control`: borderless icon control on an accent band; `on-accent` colour with a faint `on-accent` hover wash.
- **Prose.** Styles for rendered spec Markdown and the grammar page live only under `.spec-prose` in [`src/styles/specs.css`](./src/styles/specs.css), so prose rules never affect component markup.
- **Code.** Syntax highlighting uses the two Shiki themes in [`src/lib/code/themes/`](./src/lib/code/themes/) (`bconf-light.json` and `bconf-dark.json`), paired in [`src/lib/code/themes.ts`](./src/lib/code/themes.ts) and configured in [`plugins/astro/bconfSite.ts`](./plugins/astro/bconfSite.ts). `global.css` picks each theme's variables per `data-theme`.
- **Logo.** [`public/logo.svg`](./public/logo.svg) keeps its fixed brand colours on purpose and is not theme-aware; the `--accent` token matches its red in both themes.
- **Icons.** Icons are Lucide files copied into [`src/lib/icons/`](./src/lib/icons/) as `.astro` components, exported from [`src/lib/icons/index.ts`](./src/lib/icons/index.ts). [`src/lib/icons/utils.ts`](./src/lib/icons/utils.ts) applies shared defaults (`stroke-width` 1.5, `currentColor`, no fill) and the `size` prop.

## Testing, linting and formatting

Unit tests use [Vitest](https://vitest.dev/) and live next to the code as `*.test.ts` under `src/` and `plugins/`:

```sh
pnpm test        # run once
pnpm test:watch  # watch mode
```

```sh
pnpm check         # format:check, then lint, astro check and test
pnpm lint          # Oxlint
pnpm lint:fix
pnpm format        # oxfmt (config in .oxfmtrc.json)
pnpm format:check
pnpm astro check   # Astro and TypeScript diagnostics
```
