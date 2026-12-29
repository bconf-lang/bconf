import settings from "virtual:bconf-site";

// The settings of the site, as given to the `bconfSite` plugin in astro.config.mjs. The versions folder is resolved.
export type SiteConfig = {
    // The URL of the repository, without a trailing slash.
    repo: string;
    // The absolute path of the folder that has one folder per version.
    versionsDir: string;
    // The pages of a version in navigation order, each followed by its subpages.
    pages: readonly SitePage[];
    // Paths in the versions folder that are not part of the site.
    ignored: readonly string[];
};

export type SitePage = { page: string; subpages?: readonly string[] };

// The files that the site is built from.
export type SiteFiles = Pick<SiteConfig, "versionsDir" | "ignored">;

// Only pages, components, and what they import can use this. The plugin and the code it calls run before it exists, so
// that code takes the settings as an argument.
export const siteConfig: SiteConfig = settings;
