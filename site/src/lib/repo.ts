import { siteConfig } from "./config";

export const REPO_URL = siteConfig.repo;
export const ISSUES_URL = `${REPO_URL}/issues`;

export function repoFileUrl(repoPath: string): string {
    return `${REPO_URL}/blob/main/${repoPath}`;
}

export function repoFolderUrl(repoPath: string): string {
    return `${REPO_URL}/tree/main/${repoPath}`;
}

export function repoEditUrl(repoPath: string): string {
    return `${REPO_URL}/edit/main/${repoPath}`;
}
