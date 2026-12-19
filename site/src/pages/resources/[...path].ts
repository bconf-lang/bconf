import type { APIRoute, GetStaticPaths } from "astro";
import { listResources, readResourceAsset } from "@lib/resources";

const resources = listResources();

export const getStaticPaths: GetStaticPaths = () => {
    return resources.map((resource) => ({
        params: { path: resource.urlPath },
    }));
};

export const GET: APIRoute = ({ params }) => {
    const resource = resources.find((entry) => entry.urlPath === params.path);
    if (!resource) {
        return new Response("Not found", { status: 404 });
    }

    return new Response(readResourceAsset(resource.filePath), {
        headers: {
            "Content-Type": resource.contentType,
        },
    });
};
