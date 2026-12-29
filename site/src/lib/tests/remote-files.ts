import type { TestCase, TestSuite } from "./suite";

// The cases about imports over HTTP use real files, so that a test can request them. The site creates these files from
// the responses in the cases, so both are always the same.
const FOLDER = "/test-suite/";

/** Whether a URL is one of the files that the site creates. Browsers cannot request the ones with `http:` from it. */
export function isRealFile(url: string, site: URL): boolean {
    return url.startsWith(new URL(FOLDER, site).href);
}

/** The content of every file that the cases import from the site, by its path in the folder. */
export function collectRemoteFiles(suites: readonly TestSuite[], site: URL): Map<string, string> {
    // `undefined` is for files that must not exist.
    const files = new Map<string, string | undefined>();
    for (const { version, folders } of suites) {
        for (const { setup } of folders.flatMap(({ files }) => files).flatMap(({ cases }) => cases)) {
            for (const [address, response] of Object.entries(setup?.remote ?? {})) {
                const url = new URL(address);
                if (url.host !== site.host || !url.pathname.startsWith(FOLDER)) {
                    continue;
                }
                if (response.status !== 200 && response.status !== 404) {
                    throw new Error(`The site cannot respond to ${address} with the status ${response.status}`);
                }
                const path = url.pathname.slice(FOLDER.length);
                if (files.has(path) && files.get(path) !== response.body) {
                    throw new Error(`${address} in the test suite of ${version} has another response in another case`);
                }
                files.set(path, response.body);
            }
        }
    }
    return new Map([...files].filter((file): file is [string, string] => file[1] !== undefined));
}

/** Whether a browser on the site gets the same responses as the case has. */
export function hasOnlyRealFiles({ setup }: TestCase, site: URL): boolean {
    return Object.keys(setup?.remote ?? {}).every((url) => isRealFile(url, site));
}
