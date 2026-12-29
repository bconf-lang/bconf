// The settings of the site from astro.config.mjs. The `bconfSite` plugin creates them and has their types.
//
// Only pages, components, and what they import can use this. The plugin and the code it calls run before it exists, so
// that code takes the settings as an argument.
export { siteConfig } from "virtual:bconf-site";
