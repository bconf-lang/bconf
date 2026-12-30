import {
    autocompletion,
    closeBrackets,
    closeBracketsKeymap,
    completionKeymap,
    type Completion,
    type CompletionContext,
    type CompletionResult,
} from "@codemirror/autocomplete";
import { Prec, StateEffect, StateField, type Extension } from "@codemirror/state";
import {
    EditorView,
    hoverTooltip,
    keymap,
    showTooltip,
    ViewPlugin,
    type Tooltip,
    type ViewUpdate,
} from "@codemirror/view";
import type { CallHelp, Description, Suggestion, Suggestions } from "./language";

const DELAY_MS = 120;
/** The name that is being written, which can be filtered without asking again. */
const NAME = /^[$@]?[\p{L}\p{N}_-]*$/u;

export type Assistant = {
    suggest: (offset: number) => Promise<Suggestions | undefined>;
    describe: (offset: number) => Promise<Description | undefined>;
    call: (offset: number) => Promise<CallHelp | undefined>;
    renderDescription: (description: Description) => HTMLElement;
    renderCall: (call: CallHelp) => HTMLElement;
    renderSuggestion: (suggestion: Suggestion) => HTMLElement | null;
    requiredLabel: string;
    /** Called with what is at the cursor. */
    onCursor: (offset: number) => void;
    onOpenDefinition: (offset: number) => void;
    onOpenDetails: () => boolean;
};

export function assist(assistant: Assistant): Extension {
    return [
        autocompletion({
            override: [(context) => complete(context, assistant)],
            icons: false,
            addToOptions: [
                {
                    position: 60,
                    render: ({ type }) => {
                        if (type?.includes("required") !== true) {
                            return null;
                        }
                        const label = document.createElement("span");
                        label.className = "playground-required";
                        label.textContent = assistant.requiredLabel;
                        return label;
                    },
                },
            ],
            optionClass: ({ type }) => type ?? "",
        }),
        hoverTooltip(async (_view, offset) => {
            const description = await assistant.describe(offset);
            return description === undefined || offset > description.range.to
                ? null
                : {
                      pos: description.range.from,
                      end: description.range.to,
                      create: () => ({ dom: assistant.renderDescription(description) }),
                  };
        }),
        closeBrackets(),
        callHelp(assistant),
        watchCursor(assistant),
        Prec.high(
            keymap.of([
                ...closeBracketsKeymap,
                ...completionKeymap,
                { key: "Alt-Enter", run: () => assistant.onOpenDetails() },
            ])
        ),
        EditorView.domEventHandlers({
            mousedown: (event, view) => {
                const offset = view.posAtCoords({ x: event.clientX, y: event.clientY });
                if (event.button !== 0 || !(event.ctrlKey || event.metaKey) || offset === null) {
                    return false;
                }
                event.preventDefault();
                assistant.onOpenDefinition(offset);
                return true;
            },
        }),
    ];
}

async function complete(context: CompletionContext, assistant: Assistant): Promise<CompletionResult | null> {
    const { pos, explicit, state } = context;
    const before = state.sliceDoc(state.doc.lineAt(pos).from, pos);
    const isName = /[$@."'\p{L}\p{N}_-]$/u.test(before);
    // After a line break, Enter would accept the first suggestion instead of adding another line.
    if (!explicit && !isName && !/\S[ {[(]$/.test(before)) {
        return null;
    }

    const suggestions = await assistant.suggest(pos);
    const items = suggestions?.items.filter(({ isExpected }) => explicit || isName || isExpected) ?? [];
    if (suggestions === undefined || items.length === 0) {
        return null;
    }
    return { from: suggestions.from, validFor: NAME, options: items.map((item) => toOption(item, assistant)) };
}

function toOption(item: Suggestion, assistant: Assistant): Completion {
    const { kind, name, insert, detail, isExpected, isRequired, isDeprecated, description } = item;
    const isCall = kind === "modifier";
    return {
        // This is compared with what was written, which can have quotes.
        label: insert,
        displayLabel: name,
        detail,
        type: [kind, isRequired && "required", isDeprecated && "deprecated"].filter(Boolean).join(" "),
        boost: isRequired ? 99 : isExpected ? 50 : 0,
        info: description && (() => assistant.renderSuggestion(item)),
        apply: isCall
            ? (view, _completion, from, to) => {
                  const hasArguments = view.state.sliceDoc(to, to + 1) === "(";
                  view.dispatch({
                      changes: { from, to, insert: hasArguments ? insert : `${insert}()` },
                      selection: { anchor: from + insert.length + 1 },
                      userEvent: "input.complete",
                  });
              }
            : insert,
    };
}

/** Shows the signature of the call whose arguments are being written, until the cursor leaves it. */
function callHelp(assistant: Assistant): Extension {
    const setCall = StateEffect.define<CallHelp | undefined>();
    const field = StateField.define<{ call: CallHelp; tooltip: Tooltip } | undefined>({
        create: () => undefined,
        update: (value, transaction) => {
            for (const effect of transaction.effects) {
                if (effect.is(setCall)) {
                    const call = effect.value;
                    return (
                        call && {
                            call,
                            tooltip: {
                                pos: call.start,
                                above: true,
                                create: () => ({ dom: assistant.renderCall(call) }),
                            },
                        }
                    );
                }
            }
            return value;
        },
        provide: (self) => showTooltip.from(self, (value) => value?.tooltip ?? null),
    });
    const plugin = ViewPlugin.fromClass(
        class {
            #timer: ReturnType<typeof setTimeout> | undefined;

            update({ view, docChanged, selectionSet, transactions, startState }: ViewUpdate): void {
                const isOpen = startState.field(field) !== undefined;
                const isWriting = transactions.some((transaction) => transaction.isUserEvent("input"));
                if (!(docChanged && isWriting) && !(isOpen && (docChanged || selectionSet))) {
                    return;
                }
                clearTimeout(this.#timer);
                this.#timer = setTimeout(async () => {
                    const { state } = view;
                    const call = await assistant.call(state.selection.main.head);
                    // The document or the open file can have changed in the meantime.
                    if (view.state === state && (call !== undefined || state.field(field) !== undefined)) {
                        view.dispatch({ effects: setCall.of(call) });
                    }
                }, DELAY_MS);
            }

            destroy(): void {
                clearTimeout(this.#timer);
            }
        }
    );
    const close = {
        key: "Escape",
        run: (view: EditorView) => {
            if (view.state.field(field) === undefined) {
                return false;
            }
            view.dispatch({ effects: setCall.of(undefined) });
            return true;
        },
    };
    return [field, plugin, keymap.of([close])];
}

function watchCursor({ onCursor }: Assistant): Extension {
    return EditorView.updateListener.of(({ docChanged, selectionSet, state }) => {
        if (docChanged || selectionSet) {
            onCursor(state.selection.main.head);
        }
    });
}
