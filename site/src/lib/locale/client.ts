/** Reads a message group that a component serialized into `data-messages`. Browser-safe: no site message imports. */
export function readMessages<T>(root: HTMLElement): T {
    return JSON.parse(root.dataset.messages ?? "{}") as T;
}
