import { format } from "../locale/format";
import { getMessages } from "../locale/messages";
import { DEFAULT_LOCALE } from "../locale/locales";
import { specUrl } from "../urls";
import { hasSpecPage } from "./entries";
import { ROOT_PAGE, type SpecMeta } from "./paths";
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

    // Link to the same page in the latest version, or to its first page if it has no such page. Use the page's
    // language when it has the latest version, else the default language when it does.
    const linkLang = [spec.lang, DEFAULT_LOCALE].find((lang) => hasSpecPage(specs, lang, latest, ROOT_PAGE));
    if (!linkLang) {
        return { message };
    }
    const page = hasSpecPage(specs, linkLang, latest, spec.page) ? spec.page : ROOT_PAGE;
    return {
        message,
        link: {
            label: format(messages.notices.latestLink, { version: latest }),
            href: specUrl({ lang: linkLang, version: latest, page }),
        },
    };
}
