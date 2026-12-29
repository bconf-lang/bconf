import bconf, { BconfError, BlockValue, typeOf, type LoadedFile, type SourceLocation, type Value } from "bconfjs";
import { importDirective, typeDirective } from "bconfjs/core";
import { Lexer, parseTokens } from "bconfjs/tooling";
import { MAX_OUTPUT_LENGTH, OutputTooLargeError, printValue } from "./print";
import {
    formatPath,
    importKey,
    Tracer,
    type Declaration,
    type ImportTargets,
    type Segment,
    type TraceStep,
} from "./trace";

export type EvaluationRequest = {
    /** The source of every file, by its name, such as `lib/base.bconf`. */
    files: Record<string, string>;
    /** The name of the file to evaluate. */
    main: string;
    /** The only values that `env()` can read. */
    env: Record<string, string>;
    /** The name or URL of the file to show the syntax tree of. */
    tree: string;
};

export type Problem = {
    reason: string;
    /** The name or URL of the file that has the problem. */
    file: string;
    /** Missing for problems that are not about one place in the file. */
    position?: { row: number; column: number; from: number; to: number };
    /** The document is still valid. */
    isWarning?: boolean;
};

/** An import of a remote file. */
export type RemoteImport = {
    /** The URL as it is imported, which can redirect to another one. */
    url: string;
    status: "loaded" | "blocked" | "denied" | "failed";
    /** Where it is imported. */
    file: string;
    row: number;
    from: number;
    line: string;
};

export type RemoteFile = { url: string; source: string };

/** A variable or type to look into. */
export type ExplorerItem = {
    name: string;
    /** The block that a variable is in, if it is not at the root of the file. */
    within?: string;
    kind: string;
    isExported?: boolean;
    row: number;
    from: number;
    /** Missing if it is too large, or if it is a variable that only files which import this one can see. */
    value?: string;
    /** How a variable got its value. */
    steps?: TraceStep[];
};

export type ExplorerGroup = { file: string; items: ExplorerItem[] };

export type EvaluationResult = {
    problems: Problem[];
    /** Every remote file that was imported. While one is `blocked`, there are no other results. */
    remoteImports: RemoteImport[];
    remoteFiles: RemoteFile[];
    /** `null` when the document has no result. */
    output: string | null;
    types: ExplorerGroup[];
    variables: ExplorerGroup[];
    /** Which files were imported where, to follow values with a `Tracer`. */
    imports: ImportTargets;
    tree: string;
};

export type RemoteResponse =
    | { status: "loaded"; url: string; source: string }
    | { status: "blocked" | "denied" }
    | { status: "failed"; reason: string };

/** `from` is the name or URL of the file that imports it. */
export type RemoteLoader = (url: string, from: string) => Promise<RemoteResponse>;

/** How many variables and types are shown in total, and how long each value can be. */
export const MAX_ITEMS = 1000;
const MAX_ITEM_LENGTH = 20_000;

const FILE_ORIGIN = "file://";
const CAPTURE_DIRECTIVE = "playground_capture";

/**
 * Comes before every document. A directive can get the runtime values of the block it is in, while bconfjs only returns
 * the plain output. It is the first statement so that it also gets them when a schema, which is checked at the end,
 * rejects the document.
 */
const PRELUDE = `@${CAPTURE_DIRECTIVE}\n`;

/** The name of a file or the URL of a remote one, from the absolute path or URL that the evaluator knows it by. */
function fileName(id: string | undefined): string {
    return (id ?? "").replace(/^\//, "");
}

/** Undoes how far the prelude moved the document. */
function withoutPrelude({ row, col, offset }: SourceLocation): SourceLocation {
    return { row: row - 1, col, offset: offset - PRELUDE.length };
}

function isRemote(specifier: string): boolean {
    return /^https?:/i.test(specifier);
}

/**
 * Evaluates a document with the built-in functions of bconfjs and nothing else. It can only read the files, variables
 * and remote files that it is given.
 */
export async function evaluate(request: EvaluationRequest, loadRemote: RemoteLoader): Promise<EvaluationResult> {
    const { files, main, env } = request;
    const sources = new Map(Object.entries(files));
    const remoteFiles = new Map<string, string>();
    const remoteImports = new Map<string, RemoteImport>();
    const imports: ImportTargets = {};
    const skipped: Problem[] = [];
    const roots = new Map<string, BlockValue>();
    const types = new Map<string, { file: string; loc: SourceLocation; type: BlockValue }>();
    const typeValues = new WeakSet<object>();
    let typeDepth = 0;
    // The import that is being evaluated. There is only one at a time, because evaluation is in order.
    let current = { file: main, loc: { row: 1, col: 1, offset: 0 } };
    let error: unknown;

    /** The evaluator ignores this error if the import is optional, so it is also kept to explain the empty block. */
    function skip(specifier: string, reason: string): never {
        const { file, loc } = current;
        const problem = describeProblem(`Skipped ${specifier}: ${reason}`, loc, file, sources.get(file));
        skipped.push({ ...problem, isWarning: true });
        throw new Error(reason);
    }

    async function loadFile(specifier: string, from: string | undefined): Promise<LoadedFile> {
        const { file, loc } = current;
        const key = importKey(file, loc.offset);
        if (!isRemote(specifier)) {
            const { pathname } = new URL(specifier, FILE_ORIGIN + (from ?? "/"));
            const name = fileName(pathname);
            if (!Object.hasOwn(files, name)) {
                return skip(specifier, "the playground has no file with that name");
            }
            imports[key] = name;
            return { id: pathname, source: PRELUDE + (files[name] ?? "") };
        }

        const response = await loadRemote(specifier, file);
        const line = readLine(sources.get(file), loc.row);
        // Another import of the same file can already be allowed by the file that it is in.
        if (!remoteImports.has(specifier) || response.status === "blocked") {
            const { status } = response;
            remoteImports.set(specifier, { url: specifier, status, file, row: loc.row, from: loc.offset, line });
        }
        switch (response.status) {
            case "failed":
                return skip(specifier, response.reason);
            case "denied":
                return skip(specifier, "you denied it");
            case "blocked":
                // Continues with an empty file, to also find the other files that need an answer.
                return { id: specifier, source: "" };
            case "loaded":
                imports[key] = response.url;
                remoteFiles.set(response.url, response.source);
                sources.set(response.url, response.source);
                return { id: response.url, source: PRELUDE + response.source };
        }
    }

    try {
        await bconf.parse(PRELUDE + (files[main] ?? ""), {
            filename: `/${main}`,
            env,
            loadFile,
            directives: {
                [CAPTURE_DIRECTIVE]: (_args, ctx) => {
                    const file = fileName(ctx.filename);
                    ctx.after((block) => {
                        roots.set(file, block);
                    });
                    return undefined;
                },
                import: (args, ctx) => {
                    current = { file: fileName(ctx.filename), loc: withoutPrelude(ctx.loc) };
                    return importDirective(args, ctx);
                },
                type: async (args, ctx) => {
                    typeDepth += 1;
                    const type = (await typeDirective(args, ctx)) as BlockValue;
                    typeDepth -= 1;
                    typeValues.add(type);
                    // The types inside of another type are already part of its data.
                    if (typeDepth === 0) {
                        const file = fileName(ctx.filename);
                        const loc = withoutPrelude(ctx.loc);
                        // A file that is imported twice is also evaluated twice.
                        types.set(importKey(file, loc.offset), { file, loc, type });
                    }
                    return type;
                },
            },
        });
    } catch (caught) {
        error = caught;
    }

    const result: EvaluationResult = {
        // Without an error, every import that was skipped is optional.
        problems: error === undefined ? skipped : describeError(error, main, sources),
        remoteImports: [...remoteImports.values()],
        remoteFiles: [...remoteFiles].map(([url, source]) => ({ url, source })),
        output: null,
        types: [],
        variables: [],
        imports,
        tree: printTree(sources.get(request.tree) ?? ""),
    };

    if (result.remoteImports.some(({ status }) => status === "blocked")) {
        // The rest is about a document in which those files are empty.
        return { ...result, problems: [] };
    }

    const tracer = new Tracer(sources, imports);
    result.types = groupByFile(
        [...types.values()].slice(0, MAX_ITEMS).map(({ file, loc, type }) => ({
            file,
            item: {
                name: tracer.nameDirective(file, loc.offset) ?? "@type",
                kind: String(type.get("kind")),
                row: loc.row,
                from: loc.offset,
                value: tryPrint(type),
            },
        }))
    );

    const root = roots.get(main);
    if (root !== undefined) {
        try {
            result.output = printValue(root);
            result.variables = describeVariables([main, ...sources.keys()], roots, typeValues, tracer);
        } catch (caught) {
            result.problems.push(...describeError(caught, main, sources));
        }
    }

    return result;
}

/** Lists the variables that are declared in the files, which includes the ones in blocks. */
function describeVariables(
    files: readonly string[],
    roots: ReadonlyMap<string, BlockValue>,
    typeValues: WeakSet<object>,
    tracer: Tracer
): ExplorerGroup[] {
    const entries = [...new Set(files)].flatMap((file) => {
        const root = roots.get(file);
        // A file without values was never imported.
        return root === undefined
            ? []
            : tracer.findDeclarations(file).map((declaration) => ({ file, root, declaration }));
    });

    return groupByFile(
        entries.slice(0, MAX_ITEMS).map(({ file, root, declaration: { name, path, isExported } }) => {
            const value = findValue(root, path);
            const steps = tracer.trace(file, path);
            const isType = value instanceof BlockValue && typeValues.has(value);
            // Steps can be in other files, such as when it is the value of another variable.
            const first = steps.map((step) => step.through.at(-1) ?? step).find((step) => step.file === file);
            return {
                file,
                item: {
                    name,
                    within: path.length > 1 ? formatPath(path.slice(0, -1)) : undefined,
                    kind: value === undefined ? "" : isType ? "type" : typeOf(value),
                    isExported,
                    row: first?.row ?? 1,
                    from: first?.from ?? 0,
                    value: value === undefined ? undefined : tryPrint(value, true),
                    steps,
                },
            };
        })
    );
}

function groupByFile(entries: readonly { file: string; item: ExplorerItem }[]): ExplorerGroup[] {
    const groups = new Map<string, ExplorerItem[]>();
    for (const { file, item } of entries) {
        const items = groups.get(file) ?? [];
        items.push(item);
        groups.set(file, items);
    }
    return [...groups].map(([file, items]) => ({ file, items: items.sort((left, right) => left.from - right.from) }));
}

function findValue(root: BlockValue, path: Declaration["path"]): Value | undefined {
    return path.reduce<Value | undefined>((value, segment: Segment) => {
        if (segment.type === "index") {
            return Array.isArray(value) ? value[segment.index] : undefined;
        }
        if (!(value instanceof BlockValue)) {
            return undefined;
        }
        return segment.type === "key" ? value.get(segment.name) : value.variables?.get(segment.name);
    }, root);
}

function tryPrint(value: Value, variables = false): string | undefined {
    try {
        return printValue(value, { variables, maxLength: MAX_ITEM_LENGTH });
    } catch (error) {
        if (error instanceof OutputTooLargeError) {
            return undefined;
        }
        throw error;
    }
}

function readLine(source = "", row: number): string {
    return source.split(/\r?\n/)[row - 1]?.trim() ?? "";
}

function describeError(error: unknown, main: string, sources: ReadonlyMap<string, string>): Problem[] {
    if (error instanceof OutputTooLargeError) {
        const limit = MAX_OUTPUT_LENGTH.toLocaleString("en");
        return [{ reason: `The result is too large to show here (over ${limit} characters)`, file: main }];
    }
    if (!(error instanceof BconfError)) {
        return [{ reason: error instanceof Error ? error.message : String(error), file: main }];
    }

    const file = fileName(error.filename) || main;
    const source = sources.get(file);
    if (source !== undefined && error.code.startsWith("syntax.")) {
        // Evaluation stops at the first mistake, but the parser can find all of them in the file.
        const problems = findSyntaxProblems(file, source);
        if (problems.length > 0) {
            return problems;
        }
    }

    return [describeProblem(error.reason, error.loc && withoutPrelude(error.loc), file, source)];
}

function findSyntaxProblems(file: string, source: string): Problem[] {
    const { diagnostics, tokens } = new Lexer(source, { recover: true }).tokenize();
    return [...diagnostics, ...parseTokens(tokens, source, { recover: true }).diagnostics]
        .sort((left, right) => (left.loc?.offset ?? 0) - (right.loc?.offset ?? 0))
        .map(({ reason, loc }) => describeProblem(reason, loc, file, source));
}

function describeProblem(
    reason: string,
    loc: SourceLocation | undefined,
    file: string,
    source: string | undefined
): Problem {
    if (loc === undefined || source === undefined) {
        return { reason, file };
    }

    const token = new Lexer(source, { recover: true }).tokenize().tokens.find(({ offset }) => offset === loc.offset);
    const to = Math.min(source.length, loc.offset + Math.max(1, token?.literal.length ?? 1));
    return { reason, file, position: { row: loc.row, column: loc.col, from: loc.offset, to } };
}

function printTree(source: string): string {
    const { tokens } = new Lexer(source, { recover: true }).tokenize();
    const { document } = parseTokens(tokens, source, { recover: true });
    const tree = JSON.stringify(
        document.body,
        (_name, value: unknown) => (typeof value === "bigint" ? Number(value) : value),
        2
    );
    return tree.length > MAX_OUTPUT_LENGTH ? `${tree.slice(0, MAX_OUTPUT_LENGTH)}\n…` : tree;
}
