import { format } from "../locale/format";
import { getMessages } from "../locale/messages";
import { DEFAULT_LOCALE } from "../config";
import { specUrl } from "../urls";
import { hasSpecPage } from "./entries";
import type { SpecMeta } from "./paths";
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
export function getSpecNotice(spec: SpecMeta, specs: readonly SpecMeta[]): SpecNotice | undefined {
    const messages = getMessages(spec.lang);
    const latest = summarizeSpecVersions(specs.map((entry) => entry.version)).latest;
    if (spec.version === latest) {
        return { message: messages.notices.latest };
    }

    const message = spec.version === "draft" ? messages.notices.draft : messages.notices.outdated;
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
            label: format(messages.notices.latestLink, { version: latest }),
            href: specUrl({ lang, version: latest, page }),
        },
    };
}
