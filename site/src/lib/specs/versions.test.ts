import { describe, expect, it } from "vitest";
import {
    compareSpecVersions,
    getMainVersion,
    getSpecVersionBadge,
    getSpecVersionMenu,
    isDraftSpecVersion,
    isPrereleaseSpecVersion,
    isReleasedSpecVersion,
    listVersionsForDisplay,
    parseSpecVersion,
    sortSpecVersionsDescending,
    summarizeSpecVersions,
} from "./versions";

const todayVersions = ["draft", "v0.1.0", "v0.1.1", "v0.2.0", "v0.3.0", "v0.4.0", "v0.5.0", "v0.5.1", "v0.5.2"];

describe("parseSpecVersion", () => {
    it("parses a release version", () => {
        expect(parseSpecVersion("v1.2.3")).toEqual({ major: 1, minor: 2, patch: 3, prerelease: [] });
    });

    it("parses prerelease identifiers", () => {
        expect(parseSpecVersion("v0.5.2-rc.1")).toEqual({
            major: 0,
            minor: 5,
            patch: 2,
            prerelease: ["rc", "1"],
        });
    });

    it("ignores build metadata", () => {
        expect(parseSpecVersion("v1.2.3-alpha.1+build.5")).toEqual({
            major: 1,
            minor: 2,
            patch: 3,
            prerelease: ["alpha", "1"],
        });
        expect(parseSpecVersion("v1.2.3+20130313144700")).toEqual({ major: 1, minor: 2, patch: 3, prerelease: [] });
    });

    it("returns null for invalid versions", () => {
        for (const version of ["draft", "1.2.3", "v1.2", "v1.2.3-", "v1.2.3.4", "latest", ""]) {
            expect(parseSpecVersion(version)).toBeNull();
        }
    });
});

describe("version predicates", () => {
    it("identifies drafts, releases and prereleases", () => {
        expect(isDraftSpecVersion("draft")).toBe(true);
        expect(isDraftSpecVersion("v0.5.2")).toBe(false);
        expect(isReleasedSpecVersion("v0.5.2")).toBe(true);
        expect(isReleasedSpecVersion("v0.5.2-rc.1")).toBe(true);
        expect(isReleasedSpecVersion("draft")).toBe(false);
        expect(isPrereleaseSpecVersion("v0.5.2-rc.1")).toBe(true);
        expect(isPrereleaseSpecVersion("v0.5.2")).toBe(false);
        expect(isPrereleaseSpecVersion("draft")).toBe(false);
    });
});

describe("compareSpecVersions", () => {
    it("compares major, minor and patch numbers numerically", () => {
        expect(compareSpecVersions("v0.5.2", "v0.5.3")).toBeLessThan(0);
        expect(compareSpecVersions("v0.5.2", "v0.4.0")).toBeGreaterThan(0);
        expect(compareSpecVersions("v0.9.9", "v1.0.0")).toBeLessThan(0);
        expect(compareSpecVersions("v1.10.0", "v1.9.0")).toBeGreaterThan(0);
        expect(compareSpecVersions("v0.5.2", "v0.5.2")).toBe(0);
    });

    it("orders prereleases before the release", () => {
        expect(compareSpecVersions("v0.6.0-rc.1", "v0.6.0")).toBeLessThan(0);
        expect(compareSpecVersions("v0.6.0", "v0.6.0-rc.1")).toBeGreaterThan(0);
    });

    it("orders prerelease identifiers by semver precedence", () => {
        expect(compareSpecVersions("v1.0.0-alpha", "v1.0.0-alpha.1")).toBeLessThan(0);
        expect(compareSpecVersions("v1.0.0-alpha", "v1.0.0-beta")).toBeLessThan(0);
        expect(compareSpecVersions("v1.0.0-alpha.2", "v1.0.0-alpha.10")).toBeLessThan(0);
        expect(compareSpecVersions("v1.0.0-1", "v1.0.0-alpha")).toBeLessThan(0);
        expect(compareSpecVersions("v1.0.0-alpha.1", "v1.0.0-alpha.beta")).toBeLessThan(0);
    });

    it("throws when either version is not a released version", () => {
        expect(() => compareSpecVersions("draft", "v0.1.0")).toThrow(
            'Cannot compare non-released spec version "draft"'
        );
        expect(() => compareSpecVersions("v0.1.0", "draft")).toThrow(
            'Cannot compare non-released spec version "draft"'
        );
    });
});

describe("sortSpecVersionsDescending", () => {
    it("sorts newest first without mutating the input", () => {
        const versions = ["v0.1.0", "v0.5.2", "v0.6.0-rc.1", "v0.5.1"];
        expect(sortSpecVersionsDescending(versions)).toEqual(["v0.6.0-rc.1", "v0.5.2", "v0.5.1", "v0.1.0"]);
        expect(versions).toEqual(["v0.1.0", "v0.5.2", "v0.6.0-rc.1", "v0.5.1"]);
    });
});

describe("summarizeSpecVersions", () => {
    it("summarizes today's versions", () => {
        expect(summarizeSpecVersions(todayVersions)).toEqual({
            draft: true,
            released: ["v0.5.2", "v0.5.1", "v0.5.0", "v0.4.0", "v0.3.0", "v0.2.0", "v0.1.1", "v0.1.0"],
            latest: "v0.5.2",
        });
    });

    it("picks the newest stable release even when a newer prerelease exists", () => {
        const summary = summarizeSpecVersions([...todayVersions, "v0.6.0-rc.1"]);
        expect(summary.latest).toBe("v0.5.2");
        expect(summary.released[0]).toBe("v0.6.0-rc.1");
    });

    it("falls back to the newest prerelease when there are no stable releases", () => {
        const summary = summarizeSpecVersions(["v1.0.0-alpha.1", "v1.0.0-beta.1"]);
        expect(summary).toEqual({
            draft: false,
            released: ["v1.0.0-beta.1", "v1.0.0-alpha.1"],
            latest: "v1.0.0-beta.1",
        });
    });

    it("handles draft only", () => {
        expect(summarizeSpecVersions(["draft"])).toEqual({ draft: true, released: [], latest: undefined });
    });

    it("handles no versions", () => {
        expect(summarizeSpecVersions([])).toEqual({ draft: false, released: [], latest: undefined });
    });

    it("deduplicates versions", () => {
        const summary = summarizeSpecVersions(["v0.1.0", "v0.1.0", "draft", "draft"]);
        expect(summary).toEqual({ draft: true, released: ["v0.1.0"], latest: "v0.1.0" });
    });
});

describe("getSpecVersionBadge", () => {
    const summary = summarizeSpecVersions(todayVersions);

    it("labels the draft as WIP", () => {
        expect(getSpecVersionBadge("draft", summary, "en")).toEqual({ label: "WIP", tone: "neutral" });
    });

    it("labels the latest release", () => {
        expect(getSpecVersionBadge("v0.5.2", summary, "en")).toEqual({ label: "Latest", tone: "accent" });
    });

    it("labels prereleases", () => {
        expect(getSpecVersionBadge("v0.6.0-rc.1", summary, "en")).toEqual({
            label: "Pre-release",
            tone: "neutral",
        });
    });

    it("has no badge for older stable releases", () => {
        expect(getSpecVersionBadge("v0.3.0", summary, "en")).toBeUndefined();
    });

    it("labels a prerelease-only latest as Latest", () => {
        const prereleaseSummary = summarizeSpecVersions(["v1.0.0-alpha.1", "v1.0.0-beta.1"]);
        expect(getSpecVersionBadge("v1.0.0-beta.1", prereleaseSummary, "en")).toEqual({
            label: "Latest",
            tone: "accent",
        });
        expect(getSpecVersionBadge("v1.0.0-alpha.1", prereleaseSummary, "en")).toEqual({
            label: "Pre-release",
            tone: "neutral",
        });
    });
});

describe("getSpecVersionMenu", () => {
    it("lists draft and the latest 0.5.x line while viewing an older release", () => {
        const summary = summarizeSpecVersions(todayVersions);
        expect(getSpecVersionMenu(summary, "v0.3.0")).toEqual({
            versions: ["draft", "v0.5.2", "v0.5.1", "v0.5.0"],
            current: "v0.3.0",
        });
    });

    it("does not repeat the current version when it is in the menu", () => {
        const summary = summarizeSpecVersions(todayVersions);
        expect(getSpecVersionMenu(summary, "v0.5.1")).toEqual({
            versions: ["draft", "v0.5.2", "v0.5.1", "v0.5.0"],
            current: undefined,
        });
        expect(getSpecVersionMenu(summary, "draft")).toEqual({
            versions: ["draft", "v0.5.2", "v0.5.1", "v0.5.0"],
            current: undefined,
        });
    });

    it("includes prereleases newer than the latest release", () => {
        const summary = summarizeSpecVersions([...todayVersions, "v0.6.0-rc.1", "v0.6.0-rc.2", "v0.6.0-beta.1"]);
        expect(getSpecVersionMenu(summary, "v0.5.2")).toEqual({
            versions: ["draft", "v0.6.0-rc.2", "v0.6.0-rc.1", "v0.6.0-beta.1", "v0.5.2", "v0.5.1", "v0.5.0"],
            current: undefined,
        });
    });

    it("does not include prereleases older than the latest release", () => {
        const summary = summarizeSpecVersions([...todayVersions, "v0.5.0-rc.1"]);
        expect(getSpecVersionMenu(summary, "v0.5.2")).toEqual({
            versions: ["draft", "v0.5.2", "v0.5.1", "v0.5.0"],
            current: undefined,
        });
        expect(getSpecVersionMenu(summary, "v0.5.0-rc.1").current).toBe("v0.5.0-rc.1");
    });

    it("moves the line after a 0.6.0 release and keeps older versions as current", () => {
        const summary = summarizeSpecVersions([...todayVersions, "v0.6.0"]);
        expect(getSpecVersionMenu(summary, "v0.5.2")).toEqual({
            versions: ["draft", "v0.6.0"],
            current: "v0.5.2",
        });
    });

    it("caps the menu at the latest 1.2.x line only", () => {
        const summary = summarizeSpecVersions(["draft", "v0.5.2", "v1.0.0", "v1.1.0", "v1.2.0", "v1.2.1"]);
        expect(getSpecVersionMenu(summary, "v1.1.0")).toEqual({
            versions: ["draft", "v1.2.1", "v1.2.0"],
            current: "v1.1.0",
        });
    });

    it("handles draft only", () => {
        const summary = summarizeSpecVersions(["draft"]);
        expect(getSpecVersionMenu(summary, "draft")).toEqual({ versions: ["draft"], current: undefined });
        expect(getSpecVersionMenu(summary, "v0.1.0")).toEqual({ versions: ["draft"], current: "v0.1.0" });
    });

    it("handles prereleases only", () => {
        const summary = summarizeSpecVersions(["v1.0.0-alpha.1", "v1.0.0-beta.1"]);
        expect(getSpecVersionMenu(summary, "v1.0.0-beta.1")).toEqual({
            versions: ["v1.0.0-beta.1"],
            current: undefined,
        });
        expect(getSpecVersionMenu(summary, "v1.0.0-alpha.1")).toEqual({
            versions: ["v1.0.0-beta.1"],
            current: "v1.0.0-alpha.1",
        });
    });

    it("handles a single release", () => {
        const summary = summarizeSpecVersions(["v0.1.0"]);
        expect(getSpecVersionMenu(summary, "v0.1.0")).toEqual({ versions: ["v0.1.0"], current: undefined });
        expect(getSpecVersionMenu(summary, "draft")).toEqual({ versions: ["v0.1.0"], current: "draft" });
    });
});

describe("getMainVersion", () => {
    it("returns the latest release before the draft", () => {
        expect(getMainVersion(summarizeSpecVersions(todayVersions))).toBe("v0.5.2");
    });

    it("falls back to the draft before the first release", () => {
        expect(getMainVersion(summarizeSpecVersions(["draft"]))).toBe("draft");
    });

    it("returns undefined when there are no versions", () => {
        expect(getMainVersion(summarizeSpecVersions([]))).toBeUndefined();
    });
});

describe("listVersionsForDisplay", () => {
    it("lists the draft first, then releases newest first", () => {
        expect(listVersionsForDisplay(summarizeSpecVersions(["v0.1.0", "draft", "v0.2.0"]))).toEqual([
            "draft",
            "v0.2.0",
            "v0.1.0",
        ]);
    });

    it("omits the draft when absent", () => {
        expect(listVersionsForDisplay(summarizeSpecVersions(["v0.1.0"]))).toEqual(["v0.1.0"]);
    });
});
