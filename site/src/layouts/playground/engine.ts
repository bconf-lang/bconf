import bconf, { BconfError, BlockValue, typeOf, type LoadedFile, type SourceLocation, type Value } from "bconfjs";
import { importDirective, typeDirective } from "bconfjs/core";
import { Lexer, parseTokens } from "bconfjs/tooling";
import type { Analysis, Segment } from "@bconf/language-service";
import { writeKeyPath, writeKinds } from "@bconf/language-service/utils";
import { MAX_OUTPUT_LENGTH, OutputTooLargeError, printKnownValue, printValue } from "./print";
import { isDeclared, Previewer, type FoundType, type Preview } from "./preview";
import { DocumentAnalyzer, isRemote, type Documents, type Origin, type Problem } from "./documents";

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
    origin?: Origin;
};

export type ExplorerGroup = { file: string; items: ExplorerItem[] };

export type EvaluationResult = {
    problems: Problem[];
    /** Whether the document is valid, whatever the other files have. */
    isValid: boolean;
    /** Every remote file that was imported. While one is `blocked`, there are no other results. */
    remoteImports: RemoteImport[];
    remoteFiles: RemoteFile[];
    /** `null` when the document has no result. */
    output: string | null;
    /** Only if the document cannot run, because it uses these. The results are what is known without running it. */
    preview?: Pick<Preview, "declared" | "unset">;
    types: ExplorerGroup[];
    variables: ExplorerGroup[];
    /** What the document read, to find out more about it. */
    documents: Documents;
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
const ITEM_OPTIONS = { variables: true, maxLength: 20_000 };

type PreviewContext = {
    main: string;
    previewer: Previewer;
    /** Has the files as they are written, like `analyses`. */
    analyzer: DocumentAnalyzer;
    analyses: ReadonlyMap<string, Analysis>;
};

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

/**
 * Evaluates a document with the built-in functions of bconfjs and nothing else. It can only read the files, variables
 * and remote files that it is given.
 */
export async function evaluate(request: EvaluationRequest, loadRemote: RemoteLoader): Promise<EvaluationResult> {
    const { files, main, env } = request;
    const sources = new Map(Object.entries(files));
    const remoteFiles = new Map<string, string>();
    const remoteImports = new Map<string, RemoteImport>();
    const remote: Documents["remote"] = {};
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
        skipped.push({ ...problem, severity: "warning" });
        throw new Error(reason);
    }

    async function requestRemote(url: string, file: string, row: number, from: number): Promise<RemoteResponse> {
        const response = await loadRemote(url, file);
        const { status } = response;
        // Another import of the same file can already be allowed by the file that it is in.
        if (!remoteImports.has(url) || status === "blocked") {
            remoteImports.set(url, { url, status, file, row, from, line: readLine(sources.get(file), row) });
        }
        if (status === "loaded") {
            remote[url] = { url: response.url, source: response.source };
            remoteFiles.set(response.url, response.source);
            sources.set(response.url, response.source);
        }
        return response;
    }

    async function loadFile(specifier: string, from: string | undefined): Promise<LoadedFile> {
        const { file, loc } = current;
        if (!isRemote(specifier)) {
            const { pathname } = new URL(specifier, FILE_ORIGIN + (from ?? "/"));
            const name = fileName(pathname);
            if (!Object.hasOwn(files, name)) {
                return skip(specifier, "the playground has no file with that name");
            }
            return { id: pathname, source: PRELUDE + (files[name] ?? "") };
        }

        const response = await requestRemote(specifier, file, loc.row, loc.offset);
        switch (response.status) {
            case "failed":
                return skip(specifier, response.reason);
            case "denied":
                return skip(specifier, "you denied it");
            case "blocked":
                // Continues with an empty file, to also find the other files that need an answer.
                return { id: specifier, source: "" };
            case "loaded":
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
                        types.set(`${file}:${loc.offset}`, { file, loc, type });
                    }
                    return type;
                },
            },
        });
    } catch (caught) {
        error = caught;
    }

    const analyzer = new DocumentAnalyzer();
    analyzer.update({ files, remote: { ...remote } });
    let previewer: Previewer | undefined;
    if (await isAboutDeclared(error, main, analyzer)) {
        previewer = new Previewer(analyzer, env);
        await previewer.update({ files, remote });
        // The evaluation stopped before it got to every import.
        for (;;) {
            // oxlint-disable-next-line no-await-in-loop -- the files that are loaded can have more imports
            const missing = await previewer.findMissingImports(main);
            const [next] = missing.filter(({ url }) => !remoteImports.has(url));
            if (next === undefined) {
                break;
            }
            const { url, file, range, isOptional } = next;
            const position = analyzer.toPosition(file, range);
            // oxlint-disable-next-line no-await-in-loop -- as above
            const response = await requestRemote(url, file, position.row, position.from);
            if (response.status === "denied" || response.status === "failed") {
                const reason = response.status === "failed" ? response.reason : "you denied it";
                skipped.push(
                    isOptional
                        ? { severity: "warning", reason: `Skipped ${url}: ${reason}`, file, position }
                        : { severity: "error", reason: `Could not load ${url}: ${reason}`, file, position }
                );
            }
            analyzer.update({ files, remote: { ...remote } });
            // oxlint-disable-next-line no-await-in-loop -- as above
            await previewer.update({ files, remote: { ...remote } });
        }
    }

    const found = await analyzer.findProblems();
    const result: EvaluationResult = {
        isValid: error === undefined,
        problems: found,
        remoteImports: [...remoteImports.values()],
        remoteFiles: [...remoteFiles].map(([url, source]) => ({ url, source })),
        output: null,
        types: [],
        variables: [],
        documents: { files, remote },
        tree: printTree(sources.get(request.tree) ?? ""),
    };

    if (result.remoteImports.some(({ status }) => status === "blocked")) {
        // The rest is about a document in which those files are empty.
        return result;
    }

    const analyses = new Map<string, Analysis>();
    for (const file of analyzer.files) {
        // oxlint-disable-next-line no-await-in-loop -- they are analyzed already
        const analysis = await analyzer.analyze(file);
        if (analysis !== undefined) {
            analyses.set(file, analysis);
        }
    }
    if (previewer !== undefined) {
        return preview(result, skipped, { main, previewer, analyzer, analyses });
    }

    result.problems = mergeProblems(
        // What is wrong in a document that is valid is something that it never got to.
        error === undefined ? found.map((problem) => (roots.has(problem.file) ? toWarning(problem) : problem)) : found,
        // Without an error, every import that was skipped is optional.
        error === undefined ? skipped : describeError(error, main, sources)
    );
    result.types = describeTypes(
        [...types.values()].map(({ file, loc, type }) => ({ file, from: loc.offset, type })),
        analyses,
        analyzer
    );

    const root = roots.get(main);
    if (root !== undefined) {
        try {
            result.output = printValue(root);
            const evaluated = [...new Set([main, ...sources.keys()])].filter((file) => roots.has(file));
            result.variables = describeVariables(evaluated, analyses, analyzer, (file, path) => {
                const value = findValue(roots.get(file), path);
                return (
                    value !== undefined && {
                        kind: value instanceof BlockValue && typeValues.has(value) ? "type" : typeOf(value),
                        value: tryPrint(() => printValue(value, ITEM_OPTIONS)),
                    }
                );
            });
        } catch (caught) {
            result.problems.push(...describeError(caught, main, sources));
            result.isValid = false;
        }
    }

    return result;
}

/** Whether the evaluation only stopped because it got to a function that an application would have. */
async function isAboutDeclared(error: unknown, main: string, analyzer: DocumentAnalyzer): Promise<boolean> {
    if (!(error instanceof BconfError) || !/^eval\.unknown-(?:modifier|directive)$/.test(error.code ?? "")) {
        return false;
    }
    const offset = error.loc && withoutPrelude(error.loc).offset;
    const analysis = await analyzer.analyze(fileName(error.filename) || main);
    const call = analysis?.calls.find(({ node }) => node.start === offset);
    return analysis !== undefined && call !== undefined && isDeclared(analysis, call.node);
}

/** Describes a document that cannot run, with what is known about its values. */
async function preview(
    result: EvaluationResult,
    skipped: readonly Problem[],
    { main, previewer, analyzer, analyses }: PreviewContext
): Promise<EvaluationResult> {
    const { problems, declared, unset, files } = await previewer.describe(main);
    const added = problems.filter(
        (problem) =>
            !result.problems.some(
                ({ file, code, position }) =>
                    file === problem.file && code === problem.code && position?.from === problem.position?.from
            )
    );
    const all = [...result.problems, ...added, ...skipped];
    const errors = all.filter(({ file, severity }) => severity === "error" && files.includes(file));
    if (errors.some(({ isConditional }) => !isConditional)) {
        return { ...result, problems: all };
    }

    const known = new Map<string, Analysis>();
    for (const file of files) {
        // oxlint-disable-next-line no-await-in-loop -- they are analyzed already
        const analysis = await previewer.analyze(file);
        if (analysis !== undefined) {
            known.set(file, analysis);
        }
    }
    const root = known.get(main)?.root;
    try {
        return {
            ...result,
            isValid: errors.length === 0,
            problems: all,
            output: root === undefined ? null : printKnownValue(root),
            preview: { declared, unset },
            types: describeTypes(await previewer.findTypes(files), analyses, analyzer),
            variables: describeVariables(files, analyses, analyzer, (file, path) => {
                const { exists, value } = known.get(file)?.get(path) ?? { exists: "no" };
                return (
                    exists !== "no" &&
                    value !== undefined && {
                        kind:
                            value.kind === "unknown"
                                ? writeKinds(value.kinds)
                                : value.kind === "block" && value.type !== undefined
                                  ? "type"
                                  : value.kind,
                        value: tryPrint(() =>
                            value.kind === "block" && value.type !== undefined
                                ? printValue(value.type.data, ITEM_OPTIONS)
                                : printKnownValue(value, ITEM_OPTIONS)
                        ),
                    }
                );
            }),
        };
    } catch (caught) {
        return { ...result, problems: [...all, ...describeError(caught, main, new Map())] };
    }
}

function describeTypes(
    types: readonly FoundType[],
    analyses: ReadonlyMap<string, Analysis>,
    analyzer: DocumentAnalyzer
): ExplorerGroup[] {
    return groupByFile(
        types.slice(0, MAX_ITEMS).map(({ file, from, type }) => ({
            file,
            item: {
                name: analyses.get(file)?.calls.find(({ node }) => node.start === from)?.name ?? "@type",
                kind: String(type.get("kind")),
                row: analyzer.locate(file, from).row,
                from,
                value: tryPrint(() => printValue(type, { ...ITEM_OPTIONS, variables: false })),
            },
        }))
    );
}

/**
 * Lists the variables that are declared in the files, which includes the ones in blocks.
 *
 * @param read Gives the value of a variable, or `false` if it has none
 */
function describeVariables(
    files: readonly string[],
    analyses: ReadonlyMap<string, Analysis>,
    analyzer: DocumentAnalyzer,
    read: (file: string, path: readonly Segment[]) => { kind: string; value: string | undefined } | false
): ExplorerGroup[] {
    const entries = files.flatMap((file) => {
        const analysis = analyses.get(file);
        return (analysis?.variables ?? []).flatMap(({ name, path, isExported, range }) =>
            analysis === undefined || path === undefined ? [] : [{ file, analysis, name, path, isExported, range }]
        );
    });
    return groupByFile(
        entries.slice(0, MAX_ITEMS).map(({ file, analysis, name, path, isExported, range }) => ({
            file,
            item: {
                name,
                within: path.length > 1 ? writeKeyPath(path.slice(0, -1)) : undefined,
                isExported,
                row: analyzer.locate(file, range.from).row,
                from: range.from,
                origin: analyzer.toOrigin(analysis.trace(path)),
                ...(read(file, path) || { kind: "" }),
            },
        }))
    );
}

function toWarning(problem: Problem): Problem {
    return problem.severity === "error" ? { ...problem, severity: "warning" } : problem;
}

/**
 * Adds what only the evaluation found. It stops at its first error, which the service usually has as well, but
 * sometimes at a more exact place.
 */
export function mergeProblems(found: readonly Problem[], evaluated: readonly Problem[]): Problem[] {
    const isSame = (left: Problem, right: Problem): boolean => left.file === right.file && left.code === right.code;
    const added = evaluated.filter(
        (problem) => !found.some((other) => other.severity === "error" && isSame(other, problem))
    );
    // The evaluation got to something that the service was not sure about.
    const kept = found.filter(
        (problem) => !added.some((other) => isSame(other, problem) && other.position?.from === problem.position?.from)
    );
    return [...kept, ...added];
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

function findValue(root: BlockValue | undefined, path: readonly Segment[]): Value | undefined {
    return path.reduce<Value | undefined>((value, segment) => {
        if (segment.type === "index") {
            return Array.isArray(value) ? value[segment.index] : undefined;
        }
        if (!(value instanceof BlockValue)) {
            return undefined;
        }
        return segment.type === "key" ? value.get(segment.name) : value.variables?.get(segment.name);
    }, root);
}

/** @returns `undefined` if it is too long */
function tryPrint(print: () => string): string | undefined {
    try {
        return print();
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
        return [
            {
                severity: "error",
                reason: `The result is too large to show here (over ${limit} characters)`,
                file: main,
            },
        ];
    }
    if (!(error instanceof BconfError)) {
        return [{ severity: "error", reason: error instanceof Error ? error.message : String(error), file: main }];
    }

    const file = fileName(error.filename) || main;
    const problem = describeProblem(error.reason, error.loc && withoutPrelude(error.loc), file, sources.get(file));
    return [{ ...problem, code: error.code }];
}

function describeProblem(
    reason: string,
    loc: SourceLocation | undefined,
    file: string,
    source: string | undefined
): Problem {
    if (loc === undefined || source === undefined) {
        return { reason, file, severity: "error" };
    }

    const token = new Lexer(source, { recover: true }).tokenize().tokens.find(({ offset }) => offset === loc.offset);
    const to = Math.min(source.length, loc.offset + Math.max(1, token?.literal.length ?? 1));
    return { reason, file, severity: "error", position: { row: loc.row, column: loc.col, from: loc.offset, to } };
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
