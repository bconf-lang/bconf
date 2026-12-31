import type { Segment } from "@bconf/language-service";

/**
 * The path of the value on a line of printed output, or an empty one for the output itself. Every entry of a block and
 * of a long array starts on its own line, so the indentation says what a line is part of.
 */
export function findPath(getLine: (index: number) => string, index: number): Segment[] {
    if (getLine(index).trim() === "…") {
        // It stands for keys that are not known.
        return [];
    }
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
        const [, key] = /^\s*("(?:[^"\\]|\\.)*")\??: /.exec(getLine(current)) ?? [];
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
        const key = segment.type === "index" ? "" : JSON.stringify(segment.name);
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
                const matches =
                    segment.type === "index"
                        ? position === segment.index
                        : [`${key}: `, `${key}?: `].some((start) => line.startsWith(start, indent));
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
