# bconf-lang.org

Source code for [bconf-lang.org](https://bconf-lang.org) built with [Astro](https://astro.build) and [Tailwind](https://tailwindcss.com).

## Spec content

The specification markdown is not stored in this site. It comes from the repository's [`versions/`](../versions) directory, which is loaded as the `specs` content collection in [`src/content.config.ts`](./src/content.config.ts).

Each version is a folder such as `versions/v0.5.2/` or `versions/draft/`. English pages live directly in the version folder (`versions/v0.5.2/spec.md`); a translation can live in a locale folder (`versions/v0.5.2/fr/spec.md`) for a locale configured in the site's i18n settings. `spec.md` is the version's root page; other `.md` files become pages under the same version. Non-markdown files in a version folder (for example `bconf.abnf`) are served at `/resources/<version>/<file>`, since they are the same in every language.

Relative links between markdown files and to supporting files are rewritten at build time by [`plugins/rehype/rewriteLinks.js`](./plugins/rehype/rewriteLinks.js). Broken relative links fail the build.

### Adding a new version

Copy `versions/draft/` to `versions/vX.Y.Z/`. The new version automatically appears in the version switcher, the latest-version helpers, the home page, and the `/en/specs/latest` redirect. Version notices update automatically based on the versions present in `versions/`. The Shiki grammar is loaded from the newest released version that has a `bconf.tmLanguage.json`, falling back to `draft`.

### Editing notices and page labels

- The notice above each spec page (draft, outdated, or the latest release) is worded in [`src/lib/specs/notices.ts`](./src/lib/specs/notices.ts).
- Sidebar page order, labels, locales, and other shared spec settings are configured in [`src/lib/specs/config.ts`](./src/lib/specs/config.ts).

Draft pages are marked `noindex`.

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
