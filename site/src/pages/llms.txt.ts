import type { APIRoute } from "astro";
import { buildLlmsTxt } from "@lib/specs/llms";
import { getAllPages } from "@lib/specs/pages";

export const GET: APIRoute = async ({ site }) => {
    if (!site) {
        throw new Error("The site URL is required to build /llms.txt");
    }

    const pages = await getAllPages();
    const body = buildLlmsTxt({ pages, site });

    return new Response(body, {
        headers: { "Content-Type": "text/plain; charset=utf-8" },
    });
};
