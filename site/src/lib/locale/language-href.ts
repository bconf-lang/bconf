import { hasSpecPage } from "../specs/entries";
import { ROOT_PAGE, type SpecMeta } from "../specs/paths";
import { getMainVersion, summarizeSpecVersions } from "../specs/versions";
import { specUrl, specsIndexUrl } from "../urls";

/**
 * The URL of a language in the switcher: the same page and version when that language has it, otherwise its latest
 * spec root, or its specs index when it has no spec pages at all.
 */
export function languageHref(specs: readonly SpecMeta[], code: string, spec?: SpecMeta): string {
    if (spec && hasSpecPage(specs, code, spec.version, spec.page)) {
        return specUrl({ lang: code, version: spec.version, page: spec.page });
    }

    const langSpecs = specs.filter((entry) => entry.lang === code);
    const summary = summarizeSpecVersions(langSpecs.map((entry) => entry.version));
    const latest = getMainVersion(summary);
    if (!latest) {
        return specsIndexUrl(code);
    }

    return specUrl({ lang: code, version: latest, page: ROOT_PAGE });
}
