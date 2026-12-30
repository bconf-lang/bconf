import { readText } from "./read-text";

export type ProjectFile = { name: string; source: string };
export type ProjectVariable = { name: string; value: string };

/** What someone writes in the playground. The first file is the one that is evaluated. */
export type Project = { files: ProjectFile[]; env: ProjectVariable[] };

/** What a shared project has of the environment variables. */
export const SHARED_ENVIRONMENTS = ["none", "names", "values"] as const;
export type SharedEnvironment = (typeof SHARED_ENVIRONMENTS)[number];

/** Values can be secret, so they are only shared if somebody chooses that. */
export const DEFAULT_SHARED_ENVIRONMENT: SharedEnvironment = "names";

export const DEFAULT_FILE_NAME = "app.bconf";

/** What the part of a link after the page starts with. An encoded project follows. */
export const HASH_PREFIX = "#code=";

/**
 * The longest link that works everywhere. Everything is after the `#`, which is not sent to the server, so only the
 * limits of browsers count. Chrome's address bar has the lowest one, at about 32,000 characters.
 */
export const MAX_LINK_LENGTH = 30_000;

const MAX_FILES = 50;
const MAX_BYTES = 5_000_000;

/** Names are used as paths in imports, so they only have characters that need no escaping there. */
export function isValidFileName(name: string): boolean {
    return /^[\w.-]+(?:\/[\w.-]+)*$/.test(name) && !/(?:^|\/)\.{1,2}(?:\/|$)/.test(name);
}

export function createEmptyProject(): Project {
    return { files: [{ name: DEFAULT_FILE_NAME, source: "" }], env: [] };
}

/** A name for a new file that no other file has. */
export function createFileName(files: readonly ProjectFile[]): string {
    for (let index = 1; ; index += 1) {
        const name = index === 1 ? "file.bconf" : `file-${index}.bconf`;
        if (!files.some((file) => file.name === name)) {
            return name;
        }
    }
}

/** The project as it is shared, with only the chosen part of the environment variables. */
export function toSharedProject({ files, env }: Project, environment: SharedEnvironment): Project {
    switch (environment) {
        case "none":
            return { files, env: [] };
        case "names":
            return { files, env: env.map(({ name }) => ({ name, value: "" })) };
        case "values":
            return { files, env };
    }
}

/** Reads a project that was saved or shared. Returns `undefined` if it is not a valid one. */
export function parseProject(text: string): Project | undefined {
    let data: unknown;
    try {
        data = JSON.parse(text);
    } catch {
        return undefined;
    }

    if (!isRecord(data) || !Array.isArray(data.files) || !Array.isArray(data.env)) {
        return undefined;
    }

    const files: ProjectFile[] = [];
    for (const file of data.files as unknown[]) {
        if (!isRecord(file) || typeof file.name !== "string" || typeof file.source !== "string") {
            return undefined;
        }
        if (!isValidFileName(file.name) || files.some(({ name }) => name === file.name)) {
            return undefined;
        }
        files.push({ name: file.name, source: file.source });
    }

    const env: ProjectVariable[] = [];
    for (const variable of data.env as unknown[]) {
        if (!isRecord(variable) || typeof variable.name !== "string" || typeof variable.value !== "string") {
            return undefined;
        }
        env.push({ name: variable.name, value: variable.value });
    }

    return files.length > 0 && files.length <= MAX_FILES ? { files, env } : undefined;
}

/**
 * Reads the files that someone opens from their device, which are a downloaded project or their own bconf files. Returns
 * `undefined` if they are something else.
 */
export async function readProjectFiles(files: readonly File[]): Promise<Project | undefined> {
    if (files.reduce((total, { size }) => total + size, 0) > MAX_BYTES) {
        return undefined;
    }

    const [first] = files;
    if (files.length === 1 && first?.name.endsWith(".json")) {
        return parseProject(await first.text());
    }
    if (!files.every(({ name }) => name.endsWith(".bconf"))) {
        return undefined;
    }

    const sources = await Promise.all(
        files.map(async (file) => ({ name: file.name.replaceAll(/[^\w.-]/g, "-"), source: await file.text() }))
    );
    // The first file is the main one. Browsers do not keep the order in which files were selected.
    sources.sort((left, right) => Number(right.name === DEFAULT_FILE_NAME) - Number(left.name === DEFAULT_FILE_NAME));
    return parseProject(JSON.stringify({ files: sources, env: [] }));
}

/** Compresses a project into text that can be put in a URL. */
export async function encodeProject(project: Project): Promise<string> {
    const stream = new Blob([JSON.stringify(project)]).stream().pipeThrough(new CompressionStream("deflate-raw"));
    const bytes = new Uint8Array(await new Response(stream).arrayBuffer());
    let binary = "";
    for (const byte of bytes) {
        binary += String.fromCharCode(byte);
    }
    return btoa(binary).replaceAll("+", "-").replaceAll("/", "_").replaceAll("=", "");
}

/** Returns `undefined` if the text is not a valid project. */
export async function decodeProject(text: string): Promise<Project | undefined> {
    try {
        const binary = atob(text.replaceAll("-", "+").replaceAll("_", "/"));
        const bytes = Uint8Array.from(binary, (char) => char.charCodeAt(0));
        const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream("deflate-raw"));
        return parseProject(await readText(stream, MAX_BYTES));
    } catch {
        return undefined;
    }
}

function isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === "object" && value !== null;
}
