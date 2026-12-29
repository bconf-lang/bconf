// The module that the `bconfSite` plugin creates.
declare module "virtual:bconf-site" {
    export const siteConfig: import("./bconfSite.ts").SiteConfig;
}
