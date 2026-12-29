import { en, type DeepPartial, type Messages, type Translation } from "./en";

export type { Messages, Translation };

// Every messages file, by language code. Only the languages in astro.config.mjs are part of the site.
const translations = new Map(
    Object.entries(
        import.meta.glob<Translation>(["./*.ts", "!./index.ts", "!./*.test.ts"], { eager: true, import: "default" })
    ).map(([path, translation]) => [path.slice("./".length, -".ts".length), translation])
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

export function hasMessages(lang: string): boolean {
    return translations.has(lang);
}

/** The messages for a language, with any missing values filled in from English. */
export function getMessages(lang: string | undefined): Messages {
    if (!lang) {
        return en;
    }
    const cached = mergedCache.get(lang);
    if (cached) {
        return cached;
    }
    const override = translations.get(lang);
    if (!override || override === en) {
        return en;
    }
    const merged = mergeMessages(en, override);
    mergedCache.set(lang, merged);
    return merged;
}
