import type { Analysis, Import, Range } from "@bconf/language-service";
import type { BlockValue } from "bconfjs";
import { DocumentAnalyzer, toName, type Documents, type Problem } from "./documents";

/** What `Previewer` found about a document that it cannot run. */
export type Preview = {
    /** What is wrong, other than the problems that the analyzer finds in the files as they are written. */
    problems: Problem[];
    /** The functions that are only declared, such as `secret()` or `@deny`. */
    declared: string[];
    /** The variables that `env()` reads and that have no value. */
    unset: string[];
    /** The files that the document consists of, with the document itself first. */
    files: string[];
};

/** A type that `@type` made in a file. */
export type FoundType = { file: string; from: number; type: BlockValue };

type Edit = { range: Range; text: string };

/**
 * Finds out what a document evaluates to as far as this is known without running it, for the ones that use functions
 * which are only declared. The service does not get the values of `env()`. They are written into a copy of the files
 * instead, which only this uses.
 */
export class Previewer {
    /** Has the files as they are written. */
    readonly #original: DocumentAnalyzer;
    readonly #copy = new DocumentAnalyzer();
    readonly #env: Record<string, string>;
    /** What was changed in the copy of each file, in the order of the source. */
    readonly #edits = new Map<string, Edit[]>();

    constructor(original: DocumentAnalyzer, env: Record<string, string>) {
        this.#original = original;
        this.#env = env;
    }

    /** Has to be called after the original analyzer got other documents. */
    async update({ files, remote }: Documents): Promise<void> {
        const copy: Documents = { files: {}, remote: {} };
        for (const [name, source] of Object.entries(files)) {
            // oxlint-disable-next-line no-await-in-loop -- they share what they import
            copy.files[name] = await this.#writeEnv(name, source);
        }
        for (const [key, { url, source }] of Object.entries(remote)) {
            // oxlint-disable-next-line no-await-in-loop -- they share what they import
            copy.remote[key] = { url, source: await this.#writeEnv(url, source) };
        }
        this.#copy.update(copy);
    }

    /** The remote files that the document imports and that are not loaded. */
    async findMissingImports(
        main: string
    ): Promise<{ url: string; file: string; range: Range; isOptional: boolean }[]> {
        const missing = [];
        for (const [file, analysis] of await this.#listFiles(main)) {
            for (const found of analysis.imports) {
                if (found.status === "not-allowed" && found.file !== undefined) {
                    const range = this.#toOriginal(file, found.range);
                    missing.push({ url: found.file, file, range, isOptional: isOptional(analysis, found) });
                }
            }
        }
        return missing;
    }

    async describe(main: string): Promise<Preview> {
        const files = await this.#listFiles(main);
        const [declared, unset] = [new Set<string>(), new Set<string>()];
        const problems: Problem[] = [];
        for (const [file, analysis] of files) {
            for (const { node, isBuiltin, isReached } of analysis.calls) {
                if (isReached === "no") {
                    continue;
                }
                const { type, name, start, args } = node;
                if (isBuiltin) {
                    const variable = type === "modifier" && name === "env" && args[0] && analysis.valueOf(args[0]);
                    if (variable && variable.kind === "string" && !Object.hasOwn(this.#env, variable.value)) {
                        unset.add(variable.value);
                    }
                } else if (isDeclared(analysis, node)) {
                    declared.add(type === "directive" ? name : `${name}()`);
                } else {
                    // The linter also reports it, unless a comment says to ignore it.
                    const range = this.#toOriginal(file, { from: start, to: start + name.length });
                    problems.push({
                        code: `eval.unknown-${type}`,
                        severity: "error",
                        reason: `Unknown ${type} \`${name}\``,
                        file,
                        position: this.#original.toPosition(file, range),
                    });
                }
            }
        }
        for (const problem of await this.#copy.findProblems([...files.keys()])) {
            // What the linter says can be about what only the copy has.
            if (problem.severity === "error" && problem.position !== undefined) {
                const range = this.#toOriginal(problem.file, problem.position);
                problems.push({ ...problem, position: this.#original.toPosition(problem.file, range) });
            }
        }
        return { problems, declared: [...declared], unset: [...unset], files: [...files.keys()] };
    }

    /** What is known about a file. Its offsets are the ones of the copy. */
    analyze(file: string): Promise<Analysis | undefined> {
        return this.#copy.analyze(file);
    }

    /** Lists the types that are not only a part of another one. */
    async findTypes(files: readonly string[]): Promise<FoundType[]> {
        const types: FoundType[] = [];
        for (const file of files) {
            // oxlint-disable-next-line no-await-in-loop -- they are analyzed already
            const analysis = await this.analyze(file);
            for (const { node, isReached } of analysis?.calls ?? []) {
                const value = node.name === "@type" && isReached !== "no" ? analysis?.valueOf(node) : undefined;
                const outer = analysis
                    ?.nodesAt(node.start)
                    .filter((other) => "name" in other && (other.name === "@type" || other.name === "@declare"));
                if (value?.kind === "block" && value.type !== undefined && outer?.length === 1) {
                    const { from } = this.#toOriginal(file, { from: node.start, to: node.start });
                    types.push({ file, from, type: value.type.data });
                }
            }
        }
        return types;
    }

    /** Lists a file and everything that it imports. */
    async #listFiles(main: string): Promise<Map<string, Analysis>> {
        const found = new Map<string, Analysis>();
        const queue = [main];
        for (const file of queue) {
            // oxlint-disable-next-line no-await-in-loop -- the next ones depend on it
            const analysis = found.has(file) ? undefined : await this.analyze(file);
            if (analysis !== undefined) {
                found.set(file, analysis);
                const imports = analysis.imports.filter(({ status }) => status === "loaded");
                queue.push(...imports.flatMap(({ file: url }) => (url === undefined ? [] : [toName(url)])));
            }
        }
        return found;
    }

    /** Replaces each call of `env()` whose variable has a value. */
    async #writeEnv(file: string, source: string): Promise<string> {
        const analysis = await this.#original.analyze(file);
        const edits: Edit[] = [];
        const calls = (analysis?.calls ?? []).filter(({ node }) => node.type === "modifier" && node.name === "env");
        for (const { node } of calls.toSorted((left, right) => left.node.start - right.node.start)) {
            const { start, end, args } = node;
            const name = args[0] && analysis?.valueOf(args[0]);
            // A call in the arguments of another one is gone with it.
            const isInside = start < (edits.at(-1)?.range.to ?? 0);
            if (end !== undefined && !isInside && name?.kind === "string" && Object.hasOwn(this.#env, name.value)) {
                edits.push({ range: { from: start, to: end }, text: writeString(this.#env[name.value] ?? "") });
            }
        }
        this.#edits.set(file, edits);
        let copy = "";
        let end = 0;
        for (const { range, text } of edits) {
            copy += source.slice(end, range.from) + text;
            end = range.to;
        }
        return copy + source.slice(end);
    }

    /** @returns Where a range of the copy is in the file as it is written */
    #toOriginal(file: string, { from, to }: Range): Range {
        const edits = this.#edits.get(file) ?? [];
        const convert = (offset: number, isEnd: boolean): number => {
            let moved = 0;
            for (const { range, text } of edits) {
                const start = range.from + moved;
                if (offset < start || (offset === start && !isEnd)) {
                    break;
                }
                if (offset < start + text.length || (isEnd && offset === start + text.length)) {
                    return isEnd && offset > start ? range.to : range.from;
                }
                moved += text.length - (range.to - range.from);
            }
            return offset - moved;
        };
        return { from: convert(from, false), to: convert(to, from < to) };
    }
}

export function isDeclared(analysis: Analysis, { type, name }: Analysis["calls"][number]["node"]): boolean {
    return analysis.signatureOf(type, type === "directive" ? name.slice(1) : name) !== undefined;
}

function isOptional(analysis: Analysis, { range }: Import): boolean {
    const call = analysis.calls.find(({ node }) => node.name === "@import" && node.start === range.from);
    const options = call?.node.args[1] && analysis.valueOf(call.node.args[1]);
    const value = options?.kind === "block" ? options.get({ type: "key", name: "optional" }).value : undefined;
    return value?.kind === "boolean" && value.value;
}

function writeString(text: string): string {
    return JSON.stringify(text).replaceAll("${", "\\${");
}
