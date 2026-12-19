export type InlineCodePart = {
    text: string;
    code: boolean;
};

/** Splits text on backticks; the pieces between them are inline code. */
export function parseInlineCode(text: string): InlineCodePart[] {
    return text.split("`").map((part, index) => ({ text: part, code: index % 2 === 1 }));
}
