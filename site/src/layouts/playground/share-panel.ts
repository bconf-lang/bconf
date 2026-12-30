import type { Messages } from "@lib/locale/messages";
import { format } from "@lib/locale/format";
import { createDisclosure } from "@lib/ui/disclosure";
import { find } from "./elements";
import {
    DEFAULT_SHARED_ENVIRONMENT,
    encodeProject,
    HASH_PREFIX,
    MAX_LINK_LENGTH,
    SHARED_ENVIRONMENTS,
    toSharedProject,
    type Project,
} from "./project";

const DOWNLOAD_NAME = "playground.json";

export type SharePanelOptions = {
    trigger: HTMLElement;
    panel: HTMLElement;
    messages: Messages["playground"]["dynamic"];
    getProject: () => Project;
    onStatus: (text: string) => void;
};

/** Shares a project as a link, or as a file if it is too long for one. */
export function createSharePanel({ trigger, panel, messages, getProject, onStatus }: SharePanelOptions): void {
    const disclosure = createDisclosure({ trigger, panel, initialFocus: () => panel });
    const environment = find(panel, "[data-environment]");
    // A promise, so that a link for an earlier choice is never copied.
    let link = Promise.resolve("");

    const getSharedProject = (): Project => {
        const chosen = environment.querySelector<HTMLInputElement>("input:checked")?.value;
        const choice = SHARED_ENVIRONMENTS.find((value) => value === chosen) ?? DEFAULT_SHARED_ENVIRONMENT;
        return toSharedProject(getProject(), choice);
    };

    const update = async (): Promise<void> => {
        const next = createLink(getSharedProject());
        link = next;
        const { length } = await next;
        if (link !== next) {
            return;
        }
        const isTooLong = length > MAX_LINK_LENGTH;
        find(panel, "[data-link]").hidden = isTooLong;
        find(panel, "[data-too-long]").hidden = !isTooLong;
        const values = { length: length.toLocaleString("en"), limit: MAX_LINK_LENGTH.toLocaleString("en") };
        find(panel, "[data-length]").textContent = format(messages.linkLength, values);
        find(panel, "[data-excess]").textContent = format(messages.linkTooLong, values);
        find(panel, "[data-meter]").style.width = `${Math.max(1, (length / MAX_LINK_LENGTH) * 100)}%`;
    };

    find(panel, "[data-close]").addEventListener("click", () => disclosure.close());
    environment.addEventListener("change", () => void update());

    trigger.addEventListener("click", async () => {
        if (disclosure.isOpen()) {
            disclosure.close();
            return;
        }
        environment.hidden = getProject().env.length === 0;
        await update();
        disclosure.open();
    });

    find(panel, "[data-copy]").addEventListener("click", async () => {
        const isComplete = JSON.stringify(getSharedProject()) === JSON.stringify(getProject());
        const url = await link;
        if (isComplete) {
            // So that the page can be bookmarked. Any other link would remove the variables when the page is reloaded.
            history.replaceState(null, "", url);
        }
        try {
            await navigator.clipboard.writeText(url);
            onStatus(messages.linkCopied);
        } catch {
            // It can be copied by hand from there.
            history.replaceState(null, "", url);
            onStatus(messages.linkInUrl);
        }
        disclosure.close();
    });

    for (const button of panel.querySelectorAll("[data-download]")) {
        button.addEventListener("click", () => {
            const url = URL.createObjectURL(new Blob([JSON.stringify(getSharedProject(), null, 2)]));
            const anchor = document.createElement("a");
            anchor.href = url;
            anchor.download = DOWNLOAD_NAME;
            anchor.click();
            // Firefox starts the download after this task.
            setTimeout(() => URL.revokeObjectURL(url), 1000);
            disclosure.close();
        });
    }
}

async function createLink(project: Project): Promise<string> {
    const url = new URL(location.href);
    url.hash = HASH_PREFIX + (await encodeProject(project));
    return url.href;
}
