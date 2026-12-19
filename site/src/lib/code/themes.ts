import bconfLightTheme from "./themes/bconf-light.json";
import bconfDarkTheme from "./themes/bconf-dark.json";

// JSON imports widen the theme type to string; pin the light/dark literals for Shiki.
export const bconfThemes = {
    light: { ...bconfLightTheme, type: "light" as const },
    dark: { ...bconfDarkTheme, type: "dark" as const },
};
