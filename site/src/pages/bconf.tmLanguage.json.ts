import type { APIRoute } from "astro";
import { findBconfGrammarPath, readVersionAsset } from "@lib/specs/files";

// Keeps the grammar at the URL the site has always served it from, following the newest release.
export const GET: APIRoute = () => {
    const grammarPath = findBconfGrammarPath();
    if (!grammarPath) {
        throw new Error("Could not find a bconf.tmLanguage.json file in versions/");
    }

    return new Response(readVersionAsset(grammarPath), {
        headers: { "Content-Type": "application/json; charset=utf-8" },
    });
};
