import type { Messages } from "@lib/locale/messages";
import type { Explorer } from "./explorer";
import { showCode } from "./highlight";
import type { CallHelp, Description, Text } from "./language";

type Dynamic = Messages["playground"]["dynamic"];

/** Describes a name: its value, what it has to match, and where the value comes from. */
export function renderDescription(
    description: Description,
    file: string,
    messages: Dynamic,
    explorer: Explorer,
    /** Whether the summary is already shown next to it. */
    hasSummary = false
): HTMLElement {
    const { code, summary, text, types, origin, isUnknown, isUncertain } = description;
    const { describe } = messages;
    const notes = [isUnknown ? describe.unknown : "", isUncertain ? describe.uncertain : ""];
    const card = create("div", "playground-card");
    card.append(
        ...(hasSummary && code === summary ? [] : [createCode(code)]),
        ...(text === undefined ? [] : [createText(text)]),
        ...notes.filter((note) => note !== "").map((note) => create("p", "text-muted mt-1", note))
    );
    if (types.length > 0) {
        card.append(create("p", "text-muted text-label mt-2 first:mt-0", describe.hasToMatch));
        for (const type of types) {
            card.append(createCode(type.code));
            if (type.description !== undefined) {
                card.append(create("p", "mt-1", type.description));
            }
        }
    }
    if (origin !== undefined && origin.steps.length > 0) {
        const steps = create(
            "ol",
            "playground-steps border-line mt-2 border-t pt-2 first:mt-0 first:border-t-0 first:pt-0"
        );
        steps.append(...explorer.createSteps(origin.steps, file));
        card.append(steps);
    }
    return card;
}

export function renderCall({ code, parameter, text }: CallHelp): HTMLElement {
    const card = create("div", "playground-card");
    const signature = create("p", "font-mono text-xs");
    if (parameter === undefined) {
        signature.textContent = code;
    } else {
        signature.append(
            code.slice(0, parameter.from),
            create("strong", "", code.slice(parameter.from, parameter.to)),
            code.slice(parameter.to)
        );
    }
    card.append(signature, createText(text));
    return card;
}

/** The descriptions of what bconf has only use Markdown for code. Everything else is text from a document. */
export function createText({ text, isMarkdown }: Text): HTMLElement {
    const paragraph = create("p", "mt-1");
    const parts = isMarkdown ? text.split(/`([^`]+)`/) : [text];
    paragraph.append(...parts.map((part, index) => (index % 2 === 1 ? create("code", "", part) : part)));
    return paragraph;
}

function createCode(code: string): HTMLElement {
    const element = create("pre", "playground-code");
    showCode(element, code, "bconf");
    return element;
}

function create(tag: string, className: string, text?: string): HTMLElement {
    const element = document.createElement(tag);
    element.className = className;
    if (text !== undefined) {
        element.textContent = text;
    }
    return element;
}
