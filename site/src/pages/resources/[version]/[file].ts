import type { APIRoute, GetStaticPaths } from "astro";
import { listVersionAssets, readVersionAsset } from "@lib/specs/files";

const assets = listVersionAssets();

export const getStaticPaths: GetStaticPaths = () => {
    return assets.map((asset) => ({
        params: { version: asset.version, file: asset.file },
    }));
};

const CONTENT_TYPES: Record<string, string> = {
    json: "application/json; charset=utf-8",
    abnf: "text/plain; charset=utf-8",
};

function getContentType(file: string): string {
    const extension = file.split(".").pop()?.toLowerCase() ?? "";
    return CONTENT_TYPES[extension] ?? "application/octet-stream";
}

export const GET: APIRoute = ({ params }) => {
    const asset = assets.find((entry) => entry.version === params.version && entry.file === params.file);
    if (!asset) {
        return new Response("Not found", { status: 404 });
    }

    return new Response(readVersionAsset(asset.filePath), {
        headers: {
            "Content-Type": getContentType(asset.file),
        },
    });
};
