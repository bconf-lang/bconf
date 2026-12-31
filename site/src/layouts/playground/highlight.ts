import { type Extension, RangeSetBuilder, type Text } from "@codemirror/state";
import { Decoration, type DecorationSet, type EditorView, ViewPlugin, type ViewUpdate } from "@codemirror/view";
import { Lexer, type TokenType } from "bconfjs/tooling";

type SyntaxKind = "comment" | "string" | "number" | "operator" | "directive" | "unknown";
type Span = { from: number; to: number; kind: SyntaxKind };

const TOKEN_KINDS: Partial<Record<TokenType, SyntaxKind>> = {
    Comment: "comment",
    Text: "string",
    DoubleQuote: "string",
    TripleQuote: "string",
    SingleQuote: "string",
    TripleSingleQuote: "string",
    EscapeSequence: "operator",
    DollarLeftCurlyBrace: "operator",
    Variable: "operator",
    Integer: "number",
    Float: "number",
    Boolean: "number",
    Null: "number",
    Word: "number",
    Directive: "directive",
};

const MARKS: Record<SyntaxKind, Decoration> = {
    comment: Decoration.mark({ class: "syntax-comment" }),
    string: Decoration.mark({ class: "syntax-string" }),
    number: Decoration.mark({ class: "syntax-number" }),
    operator: Decoration.mark({ class: "syntax-operator" }),
    directive: Decoration.mark({ class: "syntax-directive" }),
    unknown: Decoration.mark({ class: "syntax-unknown" }),
};

function findBconfSpans(source: string): Span[] {
    const { tokens } = new Lexer(source, { recover: true }).tokenize();
    return tokens.flatMap(({ type, offset, literal }) => {
        // Colons between the parts of a type are also words.
        const kind = /^:+$/.test(literal) ? "operator" : TOKEN_KINDS[type];
        return kind === undefined || literal === "" ? [] : [{ from: offset, to: offset + literal.length, kind }];
    });
}

/** Highlights bconf with the lexer of bconfjs, so that it always matches the syntax that is evaluated. */
export function highlightBconf(): Extension {
    let lexed: { text: Text; spans: Span[] } | undefined;

    return highlight((view) => {
        const text = view.state.doc;
        if (lexed?.text !== text) {
            lexed = { text, spans: findBconfSpans(text.toString()) };
        }
        const { from, to } = view.viewport;
        return lexed.spans.filter((span) => span.to > from && span.from < to);
    });
}

const KIND = "(?:any|string|number|int|float|boolean|null|array|block)";
// A comment on a line of its own, a string that is not a key, a variable, the type of a value that is not known, or a
// literal.
const RESULT_TOKENS = new RegExp(
    [
        String.raw`^\/\/.*`,
        String.raw`"(?:[^"\\]|\\.)*"(\??:)?`,
        String.raw`\$[\w-]+`,
        String.raw`(?<![\w"])(?:${KIND}(?: \| ${KIND})+|(?!null)${KIND})(?!\w)`,
        String.raw`(?<![\w"])(?:true|false|null|-?\d[\d.e+-]*)`,
    ].join("|"),
    "gm"
);

function findResultSpans(text: string): Span[] {
    const spans: Span[] = [];
    for (const match of text.matchAll(RESULT_TOKENS)) {
        const [token, colon] = match;
        if (colon === undefined) {
            spans.push({ from: match.index, to: match.index + token.length, kind: resultKind(token) });
        }
    }
    return spans;
}

/** Highlights the results, which are JSON with comments and the names of variables. */
export function highlightResult(): Extension {
    return highlight((view) => {
        const { from, to } = view.viewport;
        return findResultSpans(view.state.sliceDoc(from, to)).map((span) => ({
            ...span,
            from: from + span.from,
            to: from + span.to,
        }));
    });
}

/** Puts highlighted text in an element, for short pieces that need no editor. */
export function showCode(element: HTMLElement, text: string, language: "bconf" | "result"): void {
    const spans = language === "bconf" ? findBconfSpans(text) : findResultSpans(text);
    const nodes: (Node | string)[] = [];
    let end = 0;
    for (const { from, to, kind } of spans) {
        const mark = document.createElement("span");
        mark.className = `syntax-${kind}`;
        mark.textContent = text.slice(from, to);
        nodes.push(text.slice(end, from), mark);
        end = to;
    }
    element.replaceChildren(...nodes, text.slice(end));
}

function resultKind(token: string): SyntaxKind {
    switch (token[0]) {
        case "/":
            return "comment";
        case '"':
            return "string";
        case "$":
            return "operator";
        default:
            return /^(?:true|false|null|[-\d].*)$/.test(token) ? "number" : "unknown";
    }
}

function highlight(getSpans: (view: EditorView) => Span[]): Extension {
    function decorate(view: EditorView): DecorationSet {
        const builder = new RangeSetBuilder<Decoration>();
        for (const { from, to, kind } of getSpans(view)) {
            builder.add(from, to, MARKS[kind]);
        }
        return builder.finish();
    }

    return ViewPlugin.fromClass(
        class {
            decorations: DecorationSet;

            constructor(view: EditorView) {
                this.decorations = decorate(view);
            }

            update({ view, docChanged, viewportChanged }: ViewUpdate): void {
                if (docChanged || viewportChanged) {
                    this.decorations = decorate(view);
                }
            }
        },
        { decorations: (plugin) => plugin.decorations }
    );
}
