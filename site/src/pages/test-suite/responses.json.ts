import type { APIRoute } from "astro";
import { siteConfig } from "@lib/config";
import { collectServerResponses } from "@lib/tests/remote-files";
import { listTestVersions, readTestSuite } from "@lib/tests/suite";

// What the Worker in worker/tests.js responds with.
export const GET: APIRoute = () => {
    const suites = listTestVersions(siteConfig).flatMap((version) => readTestSuite(siteConfig, version) ?? []);
    return Response.json(collectServerResponses(suites, new URL(import.meta.env.SITE)));
};
