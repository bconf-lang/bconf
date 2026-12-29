// Runs on Cloudflare at https://tests.bconf-lang.org, for the responses in the test suites that a static site cannot
// give. Nothing deploys it from this repository.

// The site creates this file from the cases, so new ones do not need a change here.
const RESPONSES = "https://bconf-lang.org/test-suite/responses.json";

export default {
    async fetch(request) {
        const file = await fetch(RESPONSES);
        const responses = file.ok ? await file.json() : { [request.url]: { status: 502 } };
        const { status, body, location } = Object.hasOwn(responses, request.url)
            ? responses[request.url]
            : { status: 404 };

        const headers = new Headers({
            "Access-Control-Allow-Origin": "*",
            "Content-Type": "text/plain; charset=utf-8",
        });
        if (location) {
            headers.set("Location", location);
        }
        return new Response(body, { status, headers });
    },
};
