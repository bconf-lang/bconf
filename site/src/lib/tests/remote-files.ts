import { isDeepStrictEqual } from "node:util";
import type { TestCase, TestResponse, TestSuite } from "./suite";

// The cases about imports over HTTP use real files, so that a test can request them. The site creates these files from
// the responses in the cases, so both are always the same.
const FOLDER = "/test-suite/";

/** The second server, for responses that a static site cannot give. It is the Worker in `worker/tests.js`. */
function isOnTestServer({ host }: URL, site: URL): boolean {
    return host === `tests.${site.host}`;
}

/** Whether a URL responds like in the cases. Browsers cannot request the ones with `http:` from the site. */
function isRealFile(address: string, site: URL): boolean {
    const url = new URL(address);
    return url.protocol === "https:" && (isOnTestServer(url, site) || address.startsWith(new URL(FOLDER, site).href));
}

function listResponses({ folders }: TestSuite): [url: string, response: TestResponse][] {
    const cases = folders.flatMap(({ files }) => files).flatMap(({ cases }) => cases);
    return cases.flatMap(({ setup }) => Object.entries(setup?.remote ?? {}));
}

/** The content of every file that the cases import from the site, by its path in the folder. */
export function collectRemoteFiles(suites: readonly TestSuite[], site: URL): Map<string, string> {
    // `undefined` is for files that must not exist.
    const files = new Map<string, string | undefined>();
    for (const suite of suites) {
        for (const [address, response] of listResponses(suite)) {
            const url = new URL(address);
            if (url.host !== site.host || !url.pathname.startsWith(FOLDER)) {
                continue;
            }
            if (response.status !== 200 && response.status !== 404) {
                throw new Error(`The site cannot respond to ${address} with the status ${response.status}`);
            }
            const path = url.pathname.slice(FOLDER.length);
            if (files.has(path) && files.get(path) !== response.body) {
                throw new Error(
                    `${address} in the test suite of ${suite.version} has another response in another case`
                );
            }
            files.set(path, response.body);
        }
    }
    return new Map([...files].filter((file): file is [string, string] => file[1] !== undefined));
}

/** The responses of the second server, by URL. */
export function collectServerResponses(suites: readonly TestSuite[], site: URL): Record<string, TestResponse> {
    const responses: Record<string, TestResponse> = {};
    for (const suite of suites) {
        for (const [url, response] of listResponses(suite).filter(([url]) => isOnTestServer(new URL(url), site))) {
            if (responses[url] && !isDeepStrictEqual(responses[url], response)) {
                throw new Error(`${url} in the test suite of ${suite.version} has another response in another case`);
            }
            responses[url] = response;
        }
    }
    return responses;
}

/** Whether a browser on the site gets the same responses as the case has. */
export function hasOnlyRealFiles({ setup }: TestCase, site: URL): boolean {
    return Object.keys(setup?.remote ?? {}).every((url) => isRealFile(url, site));
}
