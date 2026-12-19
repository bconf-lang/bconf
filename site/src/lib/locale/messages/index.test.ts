import { describe, expect, it } from "vitest";
import { en, type DeepPartial, type Messages } from "./en";
import { getMessages, mergeMessages } from "./index";

describe("getMessages", () => {
    it("returns English for English, undefined and unknown languages", () => {
        expect(getMessages("en")).toBe(en);
        expect(getMessages(undefined)).toBe(en);
        expect(getMessages("unknown")).toBe(en);
    });
});

describe("mergeMessages", () => {
    it("overrides keys and fills in missing keys at every depth from English", () => {
        const partial: DeepPartial<Messages> = {
            badges: { latest: "Dernière" },
            resources: {
                versionFiles: { "bconf.abnf": "Grammaire ABNF" },
            },
            specPages: {
                builtins: "Intégrés",
            },
        };

        const merged = mergeMessages(en, partial);

        expect(merged.badges.latest).toBe("Dernière");
        expect(merged.badges.wip).toBe(en.badges.wip);
        expect(merged.badges.prerelease).toBe(en.badges.prerelease);
        expect(merged.resources.versionFiles["bconf.abnf"]).toBe("Grammaire ABNF");
        expect(merged.resources.versionFiles["bconf.tmLanguage.json"]).toBe(
            en.resources.versionFiles["bconf.tmLanguage.json"]
        );
        expect(merged.resources.license).toBe(en.resources.license);
        expect(merged.specPages.builtins).toBe("Intégrés");
        expect(merged.specPages.spec).toBe(en.specPages.spec);
        expect(merged.specPages.types).toBe(en.specPages.types);
        expect(merged.header).toBe(en.header);
    });

    it("does not mutate the base messages", () => {
        const partial: DeepPartial<Messages> = {
            badges: { latest: "Dernière" },
            specPages: { builtins: "Intégrés" },
        };

        mergeMessages(en, partial);

        expect(en.badges.latest).toBe("Latest");
        expect(en.specPages.builtins).toBe("Built-ins");
    });

    it("ignores undefined values in the override", () => {
        const partial: DeepPartial<Messages> = {
            badges: { latest: undefined, wip: "Travaux" },
        };

        const merged = mergeMessages(en, partial);

        expect(merged.badges.latest).toBe(en.badges.latest);
        expect(merged.badges.wip).toBe("Travaux");
    });
});
