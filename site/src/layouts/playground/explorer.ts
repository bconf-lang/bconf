import type { Messages } from "@lib/locale/messages";
import { format } from "@lib/locale/format";
import { clone, find, shortName } from "./elements";
import type { ExplorerGroup, ExplorerItem } from "./engine";
import { showCode } from "./highlight";
import { countChanges, listStatements, type Location, type TraceStep } from "./trace";

/** The start of a long statement is enough to recognize it. */
const MAX_SOURCE_LENGTH = 2000;

export type ExplorerOptions = {
    /** Where the variables or types are shown. */
    list: HTMLElement;
    templates: Record<"group" | "item" | "step", HTMLTemplateElement>;
    messages: Messages["playground"]["dynamic"];
    /** Opens a file where a statement starts. */
    onOpen: (file: string, from: number) => void;
};

/** Shows variables and types as rows that can be opened, and the statements that a value comes from. */
export class Explorer {
    readonly #options: ExplorerOptions;
    /** The rows that are open, so that they stay open when the results change. */
    readonly #open = new Set<string>();
    #shown: readonly ExplorerGroup[] | undefined;

    constructor(options: ExplorerOptions) {
        this.#options = options;
    }

    show(view: "types" | "variables", groups: readonly ExplorerGroup[]): void {
        if (groups === this.#shown) {
            return;
        }
        this.#shown = groups;
        this.#options.list.replaceChildren(...groups.map((group) => this.#createGroup(group, view)));
    }

    /** Forgets which rows are open. */
    reset(): void {
        this.#open.clear();
    }

    createSteps(steps: readonly TraceStep[], file: string): HTMLElement[] {
        const { templates, messages } = this.#options;
        return listStatements(steps).map(({ location, status }) => {
            const step = clone(templates.step);
            step.dataset.status = status;
            this.#showLocation(find(step, "[data-place]"), location, file);
            const { source } = location;
            const isLong = source.length > MAX_SOURCE_LENGTH;
            showCode(find(step, "[data-source]"), isLong ? `${source.slice(0, MAX_SOURCE_LENGTH)}…` : source, "bconf");
            find(step, "[data-note]").textContent = messages.steps[status];
            return step;
        });
    }

    #createGroup({ file, items }: ExplorerGroup, view: string): HTMLElement {
        const group = clone(this.#options.templates.group);
        const heading = find(group, "[data-file]");
        heading.textContent = shortName(file);
        heading.title = file;
        find(group, "ul").replaceChildren(...items.map((item) => this.#createItem(item, file, view)));
        return group;
    }

    #createItem(item: ExplorerItem, file: string, view: string): HTMLElement {
        const { templates, messages } = this.#options;
        const { name, within, kind, value, steps } = item;
        const row = clone(templates.item);
        find(row, "[data-name]").textContent = name;
        find(row, "[data-kind]").textContent = kind;
        find(row, "[data-exported]").hidden = item.isExported !== true;
        const changes = steps === undefined ? 0 : countChanges(steps);
        find(row, "[data-changes]").textContent =
            changes === 0
                ? ""
                : changes === 1
                  ? messages.changedOnce
                  : format(messages.changed, { count: String(changes) });
        find(row, "[data-within]").textContent = within === undefined ? "" : format(messages.within, { path: within });
        find(row, "[data-preview]").textContent = value === undefined || value.includes("\n") ? "" : value;
        this.#showLocation(find(row, "[data-place]"), { ...item, file }, file);

        const details = find<HTMLDetailsElement>(row, "details");
        const key = [view, file, within, name].join("\n");
        const renderBody = (): void => {
            find(row, "[data-written]").hidden = steps === undefined;
            find(row, "[data-steps]").replaceChildren(...this.createSteps(steps ?? [], file));
            const code = find(row, "[data-value]");
            if (value === undefined) {
                code.textContent = kind === "" ? messages.unknownValue : messages.largeValue;
            } else {
                showCode(code, value, "result");
            }
        };
        if (this.#open.has(key)) {
            details.open = true;
            renderBody();
        }
        details.addEventListener("toggle", () => {
            if (details.open && !this.#open.has(key)) {
                this.#open.add(key);
                renderBody();
            } else if (!details.open) {
                this.#open.delete(key);
            }
        });
        return row;
    }

    /** Only names the file if it is not the one that the reader is already looking at. */
    #showLocation(button: HTMLElement, { file, row, from }: Omit<Location, "source">, current: string): void {
        const { messages, onOpen } = this.#options;
        button.textContent =
            file === current ? format(messages.line, { row: String(row) }) : `${shortName(file)}:${row}`;
        button.title = format(messages.openFile, { file, row: String(row) });
        button.addEventListener("click", () => onOpen(file, from));
    }
}
