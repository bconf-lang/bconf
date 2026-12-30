import { readStorage, writeStorage } from "@lib/utils/storage";
import { find } from "./elements";

/** A part below a pane. */
export type SectionId = "files" | "problems";

/** What someone changed. Everything else has its default size, which the styles have. */
export type LayoutState = {
    /** The width of the left pane in percent. */
    split?: number;
    /** The heights of the parts in pixels. */
    heights: Partial<Record<SectionId, number>>;
    closed: SectionId[];
};

const STORAGE_KEY = "playground-layout";
const SECTIONS: readonly SectionId[] = ["files", "problems"];
const SPLIT = { min: 25, max: 75, step: 2 };
/** The styles have these limits as well: 5.25rem, and room for the tabs and a few lines above it. */
const HEIGHT = { min: 84, above: 200, step: 16 };

/** Lets people resize the panes and the parts below them, and close those parts. This is kept in the browser. */
export class PaneLayout {
    readonly #panes: HTMLElement;
    readonly #state: LayoutState;

    constructor(panes: HTMLElement) {
        this.#panes = panes;
        this.#state = parseLayout(readStorage(STORAGE_KEY));

        const split = this.#divider("panes");
        makeDraggable(split, ({ clientX }) => {
            const { left, width } = panes.getBoundingClientRect();
            this.#setSplit(((clientX - left) / width) * 100);
        });
        split.addEventListener("dblclick", () => this.#setSplit(undefined));
        onArrow(split, "ArrowRight", "ArrowLeft", (direction) => {
            this.#setSplit((this.#state.split ?? 50) + direction * SPLIT.step);
        });

        for (const id of SECTIONS) {
            const divider = this.#divider(id);
            const section = this.#section(id);
            makeDraggable(divider, ({ clientY }) => {
                this.#setHeight(id, section.getBoundingClientRect().bottom - clientY);
            });
            divider.addEventListener("dblclick", () => {
                delete this.#state.heights[id];
                this.setClosed(id, false);
            });
            onArrow(divider, "ArrowUp", "ArrowDown", (direction) => {
                if (this.#isClosed(id)) {
                    this.setClosed(id, direction < 0);
                    return;
                }
                const height = section.offsetHeight;
                const next = height + direction * HEIGHT.step;
                // From the smallest size, one more step closes it.
                this.#setHeight(id, height > HEIGHT.min ? Math.max(next, HEIGHT.min) : direction < 0 ? 0 : next);
            });
            find(section, "[data-toggle]").addEventListener("click", () => this.setClosed(id, !this.#isClosed(id)));
        }
        this.#render();
    }

    setClosed(id: SectionId, isClosed: boolean): void {
        this.#state.closed = this.#state.closed.filter((other) => other !== id);
        if (isClosed) {
            this.#state.closed.push(id);
        }
        this.#changed();
    }

    #isClosed(id: SectionId): boolean {
        return this.#state.closed.includes(id);
    }

    #setSplit(split: number | undefined): void {
        this.#state.split = split === undefined ? undefined : clamp(split, SPLIT.min, SPLIT.max);
        this.#changed();
    }

    /** Closes the part if it would be a lot smaller than it can be. It keeps its height for when it is opened again. */
    #setHeight(id: SectionId, height: number): void {
        const isClosed = height < HEIGHT.min * 0.75;
        if (!isClosed) {
            this.#state.heights[id] = clamp(height, HEIGHT.min, this.#maxHeight);
        }
        this.setClosed(id, isClosed);
    }

    get #maxHeight(): number {
        return Math.max(HEIGHT.min, this.#panes.clientHeight - HEIGHT.above);
    }

    #changed(): void {
        writeStorage(STORAGE_KEY, JSON.stringify(this.#state));
        this.#render();
    }

    #render(): void {
        const { split, heights } = this.#state;
        setProperty(this.#panes, "--split", split === undefined ? undefined : `${split}%`);
        setRange(this.#divider("panes"), split ?? 50, SPLIT.min, SPLIT.max);
        for (const id of SECTIONS) {
            const section = this.#section(id);
            const isClosed = this.#isClosed(id);
            const height = heights[id];
            section.toggleAttribute("data-closed", isClosed);
            find(section, "[data-toggle]").ariaExpanded = String(!isClosed);
            setProperty(section, "--height", height === undefined ? undefined : `${height}px`);
            setRange(this.#divider(id), isClosed ? 0 : section.offsetHeight, 0, this.#maxHeight);
        }
    }

    #divider(name: "panes" | SectionId): HTMLElement {
        return find(this.#panes, `[data-playground-divider="${name}"]`);
    }

    #section(id: SectionId): HTMLElement {
        return find(this.#panes, `[data-playground-footer="${id}"]`);
    }
}

/** Reads what was saved, and leaves out what is not valid. */
export function parseLayout(text: string | null): LayoutState {
    let saved: Record<string, unknown> = {};
    try {
        saved = Object(JSON.parse(text ?? "{}"));
    } catch {
        // Something else was saved, so everything has its default size.
    }
    const heights = Object(saved.heights) as Record<string, unknown>;
    const { split, closed } = saved;
    return {
        split: isSize(split) ? clamp(split, SPLIT.min, SPLIT.max) : undefined,
        heights: Object.fromEntries(
            SECTIONS.flatMap((id) => {
                const height = heights[id];
                return isSize(height) ? [[id, Math.max(height, HEIGHT.min)]] : [];
            })
        ),
        closed: SECTIONS.filter((id) => Array.isArray(closed) && closed.includes(id)),
    };
}

function isSize(value: unknown): value is number {
    return typeof value === "number" && Number.isFinite(value);
}

function clamp(value: number, min: number, max: number): number {
    return Math.min(Math.max(value, min), max);
}

function setProperty({ style }: HTMLElement, name: string, value: string | undefined): void {
    if (value === undefined) {
        style.removeProperty(name);
    } else {
        style.setProperty(name, value);
    }
}

function setRange(divider: HTMLElement, value: number, min: number, max: number): void {
    divider.ariaValueNow = String(Math.round(value));
    divider.ariaValueMin = String(min);
    divider.ariaValueMax = String(Math.round(max));
}

function makeDraggable(divider: HTMLElement, onMove: (event: PointerEvent) => void): void {
    divider.addEventListener("pointerdown", (event) => {
        if (event.button !== 0) {
            return;
        }
        // Text would be selected otherwise.
        event.preventDefault();
        divider.setPointerCapture(event.pointerId);
        divider.toggleAttribute("data-dragging", true);
    });
    divider.addEventListener("pointermove", (event) => {
        if (divider.hasPointerCapture(event.pointerId)) {
            onMove(event);
        }
    });
    divider.addEventListener("lostpointercapture", () => divider.removeAttribute("data-dragging"));
}

function onArrow(divider: HTMLElement, more: string, less: string, onStep: (direction: 1 | -1) => void): void {
    divider.addEventListener("keydown", (event) => {
        if (event.key === more || event.key === less) {
            event.preventDefault();
            onStep(event.key === more ? 1 : -1);
        }
    });
}
