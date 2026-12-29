import type { RemoteResponse } from "./engine";
import { readText, TooLargeError } from "./read-text";

const MAX_BYTES = 1_000_000;
const TIMEOUT_MS = 10_000;

/**
 * What a reader allows for a remote file:
 *
 * - `file`: only the file itself.
 * - `imports`: the file, and every file that it or its imports import.
 * - `server`: every file from the same server.
 * - `denied`: nothing, so that the import fails.
 */
export type Decision = "file" | "imports" | "server" | "denied";

/**
 * Loads remote files, but only the ones that the reader allowed. A shared link opens someone else's document, which
 * must not be able to make requests on its own. The decisions are only kept until the page is closed.
 */
export class RemoteFiles {
    readonly #decisions = new Map<string, Decision>();
    /** The files that are asked about again, also if another decision allows them. */
    readonly #asking = new Set<string>();
    /** The files whose imports are allowed. */
    readonly #trusted = new Set<string>();
    /** Also has the files that failed, so that typing does not repeat the request every time. */
    readonly #responses = new Map<string, Promise<RemoteResponse>>();
    readonly #fetch: typeof fetch;

    constructor(fetchFile: typeof fetch = (...args) => fetch(...args)) {
        this.#fetch = fetchFile;
    }

    decide(url: string, decision: Decision): void {
        this.#asking.delete(url);
        this.#decisions.set(url, decision);
        this.#trusted.clear();
    }

    /** Asks about a file again. The last decision about it counts until there is a new one, but the file itself waits. */
    askAgain(url: string): void {
        this.#asking.add(url);
    }

    isAskingAgain(url: string): boolean {
        return this.#asking.has(url);
    }

    /** The decision about a file, or `undefined` if it is allowed by the one about another file. */
    getDecision(url: string): Decision | undefined {
        return this.#decisions.get(url);
    }

    /** Forgets the content of a file, so that the next evaluation requests it again. */
    reload(url: string): void {
        this.#responses.delete(url);
    }

    /** `from` is the file that imports it. */
    async load(url: string, from: string): Promise<RemoteResponse> {
        const decision = this.#decisions.get(url);
        if (this.#asking.has(url)) {
            return { status: "blocked" };
        }
        if (decision === "denied") {
            return { status: "denied" };
        }

        const isTrusted = this.#trusted.has(from);
        if (decision === undefined && !isTrusted && !this.#isServerAllowed(url)) {
            return { status: "blocked" };
        }

        let response = this.#responses.get(url);
        if (response === undefined) {
            response = this.#request(url);
            this.#responses.set(url, response);
        }
        const result = await response;
        if (result.status === "loaded" && (isTrusted || decision === "imports")) {
            this.#trusted.add(result.url);
        }
        return result;
    }

    #isServerAllowed(url: string): boolean {
        const { origin } = new URL(url);
        return [...this.#decisions].some(
            ([decided, decision]) => decision === "server" && new URL(decided).origin === origin
        );
    }

    async #request(url: string): Promise<RemoteResponse> {
        try {
            const response = await this.#fetch(url, {
                credentials: "omit",
                referrerPolicy: "no-referrer",
                signal: AbortSignal.timeout(TIMEOUT_MS),
            });
            if (!response.ok) {
                return { status: "failed", reason: `the server responded with status ${response.status}` };
            }

            const source = response.body ? await readText(response.body, MAX_BYTES) : "";
            // Imports in the file are relative to where the last redirect led to.
            return { status: "loaded", url: response.url || url, source };
        } catch (error) {
            return { status: "failed", reason: describeFailure(error) };
        }
    }
}

function describeFailure(error: unknown): string {
    if (error instanceof TooLargeError) {
        return "the file is larger than 1 MB";
    }
    if (error instanceof DOMException && error.name === "TimeoutError") {
        return "the server took too long to respond";
    }
    if (error instanceof TypeError && /decode|encod/i.test(error.message)) {
        return "the file is not valid UTF-8";
    }
    // Browsers do not tell pages which one it is.
    return "the server cannot be reached, or does not allow other websites to read the file (CORS)";
}
