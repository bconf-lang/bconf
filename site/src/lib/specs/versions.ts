import { getMessages } from "../locale/messages";

export type ParsedSpecVersion = {
    major: number;
    minor: number;
    patch: number;
    prerelease: string[];
};

const VERSION_PATTERN =
    /^v(\d+)\.(\d+)\.(\d+)(?:-([0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*))?(?:\+([0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*))?$/;

export function parseSpecVersion(version: string): ParsedSpecVersion | null {
    const match = VERSION_PATTERN.exec(version);
    if (!match) {
        return null;
    }

    const [, major, minor, patch, prerelease] = match;
    return {
        major: Number(major),
        minor: Number(minor),
        patch: Number(patch),
        prerelease: prerelease ? prerelease.split(".") : [],
    };
}

export function isDraftSpecVersion(version: string): boolean {
    return version === "draft";
}

export function isReleasedSpecVersion(version: string): boolean {
    return parseSpecVersion(version) !== null;
}

export function isPrereleaseSpecVersion(version: string): boolean {
    const parsed = parseSpecVersion(version);
    return parsed !== null && parsed.prerelease.length > 0;
}

function comparePrereleaseIdentifiers(a: string[], b: string[]): number {
    if (a.length === 0 && b.length === 0) {
        return 0;
    }

    // A version without a prerelease tag is higher than one with a prerelease tag.
    if (a.length === 0) {
        return 1;
    }

    if (b.length === 0) {
        return -1;
    }

    const length = Math.max(a.length, b.length);
    for (let i = 0; i < length; i++) {
        const left = a[i];
        const right = b[i];

        if (left === undefined) {
            return -1;
        }

        if (right === undefined) {
            return 1;
        }

        const leftIsNumber = /^\d+$/.test(left);
        const rightIsNumber = /^\d+$/.test(right);

        if (leftIsNumber && rightIsNumber) {
            const difference = Number(left) - Number(right);
            if (difference !== 0) {
                return difference < 0 ? -1 : 1;
            }
        } else if (leftIsNumber !== rightIsNumber) {
            // Numeric identifiers always have lower precedence than alphanumeric ones.
            return leftIsNumber ? -1 : 1;
        } else if (left !== right) {
            return left < right ? -1 : 1;
        }
    }

    return 0;
}

// Compares two released spec versions in ascending semver order.
export function compareSpecVersions(a: string, b: string): number {
    const left = parseSpecVersion(a);
    const right = parseSpecVersion(b);
    if (!left || !right) {
        throw new Error(`Cannot compare non-released spec version${!left ? ` "${a}"` : ` "${b}"`}`);
    }

    if (left.major !== right.major) {
        return left.major < right.major ? -1 : 1;
    }

    if (left.minor !== right.minor) {
        return left.minor < right.minor ? -1 : 1;
    }

    if (left.patch !== right.patch) {
        return left.patch < right.patch ? -1 : 1;
    }

    return comparePrereleaseIdentifiers(left.prerelease, right.prerelease);
}

export function sortSpecVersionsDescending(versions: readonly string[]): string[] {
    return [...versions].sort((a, b) => compareSpecVersions(b, a));
}

export type SpecVersionSummary = {
    draft: boolean;
    released: string[];
    latest: string | undefined;
};

export function summarizeSpecVersions(versions: readonly string[]): SpecVersionSummary {
    const uniqueVersions = new Set(versions);
    const released = sortSpecVersionsDescending([...uniqueVersions].filter(isReleasedSpecVersion));
    const latest = released.find((version) => !isPrereleaseSpecVersion(version)) ?? released[0];

    return {
        draft: uniqueVersions.has("draft"),
        released,
        latest,
    };
}

/** The version a reader should land on: the latest release, or the draft before the first release. */
export function getMainVersion(summary: SpecVersionSummary): string | undefined {
    return summary.latest ?? (summary.draft ? "draft" : undefined);
}

/** Every version in display order: the draft first when present, then releases newest first. */
export function listVersionsForDisplay(summary: SpecVersionSummary): string[] {
    return [...(summary.draft ? ["draft"] : []), ...summary.released];
}

export type SpecVersionBadge = {
    label: string;
    tone: "accent" | "neutral";
};

/** The short label shown next to a version wherever versions are listed. */
export function getSpecVersionBadge(
    version: string,
    summary: SpecVersionSummary,
    lang?: string
): SpecVersionBadge | undefined {
    const messages = getMessages(lang);
    if (version === "draft") {
        return { label: messages.badges.wip, tone: "neutral" };
    }
    if (version === summary.latest) {
        return { label: messages.badges.latest, tone: "accent" };
    }
    if (isPrereleaseSpecVersion(version)) {
        return { label: messages.badges.prerelease, tone: "neutral" };
    }
    return undefined;
}

export type SpecVersionMenu = {
    /** Draft, prereleases newer than the latest release, then the latest release's line, newest first. */
    versions: string[];
    /** The version being read, when `versions` does not include it. */
    current: string | undefined;
};

/**
 * The versions the version dropdown lists. The latest release's line is every stable release with its major and
 * minor version, so 0.5.2 lists 0.5.x and 1.2.1 lists 1.2.x. Older versions are only listed while being read; the
 * versions page lists everything.
 */
export function getSpecVersionMenu(summary: SpecVersionSummary, currentVersion: string): SpecVersionMenu {
    const latest = summary.latest ? parseSpecVersion(summary.latest) : null;
    const newerPrereleases = summary.latest
        ? summary.released.filter(
              (version) => isPrereleaseSpecVersion(version) && compareSpecVersions(version, summary.latest!) > 0
          )
        : [];
    const line = summary.released.filter((version) => {
        if (version === summary.latest) {
            return true;
        }
        const parsed = parseSpecVersion(version);
        return (
            parsed !== null &&
            latest !== null &&
            parsed.prerelease.length === 0 &&
            parsed.major === latest.major &&
            parsed.minor === latest.minor
        );
    });

    const versions = [...(summary.draft ? ["draft"] : []), ...newerPrereleases, ...line];
    return { versions, current: versions.includes(currentVersion) ? undefined : currentVersion };
}
