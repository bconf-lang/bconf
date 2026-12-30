import { Workspace, type Analysis, type Range, type Segment, type Trace } from "@bconf/language-service";
import { countValueChanges, listTraceStatements, type TracedStatement } from "@bconf/language-service/editor";
import { lint } from "@bconf/linter";
import { LineIndex } from "bconfjs/tooling";

/** There are no functions of an application here, so one that is not declared is always wrong. */
const LINT_OPTIONS = { all: "info", "lint.unknown-function": "error" } as const;

/** What a document can read. */
export type Documents = {
    /** The source of every file, by its name, such as `lib/base.bconf`. */
    files: Record<string, string>;
    /** The remote files that are loaded, by the URL that is imported. It can have led to another one. */
    remote: Record<string, { url: string; source: string }>;
};

export type Position = { row: number; column: number; from: number; to: number };

export type Problem = {
    reason: string;
    severity: "error" | "warning" | "info" | "hint";
    /** Whether the evaluation may never get to it, or it is only wrong for what a declaration says. */
    isConditional?: true;
    code?: string;
    /** The name or URL of the file that has the problem. */
    file: string;
    /** Missing for problems that are not about one place in the file. */
    position?: Position;
};

/** A place that can be opened. */
export type Place = { file: string; row: number; from: number };

/** A statement that a value comes from. */
export type OriginStep = Place & { source: string; status: TracedStatement["status"] };

export type Origin = { steps: OriginStep[]; changes: number; isComplete: boolean };

/** Analyzes the files of a playground, which have a name instead of a URL. */
export class DocumentAnalyzer {
    readonly #workspace = new Workspace({
        read: (url) => {
            const file = this.#documents.remote[url];
            // Whether a remote file can be loaded is not known before the document is evaluated.
            const status = isRemote(url) ? "not-allowed" : "not-found";
            return file === undefined ? { status } : { status: "loaded", source: file.source, file: file.url };
        },
    });
    #documents: Documents = { files: {}, remote: {} };
    /** The sources by name or URL. */
    #sources = new Map<string, string>();
    readonly #lines = new Map<string, { source: string; index: LineIndex }>();

    update(documents: Documents): void {
        const before = this.#documents;
        this.#documents = documents;
        for (const name of Object.keys(before.files)) {
            if (!Object.hasOwn(documents.files, name)) {
                this.#workspace.close(toUrl(name));
            }
        }
        for (const [name, source] of Object.entries(documents.files)) {
            this.#workspace.open(toUrl(name), source);
        }
        for (const url of new Set([...Object.keys(before.remote), ...Object.keys(documents.remote)])) {
            const [old, file] = [before.remote[url], documents.remote[url]];
            if (old?.url !== file?.url || old?.source !== file?.source) {
                this.#workspace.refresh(url);
            }
        }
        this.#sources = new Map([
            ...Object.entries(documents.files),
            ...Object.values(documents.remote).map(({ url, source }) => [url, source] as const),
        ]);
    }

    get files(): string[] {
        return [...this.#sources.keys()];
    }

    /** `file` is a name or URL. */
    async analyze(file: string): Promise<Analysis | undefined> {
        return this.#workspace.analyze(toUrl(file));
    }

    /**
     * Every problem that can be found without evaluating anything.
     *
     * @param files All of them if missing, also the ones that nothing imports
     */
    async findProblems(files: readonly string[] = this.files): Promise<Problem[]> {
        const problems: Problem[] = [];
        for (const file of files) {
            // oxlint-disable-next-line no-await-in-loop -- they share what they import
            const analysis = await this.analyze(file);
            if (analysis === undefined) {
                continue;
            }
            for (const { code, severity, isConditional, reason, advice, range } of analysis.problems) {
                // Permission for remote files is asked for in its own place.
                if (code !== "import.not-loaded") {
                    problems.push({
                        code,
                        severity,
                        isConditional,
                        reason: withAdvice(reason, advice),
                        file,
                        position: this.toPosition(file, range),
                    });
                }
            }
            for (const { code, severity, reason, advice, range } of lint(analysis, LINT_OPTIONS)) {
                const position = this.toPosition(file, range);
                problems.push({
                    code: toErrorCode(code, analysis.source[range.from]),
                    severity,
                    reason: withAdvice(reason, advice),
                    file,
                    position,
                });
            }
        }
        return problems;
    }

    async trace(file: string, path: readonly Segment[]): Promise<Origin> {
        const analysis = await this.analyze(file);
        return this.toOrigin(analysis?.trace(path) ?? { steps: [], isComplete: true });
    }

    toOrigin({ steps, isComplete }: Trace): Origin {
        return {
            steps: listTraceStatements(steps).map(({ status, location: { file, range, source } }) => ({
                ...this.toPlace(file, range.from),
                source,
                status,
            })),
            changes: countValueChanges(steps),
            isComplete,
        };
    }

    /** `url` is the URL that the service knows a file by. */
    toPlace(url: string, from: number): Place {
        const file = toName(url);
        return { file, row: this.locate(file, from).row, from };
    }

    locate(file: string, offset: number): { row: number; col: number } {
        const source = this.#sources.get(file) ?? "";
        let lines = this.#lines.get(file);
        if (lines?.source !== source) {
            lines = { source, index: new LineIndex(source) };
            this.#lines.set(file, lines);
        }
        return lines.index.locationAt(offset);
    }

    toPosition(file: string, range: Range): Position {
        const { row, col: column } = this.locate(file, range.from);
        return { row, column, ...range };
    }
}

/** An unknown function gets the code that the evaluation has for it, so that it is not reported twice. */
function toErrorCode(code: string, start: string | undefined): string {
    if (code !== "lint.unknown-function") {
        return code;
    }
    return start === "@" ? "eval.unknown-directive" : "eval.unknown-modifier";
}

function withAdvice(reason: string, advice: string | undefined): string {
    return advice === undefined ? reason : `${reason}. ${advice}`;
}

export function isRemote(file: string): boolean {
    return /^https?:/i.test(file);
}

function toUrl(file: string): string {
    return isRemote(file) ? file : new URL(file, "file:///").href;
}

export function toName(url: string): string {
    return isRemote(url) ? url : decodeURIComponent(new URL(url).pathname.slice(1));
}
