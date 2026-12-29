import {
    LineIndex,
    parseTokens,
    Lexer,
    type DirectiveNode,
    type Expression,
    type KeyComponent,
    type Statement,
} from "bconfjs/tooling";

/** One step on the way to a value, such as a key in a block. Variables are apart from keys, as in the output. */
export type Segment = { type: "key" | "variable"; name: string } | { type: "index"; index: number };

export type Location = { file: string; row: number; from: number; source: string };

export type TraceStep = Location & {
    /**
     * - `used`: it set the value, or a part of it.
     * - `replaced`: a later step set the value again.
     * - `skipped`: it is a `?=`, and the value was already set.
     * - `possible`: it is only known that it can set the value, such as a spread of a modifier's result.
     */
    status: "used" | "replaced" | "skipped" | "possible";
    /** The statements that brought the value here from where this step is, such as a spread or `port = $port`. */
    through: Location[];
};

/** Which file each `@import` loaded, by the file it is in and its offset (see `importKey`). */
export type ImportTargets = Record<string, string>;

export type Declaration = {
    name: string;
    /** From the root of the file, with the variable itself at the end. */
    path: Segment[];
    isExported: boolean;
};

export function importKey(file: string, offset: number): string {
    return `${file}:${offset}`;
}

export function formatPath(path: readonly Segment[]): string {
    return path
        .map((segment, position) => {
            if (segment.type === "index") {
                return `[${segment.index}]`;
            }
            const isPlain = segment.type === "variable" || /^[\p{L}\p{N}_-]+$/u.test(segment.name);
            return (position === 0 ? "" : ".") + (isPlain ? segment.name : JSON.stringify(segment.name));
        })
        .join("");
}

type Body = {
    file: string;
    statements: readonly Statement[];
    /** Where the block is, to look up variables in the blocks around it. */
    outer?: Position;
    /** The statements that can set each key, and the ones that can set any key. */
    byKey: Map<string, number[]>;
    byAnyKey: number[];
};

/** Before a statement in a block. */
type Position = { body: Body; index: number };

type Trace = {
    steps: TraceStep[];
    /** Whether the value exists. `maybe` if only an evaluation can tell. */
    exists: "yes" | "no" | "maybe";
};

type ParsedFile = { source: string; root: Body; lines: LineIndex };

const NOTHING: Trace = { steps: [], exists: "no" };

/** More work than any normal document needs. References can be nested so that following them takes forever. */
const MAX_WORK = 20_000;

class TooComplexError extends Error {}

/**
 * Finds the statements that a value comes from, by reading the documents and not by evaluating them. bconfjs does not
 * keep track of this. Where only an evaluation could tell, it says so instead of guessing.
 */
export class Tracer {
    readonly #sources: ReadonlyMap<string, string>;
    readonly #imports: ImportTargets;
    readonly #files = new Map<string, ParsedFile>();
    readonly #bodies = new WeakMap<readonly Statement[], Body>();
    readonly #traces = new WeakMap<Body, Map<string, Trace>>();
    #work = 0;

    constructor(sources: ReadonlyMap<string, string>, imports: ImportTargets) {
        this.#sources = sources;
        this.#imports = imports;
    }

    /** The steps that lead to a value in a file, in the order in which they were evaluated. */
    trace(file: string, path: readonly Segment[]): TraceStep[] {
        const parsed = this.#parse(file);
        if (parsed === undefined || path.length === 0) {
            return [];
        }

        this.#work = 0;
        try {
            return this.#traceBody(atEnd(parsed.root), path).steps;
        } catch (error) {
            if (error instanceof TooComplexError || error instanceof RangeError) {
                return [];
            }
            throw error;
        }
    }

    /** Every variable that is declared in a file, except in blocks that are only an argument. */
    findDeclarations(file: string): Declaration[] {
        const declarations = new Map<string, Declaration>();
        const exported = new Set<string>();

        const visitValue = (value: Expression | null, path: Segment[]): void => {
            if (value?.type === "block") {
                visitBody(value.body, path);
            } else if (value?.type === "array" && !value.values.some(({ type }) => type === "spread")) {
                for (const [index, item] of value.values.entries()) {
                    visitValue(item as Expression, [...path, { type: "index", index }]);
                }
            }
        };
        const visitBody = (statements: readonly Statement[], outer: Segment[]): void => {
            for (const statement of statements) {
                if (statement.type === "directive" && statement.name === "@export" && outer.length === 0) {
                    for (const { path } of exportedStatements(statement)) {
                        const [first] = readSegments(path.segments) ?? [];
                        if (first?.type === "variable") {
                            exported.add(first.name);
                        }
                    }
                }
                if (statement.type !== "keyValue") {
                    continue;
                }
                const segments = readSegments(statement.path.segments);
                const [first] = segments ?? [];
                if (segments === undefined || first === undefined) {
                    continue;
                }
                if (first.type === "variable") {
                    const path = [...outer, first];
                    const key = formatPath(path);
                    if (!declarations.has(key)) {
                        declarations.set(key, { name: first.name, path, isExported: false });
                    }
                }
                visitValue(statement.value, [...outer, ...segments]);
            }
        };

        visitBody(this.#parse(file)?.root.statements ?? [], []);
        return [...declarations.values()].map((declaration) => ({
            ...declaration,
            isExported: declaration.path.length === 1 && exported.has(declaration.name),
        }));
    }

    /** What the directive at an offset is assigned to, such as `$Port`. For an argument, the directive that has it. */
    nameDirective(file: string, offset: number): string | undefined {
        let found: string | undefined;

        const visit = (node: Expression | Statement | { type: "word" }, path: Segment[], name: string): void => {
            if (found !== undefined || node.type === "word") {
                return;
            }
            switch (node.type) {
                case "directive":
                    if (node.start === offset) {
                        found = name;
                        return;
                    }
                    for (const arg of node.args) {
                        visit(arg, path, name || node.name);
                    }
                    return;
                case "keyValue": {
                    const inner = [...path, ...(readSegments(node.path.segments) ?? [])];
                    if (node.value !== null) {
                        visit(node.value, inner, formatPath(inner));
                    }
                    return;
                }
                case "block":
                    for (const statement of node.body) {
                        visit(statement, path, name);
                    }
                    return;
                case "array":
                    for (const item of node.values) {
                        visit(item, path, name);
                    }
                    return;
                case "spread":
                    visit(node.source, path, name);
                    return;
                case "modifier":
                    for (const arg of node.args) {
                        visit(arg, path, name);
                    }
                    return;
                case "resolver":
                    for (const { value } of node.branches) {
                        visit(value, path, name);
                    }
            }
        };

        for (const statement of this.#parse(file)?.root.statements ?? []) {
            visit(statement, [], "");
        }
        return found || undefined;
    }

    // --- Following values

    /** Follows a path through the statements of a block, up to a position in it. */
    #traceBody(position: Position, path: readonly Segment[]): Trace {
        // Variables are looked up before they are followed, which would double the work with every reference.
        const { body, index } = position;
        const key = `${index} ${formatPath(path)}`;
        let traces = this.#traces.get(body);
        if (traces === undefined) {
            traces = new Map();
            this.#traces.set(body, traces);
        }
        let trace = traces.get(key);
        if (trace === undefined) {
            trace = this.#traceStatements(position, path);
            traces.set(key, trace);
        }
        return trace;
    }

    #traceStatements({ body, index: end }: Position, path: readonly Segment[]): Trace {
        this.#countWork();
        const [first] = path;
        if (first === undefined || first.type === "index") {
            return NOTHING;
        }

        let trace: Trace = NOTHING;
        for (const index of candidates(body, first)) {
            const statement = body.statements[index];
            if (index >= end || statement === undefined) {
                break;
            }
            const position = { body, index };
            if (statement.type === "spread") {
                trace = this.#traceSpread(trace, statement, position, path);
            } else if (statement.type === "keyValue") {
                trace = this.#traceAssignment(trace, statement, position, path);
            }
        }
        return trace;
    }

    #traceSpread(
        before: Trace,
        statement: Extract<Statement, { type: "spread" }>,
        position: Position,
        path: readonly Segment[]
    ): Trace {
        const [first] = path;
        if (first?.type !== "key") {
            // Variables are never spread.
            return before;
        }
        const inner = this.#traceValue(statement.source, path, statement, position);
        // It replaces the whole key, also if the new value has no such path in it.
        const isReplaced =
            inner.exists === "yes" ||
            (path.length > 1 && this.#traceValue(statement.source, [first], statement, position).exists === "yes");
        return isReplaced ? replace(before, inner) : addPossible(before, inner);
    }

    #traceAssignment(
        before: Trace,
        statement: Extract<Statement, { type: "keyValue" }>,
        position: Position,
        path: readonly Segment[]
    ): Trace {
        const { segments } = statement.path;
        const match = matchPath(segments, path);
        if (match === "none") {
            return before;
        }
        if (match === "possible") {
            return addPossible(before, this.#single(statement, position));
        }

        // The whole of what is assigned, which `?=` looks at, and not only the part of it that is followed.
        const assigned = path.slice(0, segments.length);
        const existing =
            statement.op !== "?="
                ? "no"
                : segments.length === path.length
                  ? before.exists
                  : this.#traceBody(position, readSegments(segments) ?? assigned).exists;

        if (match === "inside") {
            // It changes a part of the value, so that the earlier steps still count.
            const { steps } = this.#single(statement, position);
            return {
                steps: [...before.steps, ...withStatus(steps, existing)],
                exists: existing === "maybe" && before.exists === "no" ? "maybe" : "yes",
            };
        }

        const value =
            statement.value === null && segments.length < path.length
                ? NOTHING
                : statement.value === null
                  ? this.#single(statement, position)
                  : this.#traceValue(statement.value, path.slice(segments.length), statement, position);
        if (existing === "yes") {
            return { ...before, steps: [...before.steps, ...withStatus(value.steps, existing)] };
        }
        return existing === "maybe" || value.exists === "maybe" ? addPossible(before, value) : replace(before, value);
    }

    /** Follows a path into the value of a statement. An empty path is the value itself. */
    #traceValue(value: Expression, path: readonly Segment[], statement: Statement, position: Position): Trace {
        this.#countWork();
        const [first, ...rest] = path;

        switch (value.type) {
            case "block":
                if (first === undefined) {
                    break;
                }
                return this.#traceBody(atEnd(this.#createBody(position.body.file, value.body, position)), path);
            case "array": {
                if (first?.type !== "index") {
                    return first === undefined ? this.#single(statement, position) : NOTHING;
                }
                const items = value.values.slice(0, first.index + 1);
                const item = items[first.index];
                return item === undefined || items.some(({ type }) => type === "spread")
                    ? this.#single(statement, position)
                    : this.#traceValue(item as Expression, rest, statement, position);
            }
            case "variable":
                return this.#traceVariable(value.segments, path, statement, position);
            case "directive": {
                const target = this.#imports[importKey(position.body.file, value.start)];
                if (value.name === "@import" && first !== undefined) {
                    return target === undefined
                        ? NOTHING
                        : this.#through(this.#traceFile(target, path), statement, position);
                }
                break;
            }
            case "modifier":
            case "resolver":
                if (first !== undefined) {
                    return { ...this.#single(statement, position, "possible"), exists: "maybe" };
                }
                break;
            default:
                if (first !== undefined) {
                    return NOTHING;
                }
        }

        return this.#single(statement, position);
    }

    #traceVariable(
        segments: readonly KeyComponent[],
        path: readonly Segment[],
        statement: Statement,
        position: Position
    ): Trace {
        const variable = readSegments(segments);
        const [name] = variable ?? [];
        if (variable !== undefined && name !== undefined) {
            // The nearest block that declares it, like when it is evaluated.
            for (let scope: Position | undefined = position; scope !== undefined; scope = scope.body.outer) {
                if (this.#traceBody(scope, [name]).exists !== "no") {
                    return this.#through(this.#traceBody(scope, [...variable, ...path]), statement, position);
                }
            }
        }
        return this.#single(statement, position);
    }

    /** Follows a path into an imported file, which has the variables that the file exports. */
    #traceFile(file: string, path: readonly Segment[]): Trace {
        const root = this.#parse(file)?.root;
        const [first] = path;
        if (root === undefined || first?.type !== "variable") {
            return root === undefined ? NOTHING : this.#traceBody(atEnd(root), path);
        }

        let trace: Trace = NOTHING;
        for (const [index, statement] of root.statements.entries()) {
            if (statement.type !== "directive" || statement.name !== "@export") {
                continue;
            }
            const statements = exportedStatements(statement);
            const assigned = statements.filter(({ value }) => value !== null);
            const isStandalone = statements.some(
                ({ value, path: key }) => value === null && matchPath(key.segments, [first]) === "covers"
            );
            const exported = isStandalone
                ? this.#traceBody({ body: root, index }, path)
                : this.#traceBody(atEnd(this.#createBody(file, assigned, { body: root, index })), path);
            trace = exported.exists === "no" ? trace : replace(trace, exported);
        }
        return trace;
    }

    // --- Steps

    #single(statement: Statement, position: Position, status: TraceStep["status"] = "used"): Trace {
        return { steps: [{ ...this.#locate(statement, position), status, through: [] }], exists: "yes" };
    }

    /** Adds the statement that a value was read in. */
    #through(trace: Trace, statement: Statement, position: Position): Trace {
        const location = this.#locate(statement, position);
        return { ...trace, steps: trace.steps.map((step) => ({ ...step, through: [...step.through, location] })) };
    }

    #locate({ start, end }: Statement, { body: { file } }: Position): Location {
        const parsed = this.#parse(file);
        return {
            file,
            row: parsed?.lines.locationAt(start).row ?? 1,
            from: start,
            source: parsed?.source.slice(start, end) ?? "",
        };
    }

    #countWork(): void {
        this.#work += 1;
        if (this.#work > MAX_WORK) {
            throw new TooComplexError();
        }
    }

    // --- Files

    #parse(file: string): ParsedFile | undefined {
        const source = this.#sources.get(file);
        let parsed = this.#files.get(file);
        if (parsed === undefined && source !== undefined) {
            const { tokens } = new Lexer(source, { recover: true }).tokenize();
            const { document } = parseTokens(tokens, source, { recover: true, endPositions: true });
            parsed = { source, root: this.#createBody(file, document.body), lines: new LineIndex(source) };
            this.#files.set(file, parsed);
        }
        return parsed;
    }

    #createBody(file: string, statements: readonly Statement[], outer?: Position): Body {
        const known = this.#bodies.get(statements);
        if (known !== undefined) {
            return known;
        }

        const body: Body = { file, statements, outer, byKey: new Map(), byAnyKey: [] };
        for (const [index, statement] of statements.entries()) {
            const [first] = statement.type === "keyValue" ? statement.path.segments : [];
            const segment = first && readSegment(first);
            if (statement.type === "spread" || (first !== undefined && segment === undefined)) {
                body.byAnyKey.push(index);
            } else if (segment !== undefined && segment.type !== "index") {
                const key = `${segment.type}:${segment.name}`;
                const indexes = body.byKey.get(key);
                if (indexes === undefined) {
                    body.byKey.set(key, [index]);
                } else {
                    indexes.push(index);
                }
            }
        }
        this.#bodies.set(statements, body);
        return body;
    }
}

function atEnd(body: Body): Position {
    return { body, index: body.statements.length };
}

function candidates(body: Body, { type, name }: { type: string; name: string }): number[] {
    const own = body.byKey.get(`${type}:${name}`) ?? [];
    return body.byAnyKey.length === 0 ? own : [...own, ...body.byAnyKey].sort((left, right) => left - right);
}

function exportedStatements({ args }: DirectiveNode): Extract<Statement, { type: "keyValue" }>[] {
    const [block] = args;
    return block?.type === "block" ? block.body.filter((statement) => statement.type === "keyValue") : [];
}

/** `undefined` if the segment is a string with embedded values, so that its text is not known. */
function readSegment(segment: KeyComponent): Segment | undefined {
    switch (segment.type) {
        case "identifier":
            return { type: "key", name: segment.name };
        case "variableKey":
            return { type: "variable", name: segment.name };
        case "indexKey":
            return { type: "index", index: segment.index };
        case "string": {
            let name = "";
            for (const chunk of segment.chunks) {
                if (chunk.type === "textChunk") {
                    name += chunk.text;
                } else if (chunk.type === "escapeSequenceChunk") {
                    name += chunk.value;
                } else {
                    return undefined;
                }
            }
            return { type: "key", name };
        }
        default:
            return undefined;
    }
}

function readSegments(segments: readonly KeyComponent[]): Segment[] | undefined {
    const path = segments.map(readSegment);
    return path.every((segment) => segment !== undefined) ? path : undefined;
}

/**
 * How the path of an assignment relates to the one that is followed: `covers` if it is the same or around it, and
 * `inside` if it is a part of it.
 */
function matchPath(
    segments: readonly KeyComponent[],
    path: readonly Segment[]
): "covers" | "inside" | "possible" | "none" {
    let isPossible = false;
    for (const [position, target] of path.entries()) {
        const component = segments[position];
        if (component === undefined) {
            break;
        }
        const segment = readSegment(component);
        if (segment === undefined) {
            isPossible = true;
        } else if (segment.type === "index" && target.type === "index") {
            // A negative index counts from the end of an array, and its length is not known.
            isPossible ||= segment.index < 0;
            if (segment.index >= 0 && segment.index !== target.index) {
                return "none";
            }
        } else if (segment.type === "index" || target.type === "index") {
            return "none";
        } else if (segment.type !== target.type || segment.name !== target.name) {
            return "none";
        }
    }
    if (isPossible) {
        return "possible";
    }
    return segments.length > path.length ? "inside" : "covers";
}

function replace(before: Trace, after: Trace): Trace {
    const replaced = before.steps.map((step): TraceStep => {
        return step.status === "used" || step.status === "possible" ? { ...step, status: "replaced" } : step;
    });
    return { steps: [...replaced, ...after.steps], exists: after.exists };
}

function addPossible(before: Trace, after: Trace): Trace {
    return after.exists === "no"
        ? before
        : {
              steps: [...before.steps, ...withStatus(after.steps, "maybe")],
              exists: before.exists === "yes" ? "yes" : "maybe",
          };
}

/** The status of the steps of a `?=`, by whether there already was a value. */
function withStatus(steps: readonly TraceStep[], existing: Trace["exists"]): TraceStep[] {
    if (existing === "no") {
        return [...steps];
    }
    const status = existing === "yes" ? "skipped" : "possible";
    return steps.map((step) => (step.status === "used" ? { ...step, status } : step));
}

/** A statement to show for a trace. `through` passes on the value of the statements before it. */
export type TracedStatement = { location: Location; status: TraceStep["status"] | "through" };

/**
 * Lists the statements of a trace from where the value was written to where it ended up. Steps next to each other that
 * went through the same statement only have it once, after them.
 */
export function listStatements(steps: readonly TraceStep[]): TracedStatement[] {
    return groupByOutermost(steps).flatMap(({ via, steps: inner }) =>
        via === undefined
            ? inner.map(({ status, through: _through, ...location }) => ({ location, status }))
            : [...listStatements(inner), { location: via, status: "through" as const }]
    );
}

/** How many times a value was changed after it was first set. */
export function countChanges(steps: readonly TraceStep[]): number {
    const applied = groupByOutermost(steps.filter(({ status }) => status !== "skipped"));
    return Math.max(0, applied.reduce((count, { via, steps: { length } }) => count + (via ? 1 : length), 0) - 1);
}

function groupByOutermost(steps: readonly TraceStep[]): { via: Location | undefined; steps: TraceStep[] }[] {
    const groups: { via: Location | undefined; steps: TraceStep[] }[] = [];
    for (const step of steps) {
        const via = step.through.at(-1);
        const inner = { ...step, through: step.through.slice(0, -1) };
        const last = groups.at(-1);
        if (last !== undefined && last.via?.file === via?.file && last.via?.from === via?.from) {
            last.steps.push(inner);
        } else {
            groups.push({ via, steps: [inner] });
        }
    }
    return groups;
}

/**
 * The path of the value on a line of printed output, or an empty one for the output itself. Every entry of a block and
 * of a long array starts on its own line, so the indentation says what a line is part of.
 */
export function findPath(getLine: (index: number) => string, index: number): Segment[] {
    const path: Segment[] = [];
    let current = index;
    let depth = readIndent(getLine(current));

    // The last line of a value is about the same value as its first one.
    if (isEnd(getLine(current))) {
        do {
            current -= 1;
        } while (current > 0 && readIndent(getLine(current)) > depth);
    }

    while (depth > 0) {
        const [, key] = /^\s*("(?:[^"\\]|\\.)*"): /.exec(getLine(current)) ?? [];
        let position = 0;
        for (current -= 1; current > 0 && readIndent(getLine(current)) >= depth; current -= 1) {
            if (readIndent(getLine(current)) === depth && !isEnd(getLine(current))) {
                position += 1;
            }
        }
        path.unshift(
            key === undefined ? { type: "index", index: position } : { type: "key", name: JSON.parse(key) as string }
        );
        depth = readIndent(getLine(current));
    }
    return path;
}

function readIndent(line: string): number {
    return line.search(/\S|$/);
}

function isEnd(line: string): boolean {
    return /^\s*[\]}]/.test(line);
}

/** The opposite of `findPath`: the first line of the value at a path, or `undefined` if the output does not have it. */
export function findLine(
    getLine: (index: number) => string,
    lineCount: number,
    path: readonly Segment[]
): number | undefined {
    let current = 0;
    for (const segment of path) {
        const outer = readIndent(getLine(current));
        const start = current + 1;
        const depth = start < lineCount ? readIndent(getLine(start)) : 0;
        const prefix = segment.type === "index" ? "" : `${JSON.stringify(segment.name)}: `;
        let position = -1;
        let found: number | undefined;
        for (let index = start; found === undefined && index < lineCount; index += 1) {
            const line = getLine(index);
            const indent = readIndent(line);
            if (indent <= outer) {
                return undefined;
            }
            if (indent === depth && !isEnd(line)) {
                position += 1;
                const matches = segment.type === "index" ? position === segment.index : line.startsWith(prefix, indent);
                found = matches ? index : undefined;
            }
        }
        if (found === undefined) {
            return undefined;
        }
        current = found;
    }
    return current;
}
