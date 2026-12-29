import type { AstroIntegration } from "astro";
import { describeUnaccountedFiles } from "../../src/lib/specs/unaccounted.ts";

// Fails the build when a page or resource is not accounted for. The dev server only warns, so a new page can be
// written before it is given a place on the site.
export function checkFiles(): AstroIntegration {
    return {
        name: "check-files",
        hooks: {
            "astro:config:setup": ({ command, logger }) => {
                if (command !== "build" && command !== "dev") {
                    return;
                }

                const message = describeUnaccountedFiles();
                if (!message) {
                    return;
                }

                if (command === "build") {
                    throw new Error(message);
                }
                logger.warn(message);
            },
        },
    };
}
