import { describe, expect, it } from "vitest";
import { isTheme, nextTheme, resolveTheme } from "./constants";

describe("resolveTheme", () => {
    it("resolves explicit choices directly", () => {
        expect(resolveTheme("light", true)).toBe("light");
        expect(resolveTheme("dark", false)).toBe("dark");
    });

    it("resolves System from the device preference", () => {
        expect(resolveTheme("auto", true)).toBe("dark");
        expect(resolveTheme("auto", false)).toBe("light");
    });
});

describe("nextTheme", () => {
    it("cycles System → opposite → match → System on a light device", () => {
        let choice = nextTheme("auto", false);
        expect(choice).toBe("dark");
        choice = nextTheme(choice, false);
        expect(choice).toBe("light");
        expect(nextTheme(choice, false)).toBe("auto");
    });

    it("cycles System → opposite → match → System on a dark device", () => {
        let choice = nextTheme("auto", true);
        expect(choice).toBe("light");
        choice = nextTheme(choice, true);
        expect(choice).toBe("dark");
        expect(nextTheme(choice, true)).toBe("auto");
    });

    it("always changes the resolved theme when starting from System", () => {
        for (const systemDark of [false, true]) {
            const resolved = resolveTheme("auto", systemDark);
            expect(resolveTheme(nextTheme("auto", systemDark), systemDark)).not.toBe(resolved);
        }
    });
});

describe("isTheme", () => {
    it("accepts only the stored values", () => {
        expect(isTheme("auto")).toBe(true);
        expect(isTheme("light")).toBe(true);
        expect(isTheme("dark")).toBe(true);
        expect(isTheme("system")).toBe(false);
        expect(isTheme(null)).toBe(false);
        expect(isTheme(1)).toBe(false);
    });
});
