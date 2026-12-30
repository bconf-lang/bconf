import type { Segment, Value as KnownValue } from "@bconf/language-service";
import { writeKinds } from "@bconf/language-service/utils";
import { BlockValue, FloatValue, type Value } from "bconfjs";

/** About how many characters a result can have. A short document can resolve to millions of values. */
export const MAX_OUTPUT_LENGTH = 5_000_000;

const LINE_LENGTH = 60;
const INDENT = "  ";

export class OutputTooLargeError extends Error {}

export type PrintOptions = {
    /** Also prints the variables that blocks declare, which are never part of the output. */
    variables?: boolean;
    maxLength?: number;
};

/**
 * Prints a value as JSON, with two differences: floats keep their decimal point, so that `5.0` is not shown as the
 * integer `5`, and integers of any size keep all of their digits.
 */
export function printValue(value: Value, { variables = false, maxLength }: PrintOptions = {}): string {
    const layout = new Layout(maxLength);

    function print(current: Value, indent: string): string {
        if (Array.isArray(current)) {
            return layout.array(indent, (inner) => current.map((item) => print(item, inner)));
        }
        if (current instanceof BlockValue) {
            return layout.block(indent, (inner) => [
                ...[...((variables && current.variables) || [])].map(
                    ([name, entry]) => `${layout.count(name)}: ${print(entry, inner)}`
                ),
                ...[...current].map(([name, entry]) => `${layout.count(JSON.stringify(name))}: ${print(entry, inner)}`),
            ]);
        }
        return layout.count(printPrimitive(current));
    }

    return print(value, "");
}

/**
 * Prints what is known about a value in the same way. It has its type where only an evaluation could tell what it is, a
 * `?` after a key that may not exist, and `…` in a block that may have more keys.
 */
export function printKnownValue(value: KnownValue, { variables = false, maxLength }: PrintOptions = {}): string {
    const layout = new Layout(maxLength);

    function print(current: KnownValue, indent: string): string {
        switch (current.kind) {
            case "unknown":
                return layout.count(writeKinds(current.kinds));
            case "array": {
                const { length } = current;
                return length === undefined
                    ? layout.count("array")
                    : layout.array(indent, (inner) =>
                          Array.from({ length }, (_, index) => print(current.get(index).value, inner))
                      );
            }
            case "block": {
                const segments: Extract<Segment, { name: string }>[] = [
                    ...(variables ? current.variables() : []).map((name) => ({ type: "variable", name }) as const),
                    ...current.keys().map((name) => ({ type: "key", name }) as const),
                ];
                return layout.block(indent, (inner) => [
                    ...segments.flatMap((segment) => {
                        const { exists, value: entry } = current.get(segment);
                        const name = segment.type === "key" ? JSON.stringify(segment.name) : segment.name;
                        const mark = exists === "maybe" ? "?" : "";
                        return exists === "no" ? [] : [`${layout.count(name)}${mark}: ${print(entry, inner)}`];
                    }),
                    ...(current.isComplete ? [] : ["…"]),
                ]);
            }
            default:
                return layout.count(printPrimitive(current.value));
        }
    }

    return print(value, "");
}

/** Lays out blocks and arrays, and stops when the text gets too long. */
class Layout {
    readonly #maxLength: number;
    #length = 0;

    constructor(maxLength = MAX_OUTPUT_LENGTH) {
        this.#maxLength = maxLength;
    }

    count(text: string): string {
        this.#length += text.length;
        if (this.#length > this.#maxLength) {
            throw new OutputTooLargeError();
        }
        return text;
    }

    array(indent: string, printItems: (indent: string) => string[]): string {
        const items = printItems(indent + INDENT);
        const line = this.count(`[${items.length > LINE_LENGTH ? "" : items.join(", ")}]`);
        const fits = items.length <= LINE_LENGTH && line.length <= LINE_LENGTH && !line.includes("\n");
        return fits ? line : this.#list("[", items, "]", indent);
    }

    block(indent: string, printEntries: (indent: string) => string[]): string {
        const entries = printEntries(indent + INDENT);
        return entries.length === 0 ? this.count("{}") : this.#list("{", entries, "}", indent);
    }

    #list(open: string, items: string[], close: string, indent: string): string {
        const inner = indent + INDENT;
        return `${open}\n${items.map((item) => this.count(inner) + item).join(",\n")}\n${indent}${close}`;
    }
}

function printPrimitive(value: Exclude<Value, BlockValue | Value[]>): string {
    if (value instanceof FloatValue) {
        return printFloat(value.value);
    }
    return typeof value === "string" ? JSON.stringify(value) : String(value);
}

function printFloat(value: number): string {
    const text = Object.is(value, -0) ? "-0" : String(value);
    return /^-?\d+$/.test(text) ? `${text}.0` : text;
}
