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
export function printValue(
    value: Value,
    { variables = false, maxLength = MAX_OUTPUT_LENGTH }: PrintOptions = {}
): string {
    let length = 0;

    function count(text: string): string {
        length += text.length;
        if (length > maxLength) {
            throw new OutputTooLargeError();
        }
        return text;
    }

    function printList(open: string, items: string[], close: string, indent: string): string {
        const inner = indent + INDENT;
        return `${open}\n${items.map((item) => count(inner) + item).join(",\n")}\n${indent}${close}`;
    }

    function print(current: Value, indent: string): string {
        if (current instanceof FloatValue) {
            return count(printFloat(current.value));
        }
        if (Array.isArray(current)) {
            const items = current.map((item) => print(item, indent + INDENT));
            const line = count(`[${items.length > LINE_LENGTH ? "" : items.join(", ")}]`);
            const fits = items.length <= LINE_LENGTH && line.length <= LINE_LENGTH && !line.includes("\n");
            return fits ? line : printList("[", items, "]", indent);
        }
        if (current instanceof BlockValue) {
            const inner = indent + INDENT;
            const items = [
                ...[...((variables && current.variables) || [])].map(
                    ([name, entry]) => `${count(name)}: ${print(entry, inner)}`
                ),
                ...[...current].map(([name, entry]) => `${count(JSON.stringify(name))}: ${print(entry, inner)}`),
            ];
            return items.length === 0 ? count("{}") : printList("{", items, "}", indent);
        }
        return count(typeof current === "string" ? JSON.stringify(current) : String(current));
    }

    return print(value, "");
}

function printFloat(value: number): string {
    const text = Object.is(value, -0) ? "-0" : String(value);
    return /^-?\d+$/.test(text) ? `${text}.0` : text;
}
