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

export type SpecVersionBadge = {
    label: string;
    tone: "accent" | "neutral";
};

/** The short label shown next to a version wherever versions are listed. */
export function getSpecVersionBadge(version: string, summary: SpecVersionSummary): SpecVersionBadge | undefined {
    if (version === "draft") return { label: "In progress", tone: "neutral" };
    if (version === summary.latest) return { label: "Latest", tone: "accent" };
    return undefined;
}
