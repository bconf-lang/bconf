/** Finds an element that the markup always has. */
export function find<T extends HTMLElement = HTMLElement>(parent: ParentNode, selector: string): T {
    const element = parent.querySelector<T>(selector);
    if (element === null) {
        throw new Error(`The playground has no element for ${selector}`);
    }
    return element;
}

export function clone(template: HTMLTemplateElement): HTMLElement {
    return document.importNode(template.content, true).firstElementChild as HTMLElement;
}

/** A short name for a file, which for a remote one is the last part of its URL. */
export function shortName(file: string): string {
    if (!URL.canParse(file)) {
        return file;
    }
    const { pathname, host } = new URL(file);
    return pathname.split("/").at(-1) || host;
}
