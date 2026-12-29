import type { APIRoute, GetStaticPaths } from "astro";
import { DEFAULT_LOCALE } from "@lib/locale/locales";
import { getResources, readResource } from "@lib/resources";

const resources = getResources();

export const getStaticPaths: GetStaticPaths = () => {
    return resources.map((resource) => ({
        params: { path: resource.urlPath },
    }));
};

export const GET: APIRoute = ({ params, site }) => {
    const resource = resources.find((entry) => entry.urlPath === params.path);
    if (!resource) {
        return new Response("Not found", { status: 404 });
    }

    return new Response(readResource(resource, site!, DEFAULT_LOCALE), {
        headers: {
            "Content-Type": resource.contentType,
        },
    });
};
