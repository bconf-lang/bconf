import type { Analysis, Occurrence, Range, Segment, TypeInfo } from "@bconf/language-service";
import {
    findBuiltinTypeAt,
    findCallAt,
    findCompletionsAt,
    findFunctionAt,
    summarizeType,
    summarizeValue,
    writeEntry,
    writeSignature,
    writeType,
    type Completion,
} from "@bconf/language-service/editor";
import { DocumentAnalyzer, type Documents, type Origin, type Place } from "./documents";

/** Plain data, because the answers come from a worker. */
export type Text = { text: string; isMarkdown: boolean };

export type Suggestion = Pick<Completion, "kind" | "name" | "insert" | "isExpected" | "isDeprecated"> & {
    isRequired: boolean;
    /** Its value, type or signature. */
    detail?: string;
    description?: Text;
};

export type Suggestions = Range & { items: Suggestion[] };

export type Description = {
    range: Range;
    /** The name with its value, or the signature of a function. */
    code: string;
    /** The same in one line. */
    summary: string;
    /** Whether only the evaluation knows its value. */
    isUnknown: boolean;
    /** Whether only the evaluation knows if it exists. */
    isUncertain: boolean;
    text?: Text;
    types: { code: string; description?: string }[];
    origin?: Origin;
    definition?: Place;
};

export type CallHelp = { start: number; code: string; parameter?: Range; text: Text };

export type Question = { file: string } & (
    | { type: "origin"; path: readonly Segment[] }
    | { type: "suggest" | "describe" | "call"; offset: number }
);

export type Answers = {
    origin: Origin;
    suggest: Suggestions | undefined;
    describe: Description | undefined;
    call: CallHelp | undefined;
};

const KNOWN = { isUnknown: false, isUncertain: false };

/** Kept between questions, so that only what changed is analyzed again. */
const analyzer = new DocumentAnalyzer();

export async function answer(documents: Documents, question: Question): Promise<Answers[Question["type"]]> {
    analyzer.update(documents);
    if (question.type === "origin") {
        return analyzer.trace(question.file, question.path);
    }
    const analysis = await analyzer.analyze(question.file);
    if (analysis === undefined) {
        return undefined;
    }
    switch (question.type) {
        case "suggest":
            return suggest(analysis, question.offset);
        case "describe":
            return describe(analysis, question.offset);
        case "call":
            return describeCall(analysis, question.offset);
    }
}

function suggest(analysis: Analysis, offset: number): Suggestions | undefined {
    const completions = findCompletionsAt(analysis, offset);
    const [first] = completions;
    return (
        first && {
            ...first.range,
            items: completions.map((completion) => {
                const { kind, name, insert, isExpected, isDeprecated, isRequired, isBuiltin } = completion;
                const description = completion.signature?.description ?? completion.description;
                return {
                    kind,
                    name,
                    insert,
                    isExpected,
                    isDeprecated,
                    isRequired: isRequired === true,
                    detail: writeDetail(completion),
                    description: description ? { text: description, isMarkdown: isBuiltin } : undefined,
                };
            }),
        }
    );
}

function writeDetail({ kind, name, entry, type, signature }: Completion): string | undefined {
    if (entry !== undefined) {
        return summarizeValue(entry.value);
    }
    if (signature !== undefined) {
        return writeSignature(name, signature).text.slice(name.length);
    }
    return kind === "key" && type !== undefined ? summarizeType(type) : undefined;
}

function describe(analysis: Analysis, offset: number): Description | undefined {
    const found = findFunctionAt(analysis, offset);
    if (found?.signature !== undefined) {
        const { name, signature, isBuiltin, range } = found;
        const code = writeSignature(name, signature).text;
        const text = { text: signature.description, isMarkdown: isBuiltin };
        return { range, code, summary: code, ...KNOWN, text, types: [] };
    }

    const type = findBuiltinTypeAt(analysis, offset);
    if (type !== undefined) {
        const code = `@type ${type.name}`;
        const text = { text: type.description, isMarkdown: true };
        return { range: type.range, code, summary: code, ...KNOWN, text, types: [] };
    }

    const imported = analysis.importAt(offset);
    const occurrence = analysis.occurrenceAt(offset);
    if (occurrence === undefined || occurrence.entry.exists === "no") {
        return imported?.file === undefined || imported.status !== "loaded" || offset < imported.path.from
            ? undefined
            : {
                  range: imported.path,
                  code: `@import ${analysis.source.slice(imported.path.from, imported.path.to)}`,
                  summary: `@import ${analysis.source.slice(imported.path.from, imported.path.to)}`,
                  ...KNOWN,
                  types: [],
                  definition: analyzer.toPlace(imported.file, 0),
              };
    }

    const { value, exists } = occurrence.entry;
    const name = writtenPath(analysis, occurrence);
    const { definition } = occurrence;
    const isUnknown = value.kind === "unknown";
    return {
        range: occurrence.range,
        code: writeEntry(name, occurrence.entry),
        summary: `${name}${isUnknown ? ":" : " ="} ${summarizeValue(value)}`,
        isUnknown,
        isUncertain: exists === "maybe",
        text:
            value.kind === "block" && value.type?.description !== undefined
                ? { text: value.type.description, isMarkdown: false }
                : undefined,
        types: typesFor(analysis, occurrence).map((info) => ({
            code: `@type ${writeType(info)}`,
            description: info.description,
        })),
        origin: analyzer.toOrigin(analysis.trace(occurrence)),
        definition: definition && analyzer.toPlace(definition.file, definition.range.from),
    };
}

function describeCall(analysis: Analysis, offset: number): CallHelp | undefined {
    const call = findCallAt(analysis, offset);
    if (call?.signature === undefined) {
        return undefined;
    }
    const { name, signature, isBuiltin, parameter, range } = call;
    const { text, parameters } = writeSignature(name, signature);
    return {
        start: range.from,
        code: text,
        parameter: parameter === undefined ? undefined : parameters[parameter],
        text: { text: signature.description, isMarkdown: isBuiltin },
    };
}

/** What a name has to match. This is not about the value where the name is only read. */
function typesFor(analysis: Analysis, occurrence: Occurrence): TypeInfo[] {
    const { role } = occurrence;
    const types = role === "read" || role === "export" ? [] : analysis.typesOf(occurrence);
    return [...new Map(types.map((type) => [type.data, type])).values()];
}

/** @returns The path up to the occurrence, as it is written in the document */
function writtenPath(analysis: Analysis, { range }: Occurrence): string {
    const nodes = analysis.nodesAt(range.from);
    const path =
        nodes.findLast(({ type }) => type === "keyPath" || type === "variable") ??
        nodes.findLast(({ type }) => type === "textChunk");
    return analysis.source.slice(path?.start ?? range.from, range.to);
}
