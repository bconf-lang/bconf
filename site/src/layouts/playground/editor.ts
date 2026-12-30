import { defaultKeymap, history, historyKeymap, indentWithTab, insertNewlineKeepIndent } from "@codemirror/commands";
import { type Diagnostic, lintKeymap, setDiagnostics } from "@codemirror/lint";
import { Compartment, EditorState, type Extension } from "@codemirror/state";
import { drawSelection, EditorView, highlightActiveLine, keymap, lineNumbers } from "@codemirror/view";
import { assist, type Assistant } from "./assist";
import type { Problem } from "./documents";
import { highlightBconf, highlightResult } from "./highlight";

const theme = EditorView.theme({
    "&": { height: "100%", fontSize: "0.875rem", backgroundColor: "var(--code)", color: "var(--fg)" },
    // The pane around the editor shows the focus.
    "&.cm-focused": { outline: "none" },
    ".cm-scroller": { fontFamily: "var(--font-mono)", lineHeight: "1.5rem" },
    ".cm-content": { padding: "0.75rem 0", caretColor: "var(--fg)" },
    ".cm-line": { padding: "0 1rem 0 0.75rem" },
    ".cm-gutters": { border: "0", backgroundColor: "transparent", color: "var(--muted)" },
    ".cm-lineNumbers .cm-gutterElement": { minWidth: "2.75rem", padding: "0 0.25rem 0 0.75rem" },
    ".cm-activeLine": { backgroundColor: "color-mix(in srgb, var(--fg) 5%, transparent)" },
    ".cm-cursor": { borderLeftColor: "var(--fg)" },
    "& .cm-selectionBackground, &.cm-focused > .cm-scroller > .cm-selectionLayer .cm-selectionBackground": {
        backgroundColor: "color-mix(in srgb, var(--fg) 18%, transparent)",
    },
    ".cm-lintRange-error": {
        backgroundImage: "none",
        textDecoration: "underline wavy var(--accent-line) 1px",
        textUnderlineOffset: "3px",
    },
    ".cm-lintRange-warning": {
        backgroundImage: "none",
        textDecoration: "underline wavy var(--syntax-operator) 1px",
        textUnderlineOffset: "3px",
    },
    ".cm-lintRange-info, .cm-lintRange-hint": {
        backgroundImage: "none",
        textDecoration: "underline dotted var(--muted) 2px",
        textUnderlineOffset: "4px",
    },
    ".cm-tooltip.cm-tooltip-autocomplete > ul": {
        fontFamily: "var(--font-mono)",
        fontSize: "0.8125rem",
        minWidth: "16rem",
    },
    ".cm-tooltip.cm-tooltip-autocomplete > ul > li": { display: "flex", gap: "0.5rem", padding: "0.125rem 0.625rem" },
    ".cm-tooltip-autocomplete ul li[aria-selected]": { backgroundColor: "var(--fill-raised)", color: "var(--fg)" },
    ".cm-completionMatchedText": { textDecoration: "none", fontWeight: "700" },
    ".cm-completionDetail": {
        marginLeft: "auto",
        maxWidth: "14rem",
        overflow: "hidden",
        textOverflow: "ellipsis",
        fontStyle: "normal",
        color: "var(--muted)",
    },
    ".cm-tooltip.cm-completionInfo": { padding: "0.375rem 0.625rem", fontSize: "0.8125rem" },
    ".variable .cm-completionLabel": { color: "var(--syntax-operator)" },
    ".directive .cm-completionLabel": { color: "var(--accent-fg)" },
    ".value .cm-completionLabel": { color: "var(--syntax-string)" },
    ".deprecated .cm-completionLabel": { textDecoration: "line-through" },
    ".cm-tooltip": {
        border: "1px solid var(--line)",
        borderRadius: "var(--radius-md)",
        backgroundColor: "var(--raised)",
        color: "var(--fg)",
        boxShadow: "var(--elevation-overlay)",
    },
    ".cm-diagnostic": {
        maxWidth: "26rem",
        padding: "0.375rem 0.625rem",
        borderLeft: "0",
        fontFamily: "var(--font-sans)",
    },
});

export type EditorOptions = {
    parent: HTMLElement;
    /** Called when someone changes the open file. */
    onChange: (source: string) => void;
    assistant: Assistant;
};

export type OpenFile = { key: string; source: string; label: string; readOnly: boolean };

/** One editor for all of the files. Each file keeps its own undo history and selection. */
export class FileEditor {
    readonly #view: EditorView;
    readonly #states = new Map<string, EditorState>();
    readonly #onChange: (source: string) => void;
    readonly #assistant: Assistant;
    #openKey: string | undefined;

    constructor({ parent, onChange, assistant }: EditorOptions) {
        this.#view = new EditorView({ parent });
        this.#onChange = onChange;
        this.#assistant = assistant;
    }

    open({ key, source, label, readOnly }: OpenFile): void {
        if (this.#openKey !== undefined) {
            this.#states.set(this.#openKey, this.#view.state);
        }

        // The content of a file that was not open can have changed, such as a remote file that was reloaded.
        const saved = this.#states.get(key);
        const state = saved?.doc.toString() === source ? saved : this.#createState(source, label, readOnly);
        this.#openKey = key;
        this.#view.setState(state);
    }

    /** Forgets the undo history and selection of every file. */
    reset(): void {
        this.#states.clear();
        this.#openKey = undefined;
    }

    showProblems(problems: readonly Problem[]): void {
        const { length } = this.#view.state.doc;
        const diagnostics = problems.flatMap(({ reason, position, severity }): Diagnostic[] => {
            // The document can have changed since it was evaluated.
            return position === undefined || position.from > length
                ? []
                : [{ from: position.from, to: Math.min(position.to, length), severity, message: reason }];
        });
        this.#view.dispatch(setDiagnostics(this.#view.state, diagnostics));
    }

    select(from: number): void {
        const anchor = Math.min(from, this.#view.state.doc.length);
        this.#view.dispatch({ selection: { anchor }, effects: EditorView.scrollIntoView(anchor, { y: "center" }) });
        this.#view.focus();
    }

    get cursor(): number {
        return this.#view.state.selection.main.head;
    }

    focus(): void {
        this.#view.focus();
    }

    #createState(source: string, label: string, readOnly: boolean): EditorState {
        const extensions: Extension[] = [
            theme,
            lineNumbers(),
            drawSelection(),
            highlightActiveLine(),
            highlightBconf(),
            EditorState.readOnly.of(readOnly),
            EditorState.tabSize.of(4),
            EditorView.contentAttributes.of({ "aria-label": label }),
            history(),
            assist(this.#assistant),
            // Escape and then Tab moves the focus out of the editor.
            keymap.of([
                { key: "Enter", run: insertNewlineKeepIndent },
                indentWithTab,
                ...defaultKeymap,
                ...historyKeymap,
                ...lintKeymap,
            ]),
            EditorView.updateListener.of((update) => {
                if (update.docChanged) {
                    this.#onChange(update.state.doc.toString());
                }
            }),
        ];
        return EditorState.create({ doc: source, extensions });
    }
}

/** Shows a result. It only renders the lines on the screen, so long ones stay fast. */
export class ResultViewer {
    readonly #view: EditorView;
    readonly #activeLine = new Compartment();

    /** `onSelect` is called with the index of the line that someone moves the cursor to. */
    constructor(parent: HTMLElement, label: string, onSelect: (line: number) => void) {
        this.#view = new EditorView({
            parent,
            extensions: [
                theme,
                drawSelection(),
                highlightResult(),
                EditorView.lineWrapping,
                EditorState.readOnly.of(true),
                EditorView.contentAttributes.of({ "aria-label": label }),
                keymap.of(defaultKeymap),
                this.#activeLine.of([]),
                EditorView.updateListener.of(({ state, transactions }) => {
                    const { main } = state.selection;
                    // Selecting text is for copying it.
                    if (main.empty && transactions.some((transaction) => transaction.isUserEvent("select"))) {
                        onSelect(state.doc.lineAt(main.head).number - 1);
                    }
                }),
            ],
        });
    }

    get lineCount(): number {
        return this.#view.state.doc.lines;
    }

    getLine(index: number): string {
        return this.#view.state.doc.line(index + 1).text;
    }

    /** Marks a line and keeps it in view, or removes the mark. */
    mark(line: number | undefined): void {
        if (line === undefined) {
            this.#view.dispatch({ effects: this.#activeLine.reconfigure([]) });
            return;
        }
        const { from, to } = this.#view.state.doc.line(line + 1);
        const { head } = this.#view.state.selection.main;
        this.#view.dispatch({
            selection: head >= from && head <= to ? undefined : { anchor: from },
            effects: [this.#activeLine.reconfigure(highlightActiveLine()), EditorView.scrollIntoView(from)],
        });
    }

    show(text: string): void {
        const { doc } = this.#view.state;
        if (doc.toString() !== text) {
            this.#view.dispatch({ changes: { from: 0, to: doc.length, insert: text } });
        }
    }

    scrollToTop(): void {
        this.#view.scrollDOM.scrollTop = 0;
    }
}
