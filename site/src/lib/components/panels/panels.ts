import { readStorage, writeStorage } from "@lib/utils/storage";

/** What somebody changed. Everything else is like the markup and the styles have it. */
export type PanelState = {
    /** The width of the first pane in percent. */
    split?: number;
    /** The heights of the panels in pixels, by their id. */
    heights: Record<string, number>;
    /** Whether each panel is open. */
    open: Record<string, boolean>;
};

const SPLIT = { default: 50, min: 25, max: 75, step: 2 };
/** The styles have the smallest heights as well. */
const HEIGHT = { min: 84, minBody: 120, step: 16 };

/** Opens or closes a panel, like a click on its heading does. */
export function togglePanel(panel: HTMLElement, isOpen: boolean): void {
    const toggle = panel.querySelector<HTMLElement>("[data-toggle]");
    if (toggle?.ariaExpanded !== String(isOpen)) {
        toggle?.click();
    }
}

/** Lets people resize two panes and the panels in them, and close the panels. The browser keeps this. */
export class PanelGroup {
    readonly #root: HTMLElement;
    readonly #divider: HTMLElement | null;
    readonly #panels: Panel[];
    readonly #storageKey: string;
    #split: number | undefined;

    constructor(root: HTMLElement) {
        this.#root = root;
        this.#storageKey = root.dataset.panels ?? "";
        const state = parsePanelState(readStorage(this.#storageKey));
        this.#split = state.split;
        this.#panels = Array.from(root.querySelectorAll<HTMLElement>("[data-panel]"), (element) => {
            return new Panel(element, state, () => this.#changed());
        });

        this.#divider = root.querySelector<HTMLElement>(":scope > [data-divider]");
        if (this.#divider !== null) {
            makeMovable(this.#divider, {
                onDrag: ({ clientX }) => {
                    const { left, width } = root.getBoundingClientRect();
                    this.#setSplit(((clientX - left) / width) * 100);
                },
                onReset: () => this.#setSplit(undefined),
                onStep: (direction) => this.#setSplit((this.#split ?? SPLIT.default) + direction * SPLIT.step),
            });
        }
        this.#render();
    }

    #setSplit(split: number | undefined): void {
        this.#split = split === undefined ? undefined : clamp(split, SPLIT.min, SPLIT.max);
        this.#changed();
    }

    #changed(): void {
        const state: PanelState = { split: this.#split, heights: {}, open: {} };
        for (const { id, height, isOpen } of this.#panels) {
            state.open[id] = isOpen;
            if (height !== undefined) {
                state.heights[id] = height;
            }
        }
        writeStorage(this.#storageKey, JSON.stringify(state));
        this.#render();
    }

    #render(): void {
        setProperty(this.#root, "--split", this.#split === undefined ? undefined : `${this.#split}%`);
        setRange(this.#divider, this.#split ?? SPLIT.default, SPLIT.min, SPLIT.max);
        for (const panel of this.#panels) {
            panel.render();
        }
        // The height of one panel depends on the others.
        for (const panel of this.#panels) {
            panel.describe();
        }
    }
}

class Panel {
    readonly #element: HTMLElement;
    readonly #toggle: HTMLElement | null;
    readonly #divider: HTMLElement | null;
    readonly #onChange: () => void;
    readonly id: string;
    /** The height that somebody gave it. It keeps it while it is closed. */
    height: number | undefined;
    isOpen: boolean;

    constructor(element: HTMLElement, state: PanelState, onChange: () => void) {
        this.#element = element;
        this.#onChange = onChange;
        this.id = element.dataset.panel ?? "";
        this.height = state.heights[this.id];
        this.isOpen = state.open[this.id] ?? !element.hasAttribute("data-closed");
        this.#toggle = element.querySelector<HTMLElement>("[data-toggle]");
        this.#toggle?.addEventListener("click", () => this.#change({ isOpen: !this.isOpen }));
        this.#divider = element.querySelector<HTMLElement>(":scope > [data-divider]");
        if (this.#divider !== null) {
            makeMovable(this.#divider, {
                onDrag: ({ clientY }) => this.#resize(element.getBoundingClientRect().bottom - clientY),
                onReset: () => this.#change({ isOpen: true, height: undefined }),
                onStep: (direction) => this.#step(direction),
            });
        }
    }

    render(): void {
        this.#element.toggleAttribute("data-closed", !this.isOpen);
        if (this.#toggle !== null) {
            this.#toggle.ariaExpanded = String(this.isOpen);
        }
        setProperty(this.#element, "--height", this.height === undefined ? undefined : `${this.height}px`);
    }

    /** Tells assistive technology how high it is. */
    describe(): void {
        setRange(this.#divider, this.isOpen ? this.#element.offsetHeight : 0, 0, this.#maxHeight);
    }

    #step(direction: 1 | -1): void {
        const current = this.#element.offsetHeight;
        if (!this.isOpen) {
            this.#change({ isOpen: direction > 0 });
        } else if (current > HEIGHT.min) {
            this.#resize(Math.max(current + direction * HEIGHT.step, HEIGHT.min));
        } else {
            // From the smallest height, one more step closes it.
            this.#resize(direction > 0 ? current + HEIGHT.step : 0);
        }
    }

    /** Closes it if it would be a lot smaller than it can be. */
    #resize(height: number): void {
        const isOpen = height >= HEIGHT.min * 0.75;
        this.#change(isOpen ? { isOpen, height: clamp(height, HEIGHT.min, this.#maxHeight) } : { isOpen });
    }

    #change(change: { isOpen: boolean; height?: number | undefined }): void {
        Object.assign(this, change);
        this.#onChange();
    }

    /** It can only take what the body of the pane does not need. */
    get #maxHeight(): number {
        const body = this.#element.parentElement?.querySelector<HTMLElement>(":scope > .panels-body");
        const free = (body?.offsetHeight ?? 0) - HEIGHT.minBody;
        return Math.max(HEIGHT.min, this.#element.offsetHeight + free);
    }
}

/** Reads what was saved, and leaves out what is not valid. */
export function parsePanelState(text: string | null): PanelState {
    let saved: Record<string, unknown> = {};
    try {
        saved = Object(JSON.parse(text ?? "{}"));
    } catch {
        // Something else was saved, so everything is like it is at first.
    }
    const { split } = saved;
    return {
        split: isSize(split) ? clamp(split, SPLIT.min, SPLIT.max) : undefined,
        heights: Object.fromEntries(
            Object.entries(Object(saved.heights)).flatMap(([id, height]) =>
                isSize(height) ? [[id, Math.max(height, HEIGHT.min)]] : []
            )
        ),
        open: Object.fromEntries(
            Object.entries(Object(saved.open)).flatMap(([id, isOpen]) =>
                typeof isOpen === "boolean" ? [[id, isOpen]] : []
            )
        ),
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

function setRange(divider: HTMLElement | null, value: number, min: number, max: number): void {
    if (divider !== null) {
        divider.ariaValueNow = String(Math.round(value));
        divider.ariaValueMin = String(min);
        divider.ariaValueMax = String(Math.round(max));
    }
}

type Movable = {
    onDrag: (event: PointerEvent) => void;
    /** Called for a double click. */
    onReset: () => void;
    /** Called for an arrow key, with 1 to make the part that the line is for larger. */
    onStep: (direction: 1 | -1) => void;
};

function makeMovable(divider: HTMLElement, { onDrag, onReset, onStep }: Movable): void {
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
            onDrag(event);
        }
    });
    divider.addEventListener("lostpointercapture", () => divider.removeAttribute("data-dragging"));
    divider.addEventListener("dblclick", onReset);

    const [more, less] =
        divider.getAttribute("aria-orientation") === "vertical"
            ? ["ArrowRight", "ArrowLeft"]
            : ["ArrowUp", "ArrowDown"];
    divider.addEventListener("keydown", (event) => {
        if (event.key === more || event.key === less) {
            event.preventDefault();
            onStep(event.key === more ? 1 : -1);
        }
    });
}
