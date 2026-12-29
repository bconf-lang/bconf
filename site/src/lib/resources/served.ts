import { siteConfig } from "../config";
import { listResources, type ResourceFile } from "./catalog";
import { RESOURCE_SOURCES } from "./sources";

let cached: ResourceFile[] | undefined;

// The site's served files, read once per build.
export function getResources(): ResourceFile[] {
    cached ??= listResources(RESOURCE_SOURCES, siteConfig);
    return cached;
}
