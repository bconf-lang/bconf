import { DEFAULT_LOCALE } from "./config";
import { getSpecUrl, hasSpecPage, type SpecMeta } from "./entries";
import { summarizeSpecVersions } from "./versions";

export type SpecNotice = {
    message: string;
    link?: {
        label: string;
        href: string;
    };
};

// The notice shown above a spec page. A page shows at most one:
// - the draft shows `draft`;
// - a release older than the latest shows `outdated`;
// - the latest release shows `latest`.
const NOTICES = {
    draft: "This is an unreleased draft of the next version of bconf. It can change at any time.",
    outdated: "This is not the latest version of the spec.",
    // bconf is unstable before v1.0.0. Change or remove this when v1.0.0 is released.
    latest: "This spec is still under heavy development and is considered unstable. It is recommended to wait for the v1.0.0 release for actual use.",
};

// `{version}` is replaced with the latest version, such as "v0.5.2".
const LATEST_LINK_LABEL = "Read the latest version ({version})";

export function getSpecNotice(spec: SpecMeta, specs: readonly SpecMeta[]): SpecNotice | undefined {
    const latest = summarizeSpecVersions(specs.map((entry) => entry.version)).latest;
    if (spec.version === latest) {
        return { message: NOTICES.latest };
    }

    const message = spec.version === "draft" ? NOTICES.draft : NOTICES.outdated;
    if (!latest) {
        return { message };
    }

    // Link to the same page in the latest version, or to its first page if it has no such page. A language that
    // has no translation of the latest version links to the default language.
    const lang = hasSpecPage(specs, spec.lang, latest, "spec") ? spec.lang : DEFAULT_LOCALE;
    const page = hasSpecPage(specs, lang, latest, spec.page) ? spec.page : "spec";
    return {
        message,
        link: {
            label: LATEST_LINK_LABEL.replaceAll("{version}", latest),
            href: getSpecUrl({ lang, version: latest, page }),
        },
    };
}
