import type { Messages } from "@lib/locale/messages";
import { format } from "@lib/locale/format";
import { createDisclosure } from "@lib/ui/disclosure";
import { find } from "./elements";
import { encodeProject, MAX_LINK_LENGTH, type Project } from "./project";

export const HASH_PREFIX = "#code=";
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
    let link = "";

    trigger.addEventListener("click", async () => {
        if (disclosure.isOpen()) {
            disclosure.close();
            return;
        }

        const url = new URL(location.href);
        url.hash = HASH_PREFIX + (await encodeProject(getProject()));
        link = url.href;
        const isTooLong = link.length > MAX_LINK_LENGTH;
        find(panel, "[data-link]").hidden = isTooLong;
        find(panel, "[data-too-long]").hidden = !isTooLong;
        const values = { length: link.length.toLocaleString("en"), limit: MAX_LINK_LENGTH.toLocaleString("en") };
        find(panel, "[data-length]").textContent = format(messages.linkLength, values);
        find(panel, "[data-excess]").textContent = format(messages.linkTooLong, values);
        find(panel, "[data-meter]").style.width = `${Math.max(1, (link.length / MAX_LINK_LENGTH) * 100)}%`;
        disclosure.open();
    });

    find(panel, "[data-copy]").addEventListener("click", async () => {
        // Also in the address bar, so that the page can be bookmarked or the link copied by hand.
        history.replaceState(null, "", link);
        try {
            await navigator.clipboard.writeText(link);
            onStatus(messages.linkCopied);
        } catch {
            onStatus(messages.linkInUrl);
        }
        disclosure.close();
    });

    for (const button of panel.querySelectorAll("[data-download]")) {
        button.addEventListener("click", () => {
            const url = URL.createObjectURL(new Blob([JSON.stringify(getProject(), null, 2)]));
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
