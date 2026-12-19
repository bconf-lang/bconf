import { DEFAULT_LOCALE, LOCALE_TABLE } from "../locales";
import { en, type DeepPartial, type Messages } from "./en";

export type { Messages };

const registry: Record<string, DeepPartial<Messages>> = Object.fromEntries(
    LOCALE_TABLE.map((locale) => [locale.code, locale.messages])
);
const mergedCache = new Map<string, Messages>();

function isPlainObject(value: unknown): value is Record<string, unknown> {
    return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function mergeMessages(base: Messages, override: DeepPartial<Messages>): Messages {
    const merged: Record<string, unknown> = { ...base };
    for (const [key, value] of Object.entries(override)) {
        if (value === undefined) {
            continue;
        }
        const baseValue = merged[key];
        merged[key] =
            isPlainObject(baseValue) && isPlainObject(value)
                ? mergeMessages(baseValue as Messages, value as DeepPartial<Messages>)
                : value;
    }
    return merged as Messages;
}

/** The messages for a language, with any missing values filled in from English. */
export function getMessages(lang: string | undefined): Messages {
    if (!lang || lang === DEFAULT_LOCALE) {
        return en;
    }
    const cached = mergedCache.get(lang);
    if (cached) {
        return cached;
    }
    const override = registry[lang];
    if (!override) {
        return en;
    }
    const merged = mergeMessages(en, override);
    mergedCache.set(lang, merged);
    return merged;
}
