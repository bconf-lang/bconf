# bconf-lang.org

Source code for [bconf-lang.org](https://bconf-lang.org) built with [Astro](https://astro.build) and [Tailwind](https://tailwindcss.com).

## Spec content

The specification markdown is not stored in this site. It comes from the repository's [`versions/`](../versions) directory, which is loaded as the `specs` content collection in [`src/content.config.ts`](./src/content.config.ts).

Each version is a folder such as `versions/v0.5.2/` or `versions/draft/`. English pages live directly in the version folder (`versions/v0.5.2/spec.md`); a translation can live in a locale folder (`versions/v0.5.2/fr/spec.md`) for a locale configured in the site's i18n settings. `spec.md` is the version's root page; other `.md` files become pages under the same version. Non-markdown files in a version folder (for example `bconf.abnf`) are served at `/resources/<version>/<file>`, since they are the same in every language. Every `.md` file is also served byte-for-byte at `/resources/<version>/<relative path>` (for example `/resources/v0.6.0/types.md`), and `/llms.txt` lists them for the latest release and links to every other version.

Relative links between markdown files and to supporting files are rewritten at build time by [`plugins/rehype/rewriteLinks.js`](./plugins/rehype/rewriteLinks.js). Broken relative links fail the build.

### Adding a new version

Copy `versions/draft/` to `versions/vX.Y.Z/`. The new version automatically appears in the version switcher, the latest-version helpers, the home page, and the `/en/specs/latest` redirect. Version notices update automatically based on the versions present in `versions/`. The Shiki grammar is loaded from the newest released version that has a `bconf.tmLanguage.json`, falling back to `draft`.

### Editing notices and page labels

- The wording of the notice above each spec page (draft, outdated, or the latest release) and the labels of spec pages (the `specPages` group) live in the message files.
- Sidebar page order, locales, and other shared spec settings are configured in [`src/lib/config.ts`](./src/lib/config.ts).

Draft pages are marked `noindex`.

## Translating the site

All site text—the homepage, header and footer, spec pages and sidebar, grammar page, search, theme switcher, and versions page—reads from per-language message files in [`src/lib/locale/messages/`](./src/lib/locale/messages). English lives in [`en.ts`](./src/lib/locale/messages/en.ts). Browser-side scripts for search and code copying read their translated strings from `data-*` labels rendered on their component, with an English fallback in the script.

To add a language:

1. Create `src/lib/locale/messages/<lang>.ts` with a partial copy of the English messages, e.g. `import type { DeepPartial, Messages } from "./en"; export const fr: DeepPartial<Messages> = { ... };`.
2. Register it in the `registry` map in [`src/lib/locale/messages/index.ts`](./src/lib/locale/messages/index.ts).
3. Add the locale code to `LOCALES` and its display name to `LOCALE_LABELS` in [`src/lib/config.ts`](./src/lib/config.ts).

Any key missing from a translation is filled in from English, at any depth. Features and tour cards are keyed by stable ids; their order, anchors, and bconf code samples stay in the homepage component. Strings with `{name}` placeholders are filled in with `format` from [`src/lib/locale/format.ts`](./src/lib/locale/format.ts).

## Testing

Unit tests for the site's utilities live next to the code as `*.test.ts` files and run with [Vitest](https://vitest.dev/):

```sh
pnpm test        # run once
pnpm test:watch  # watch mode
```

## Build report

`pnpm build` runs [`plugins/build-report.js`](./plugins/build-report.js) when the build finishes and prints a compact summary of the generated HTML pages, sitemap, resources, and language coverage.
The build fails if an HTML page is not in the sitemap and is not `noindex`, or if a sitemap URL or alternate does not map to a file in `dist/`.
It also fails if a non-redirect page lacks one canonical, an alternate for its own language, or one `x-default`; if a `noindex` page is in the sitemap; or if an indexable page's canonical differs from its sitemap `<loc>`.

## Developing locally

You must have [pnpm](https://pnpm.io/installation) installed. After running `pnpm install`, you can start up the local dev environment with

```sh
pnpm dev
```

## Linting and formatting

```sh
pnpm lint        # lint JavaScript and TypeScript with Oxlint
pnpm lint:fix
pnpm format
pnpm format:check
```
