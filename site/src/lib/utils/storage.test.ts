import { afterEach, describe, expect, it, vi } from "vitest";
import { readStorage, removeStorage, writeStorage } from "./storage";

function mockStorage(overrides: Partial<Storage> = {}): Storage {
    const values = new Map<string, string>();
    const store: Storage = {
        get length() {
            return values.size;
        },
        clear: () => values.clear(),
        getItem: (key) => values.get(key) ?? null,
        key: (index) => [...values.keys()][index] ?? null,
        removeItem: (key) => {
            values.delete(key);
        },
        setItem: (key, value) => {
            values.set(key, value);
        },
        ...overrides,
    };
    vi.stubGlobal("localStorage", store);
    return store;
}

afterEach(() => {
    vi.unstubAllGlobals();
});

describe("storage helpers", () => {
    it("reads, writes and removes values", () => {
        mockStorage();
        expect(readStorage("theme")).toBeNull();
        writeStorage("theme", "dark");
        expect(readStorage("theme")).toBe("dark");
        removeStorage("theme");
        expect(readStorage("theme")).toBeNull();
    });

    it("swallows unavailable storage", () => {
        vi.stubGlobal("localStorage", {
            getItem: () => {
                throw new Error("denied");
            },
            setItem: () => {
                throw new Error("denied");
            },
            removeItem: () => {
                throw new Error("denied");
            },
        });
        expect(readStorage("theme")).toBeNull();
        expect(() => writeStorage("theme", "dark")).not.toThrow();
        expect(() => removeStorage("theme")).not.toThrow();
    });
});
