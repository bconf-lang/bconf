import { REPO_URL } from "./config";
import { ROOT_PAGE, type SpecMeta } from "./specs/paths";

export function absoluteUrl(path: string, site: URL | undefined): string {
    if (!site) {
        throw new Error("The site URL is required to build absolute SEO URLs");
    }
    return new URL(path, site).href;
}

export function homeUrl(lang: string): string {
    return `/${lang}`;
}

export function specsIndexUrl(lang: string): string {
    return `/${lang}/specs`;
}

export function specUrl(spec: Pick<SpecMeta, "lang" | "version" | "page">): string {
    const root = `/${spec.lang}/specs/${spec.version}`;
    return spec.page === ROOT_PAGE ? root : `${root}/${spec.page}`;
}

export function resourceUrl(path: string): string {
    return `/resources/${path}`;
}

export function versionFileUrl(version: string, path: string): string {
    return resourceUrl(`${version}/${path}`);
}

export function repoFileUrl(repoPath: string): string {
    return `${REPO_URL}/blob/main/${repoPath}`;
}

export function repoEditUrl(repoPath: string): string {
    return `${REPO_URL}/edit/main/${repoPath}`;
}
