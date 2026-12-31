import { encodeProject, HASH_PREFIX, MAX_LINK_LENGTH, type Project } from "@layouts/playground/project";
import { playgroundUrl } from "../urls";
import { hasOnlyRealFiles } from "./remote-files";
import type { TestCase, TestSuite } from "./suite";

/** The name of the document of every case. */
export const MAIN_FILE = "main.bconf";

function toProject({ input, setup }: TestCase): Project {
    return {
        files: Object.entries({ [MAIN_FILE]: input, ...setup?.files }).map(([name, source]) => ({ name, source })),
        env: Object.entries(setup?.env ?? {}).map(([name, value]) => ({ name, value })),
    };
}

/**
 * Whether the playground evaluates the document like the case says. It always checks schemas, and puts a statement of
 * its own in front of the document, where a byte order mark is no longer at the start. It also shows what is known about
 * a document that uses a declared function, which a case can say is an error.
 */
export function runsInPlayground(test: TestCase, site: URL): boolean {
    const documents = [test.input, ...Object.values(test.setup?.files ?? {})];
    const isUnchecked = !test.setup?.checkSchemas && documents.some((source) => source.includes("@schema"));
    const isAboutDeclared = "error" in test.expected && documents.some((source) => source.includes("@declare"));
    return !isUnchecked && !isAboutDeclared && !test.input.startsWith("\uFEFF") && hasOnlyRealFiles(test, site);
}

/** The cases that the version of the playground also has. It can have another result for any other case. */
export function getSharedCases(suite: TestSuite): Set<string> {
    return new Set(suite.folders.flatMap(({ files }) => files).flatMap(({ cases }) => cases.map(caseKey)));
}

export function caseKey({ input, setup, expected }: TestCase): string {
    return JSON.stringify([input, setup, expected]);
}

export async function getPlaygroundLink(test: TestCase, lang: string, site: URL): Promise<string | undefined> {
    if (!runsInPlayground(test, site)) {
        return undefined;
    }
    const url = `${playgroundUrl(lang)}${HASH_PREFIX}${await encodeProject(toProject(test))}`;
    return new URL(url, site).href.length <= MAX_LINK_LENGTH ? url : undefined;
}
