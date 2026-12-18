import type { APIRoute, GetStaticPaths } from "astro";
import { getResourceContentType, listLogoAssets, readResourceAsset } from "@lib/specs/resources";

const logos = listLogoAssets();

export const getStaticPaths: GetStaticPaths = () => {
    return logos.map((logo) => ({
        params: { file: logo.file },
    }));
};

export const GET: APIRoute = ({ params }) => {
    const logo = logos.find((entry) => entry.file === params.file);
    if (!logo) {
        return new Response("Not found", { status: 404 });
    }

    return new Response(readResourceAsset(logo.filePath), {
        headers: {
            "Content-Type": getResourceContentType(logo.file),
        },
    });
};
