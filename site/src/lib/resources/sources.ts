import type { Messages } from "../locale/messages";
import {
    file,
    folder,
    listResources,
    versionFiles,
    type FileSource,
    type FolderSource,
    type ResourceFile,
    type ResourceSource,
} from "./catalog";

// A file or folder served under `/resources/` and listed in the sidebar's "General" group and the footer. One entry
// both serves and lists it.
export type GeneralResource =
    | {
          label: (messages: Messages) => string;
          source: FileSource;
          // Shown muted after the label, such as the original file name.
          detail?: string;
      }
    | {
          label: (messages: Messages) => string;
          // One link per file in the folder, such as one per logo format.
          source: FolderSource;
          // The file in the folder that the footer links to.
          primary: string;
      };

export const GENERAL_RESOURCES: readonly GeneralResource[] = [
    { label: (messages) => messages.resources.license, source: file("LICENSE", "LICENSE.txt"), detail: "LICENSE" },
    { label: (messages) => messages.resources.logo, source: folder("logos"), primary: "bconf.svg" },
];

// Files served under `/resources/` without being listed anywhere. Add a `file()` or `folder()` here.
export const UNLISTED_SOURCES: readonly ResourceSource[] = [];

// Everything the site serves under `/resources/`: every file in every version folder, then the general resources.
export const RESOURCE_SOURCES: readonly ResourceSource[] = [
    versionFiles(),
    ...GENERAL_RESOURCES.map((resource) => resource.source),
    ...UNLISTED_SOURCES,
];

let cached: ResourceFile[] | undefined;

// The site's served files, read once per build.
export function getResources(): ResourceFile[] {
    cached ??= listResources(RESOURCE_SOURCES);
    return cached;
}
