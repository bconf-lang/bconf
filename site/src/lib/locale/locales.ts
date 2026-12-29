// The languages of the site, which are set in astro.config.mjs. Names and Open Graph codes are in each language's messages.
import { siteConfig } from "../config";
import { getMessages, type Messages } from "./messages";

export const { defaultLocale: DEFAULT_LOCALE, locales: LOCALES } = siteConfig;

function byLocale(key: keyof Messages["language"]): Record<string, string> {
    return Object.fromEntries(LOCALES.map((locale) => [locale, getMessages(locale).language[key]]));
}

export const LOCALE_LABELS = byLocale("name");
export const OG_LOCALES = byLocale("ogLocale");
