import type { APIRoute, GetStaticPaths } from "astro";
import { getLicenseAsset, getResourceContentType, readResourceAsset } from "@lib/specs/resources";

const license = getLicenseAsset();

export const getStaticPaths: GetStaticPaths = () => {
    return [
        {
            params: { file: license.file },
        },
    ];
};

export const GET: APIRoute = ({ params }) => {
    if (params.file !== license.file) {
        return new Response("Not found", { status: 404 });
    }

    return new Response(readResourceAsset(license.filePath), {
        headers: {
            "Content-Type": getResourceContentType(license.file),
        },
    });
};
