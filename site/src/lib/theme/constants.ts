export const THEMES = ["auto", "light", "dark"] as const;
export type ThemeChoice = (typeof THEMES)[number];
export type ResolvedTheme = "light" | "dark";

export const THEME_STORAGE_KEY = "theme";
export const DEFAULT_THEME: ThemeChoice = "auto";

export function isTheme(value: unknown): value is ThemeChoice {
    return typeof value === "string" && (THEMES as readonly string[]).includes(value);
}

/** The concrete theme to show for a choice, resolving System from the device preference. */
export function resolveTheme(choice: ThemeChoice, systemDark: boolean): ResolvedTheme {
    if (choice === "auto") {
        return systemDark ? "dark" : "light";
    }
    return choice;
}

/**
 * The next choice on click: System → the explicit opposite of the device theme → the explicit match → System, so a
 * click from the default System always visibly changes the page. Device light: auto → dark → light → auto.
 */
export function nextTheme(choice: ThemeChoice, systemDark: boolean): ThemeChoice {
    const match: ThemeChoice = systemDark ? "dark" : "light";
    if (choice === "auto") {
        return match === "dark" ? "light" : "dark";
    }
    return choice === match ? "auto" : match;
}
