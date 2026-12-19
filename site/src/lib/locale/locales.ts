// The one list of site languages. Adding a language means adding a messages file and a row here.
// Keep this file free of Node-only and astro:* imports: astro.config.mjs and the rehype plugins import it too.
import { en, type DeepPartial, type Messages } from "./messages/en";

export type Locale = {
    code: string;
    label: string;
    // Open Graph locale value (language_TERRITORY). Unknown locales fall back to their bare code.
    ogLocale: string;
    messages: DeepPartial<Messages>;
};

export const LOCALE_TABLE: readonly Locale[] = [{ code: "en", label: "English", ogLocale: "en_US", messages: en }];

export const DEFAULT_LOCALE = "en";

export const LOCALES: string[] = LOCALE_TABLE.map((locale) => locale.code);
export const LOCALE_LABELS: Record<string, string> = Object.fromEntries(
    LOCALE_TABLE.map((locale) => [locale.code, locale.label])
);
export const OG_LOCALES: Record<string, string> = Object.fromEntries(
    LOCALE_TABLE.map((locale) => [locale.code, locale.ogLocale])
);
