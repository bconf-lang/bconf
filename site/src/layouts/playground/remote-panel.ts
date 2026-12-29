import type { Messages } from "@lib/locale/messages";
import { format } from "@lib/locale/format";
import { clone, find, shortName } from "./elements";
import type { RemoteImport } from "./engine";
import { showCode } from "./highlight";
import type { Decision, RemoteFiles } from "./remote-files";

export type RemotePanelOptions = {
    remote: RemoteFiles;
    /** Where it asks for permission. */
    cards: HTMLElement;
    /** Where the answers are listed. */
    list: HTMLElement;
    templates: Record<"card" | "item", HTMLTemplateElement>;
    messages: Messages["playground"]["dynamic"];
    /** Called when the document has to be evaluated again. */
    onChange: () => void;
    /** Called when it asks about a file again. */
    onAsk: () => void;
};

/** Asks which remote files can be loaded, and lists the answers so that they can be changed. */
export class RemotePanel {
    readonly #options: RemotePanelOptions;
    #cards = "";

    constructor(options: RemotePanelOptions) {
        this.#options = options;
    }

    /** Returns whether it waits for an answer. */
    show(imports: readonly RemoteImport[]): boolean {
        const { cards, list, remote } = this.#options;
        const waiting = imports.filter(({ url, status }) => status === "blocked" || remote.isAskingAgain(url));

        // The same questions stay as they are, because something can already be selected.
        const key = JSON.stringify(waiting);
        if (key !== this.#cards) {
            this.#cards = key;
            cards.replaceChildren(...waiting.map((item, index) => this.#createCard(item, index)));
        }
        const answered = imports.filter((item) => !waiting.includes(item));
        list.replaceChildren(...answered.map((item) => this.#createItem(item)));
        return waiting.length > 0;
    }

    ask(url: string): void {
        this.#options.remote.askAgain(url);
        this.#options.onAsk();
    }

    #createCard({ url, file, row, line }: RemoteImport, index: number): HTMLElement {
        const { templates, messages, remote, onChange } = this.#options;
        const { host } = new URL(url);
        const card = clone(templates.card);
        find(card, "[data-heading]").textContent = format(messages.remote.heading, { file: shortName(file), host });
        find(card, "[data-url]").textContent = url;
        find(card, "[data-place]").textContent = `${shortName(file)}:${row}`;
        showCode(find(card, "[data-source]"), line, "bconf");
        find(card, "[data-server]").textContent = format(messages.remote.server, { host });

        const form = find<HTMLFormElement>(card, "form");
        const previous = remote.getDecision(url);
        for (const input of form.querySelectorAll("input")) {
            input.name = `scope-${index}`;
            input.checked = input.value === (previous === undefined || previous === "denied" ? "file" : previous);
        }
        form.addEventListener("submit", (event) => {
            event.preventDefault();
            const selected = find<HTMLInputElement>(form, "input:checked");
            remote.decide(url, selected.value as Decision);
            onChange();
        });
        find(card, "[data-deny]").addEventListener("click", () => {
            remote.decide(url, "denied");
            onChange();
        });
        return card;
    }

    #createItem({ url, status, file, row }: RemoteImport): HTMLElement {
        const { templates, messages, remote, onChange } = this.#options;
        const item = clone(templates.item);
        const name = find(item, "[data-name]");
        name.textContent = shortName(url);
        name.title = url;

        const state = find(item, "[data-state]");
        state.textContent = status === "denied" ? messages.remote.denied : messages.remote.failed;
        state.hidden = status === "loaded";
        const decision = remote.getDecision(url);
        const isScoped = status !== "denied" && decision !== undefined && decision !== "denied";
        find(item, "[data-detail]").textContent = isScoped
            ? `${new URL(url).host} · ${messages.remote.scopes[decision]}`
            : format(messages.importedBy, { place: `${shortName(file)}:${row}` });

        const reload = find(item, "[data-reload]");
        reload.hidden = status === "denied";
        reload.ariaLabel = `${reload.textContent.trim()} ${shortName(url)}`;
        reload.addEventListener("click", () => {
            remote.reload(url);
            onChange();
        });
        const change = find(item, "[data-change]");
        change.ariaLabel = `${change.textContent.trim()} ${shortName(url)}`;
        change.addEventListener("click", () => this.ask(url));
        return item;
    }
}
