import { DEFAULT_LOCALE } from "../../specs/config";
import { en, type DeepPartial, type Messages } from "./en";

export type { Messages };

const registry: Record<string, DeepPartial<Messages>> = { en };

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
    const override = registry[lang];
    return override ? mergeMessages(en, override) : en;
}
