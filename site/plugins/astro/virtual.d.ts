declare module "virtual:bconf-site" {
    const settings: import("../../src/lib/config.ts").SiteConfig;
    export default settings;
}
