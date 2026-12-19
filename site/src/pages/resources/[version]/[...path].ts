import type { APIRoute, GetStaticPaths } from "astro";
import { listVersionAssets, listVersionMarkdown, readVersionAsset } from "@lib/specs/files";
import { getResourceContentType } from "@lib/specs/resources";

type ResourceFile = {
    version: string;
    path: string;
    filePath: string;
};

const assets = listVersionAssets().map((asset) => ({
    version: asset.version,
    path: asset.file,
    filePath: asset.filePath,
}));
const markdownFiles = listVersionMarkdown();
const resources: ResourceFile[] = [...assets, ...markdownFiles];

export const getStaticPaths: GetStaticPaths = () => {
    return resources.map((resource) => ({
        params: { version: resource.version, path: resource.path },
    }));
};

export const GET: APIRoute = ({ params }) => {
    const resource = resources.find((entry) => entry.version === params.version && entry.path === params.path);
    if (!resource) {
        return new Response("Not found", { status: 404 });
    }

    return new Response(readVersionAsset(resource.filePath), {
        headers: {
            "Content-Type": getResourceContentType(resource.path),
        },
    });
};
