import type { APIRoute, GetStaticPaths } from "astro";
import { siteConfig } from "@lib/config";
import { collectRemoteFiles } from "@lib/tests/remote-files";
import { listTestVersions, readTestSuite } from "@lib/tests/suite";

// The files that the test suites import over HTTP.
export const getStaticPaths: GetStaticPaths = () => {
    const suites = listTestVersions(siteConfig).flatMap((version) => readTestSuite(siteConfig, version) ?? []);
    const files = collectRemoteFiles(suites, new URL(import.meta.env.SITE));
    return [...files].map(([path, content]) => ({ params: { path }, props: { content } }));
};

export const GET: APIRoute<{ content: string }> = ({ props }) =>
    new Response(props.content, { headers: { "Content-Type": "text/plain; charset=utf-8" } });
