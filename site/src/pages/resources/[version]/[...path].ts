import type { APIRoute, GetStaticPaths } from "astro";
import { getResourceContentType } from "@lib/specs/resources";
import { listVersionFiles, readVersionAsset } from "@lib/specs/source";

const resources = listVersionFiles();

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

    return new Response(new Uint8Array(readVersionAsset(resource.filePath)).buffer, {
        headers: {
            "Content-Type": getResourceContentType(resource.path),
        },
    });
};
