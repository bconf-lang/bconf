import { describe, expect, it } from "vitest";
import { getMessages } from "../locale/messages";
import { getSpecNotice } from "./notices";
import type { SpecMeta } from "./paths";

const messages = getMessages("en");

function meta(lang: string, version: string, page: string): SpecMeta {
    return { lang, version, page };
}

describe("getSpecNotice", () => {
    it("shows the latest notice on the latest release", () => {
        const specs = [meta("en", "v0.5.2", "spec"), meta("en", "v0.3.0", "spec")];
        expect(getSpecNotice(meta("en", "v0.5.2", "spec"), specs)).toEqual({ message: messages.notices.latest });
    });

    it("links an older release to the same page in the latest version", () => {
        const specs = [
            meta("en", "v0.5.2", "spec"),
            meta("en", "v0.5.2", "builtins"),
            meta("en", "v0.3.0", "builtins"),
        ];

        expect(getSpecNotice(meta("en", "v0.3.0", "builtins"), specs)).toEqual({
            message: messages.notices.outdated,
            link: {
                label: "Read the latest version (v0.5.2)",
                href: "/en/specs/v0.5.2/builtins",
            },
        });
    });

    it("falls back to the latest version's root page when the page does not exist there", () => {
        const specs = [meta("en", "v0.5.2", "spec"), meta("en", "v0.3.0", "types"), meta("en", "v0.3.0", "spec")];

        expect(getSpecNotice(meta("en", "v0.3.0", "types"), specs)).toEqual({
            message: messages.notices.outdated,
            link: {
                label: "Read the latest version (v0.5.2)",
                href: "/en/specs/v0.5.2",
            },
        });
    });

    it("shows the draft notice with a link to the latest release", () => {
        const specs = [meta("en", "draft", "builtins"), meta("en", "v0.5.2", "spec"), meta("en", "v0.5.2", "builtins")];

        expect(getSpecNotice(meta("en", "draft", "builtins"), specs)).toEqual({
            message: messages.notices.draft,
            link: {
                label: "Read the latest version (v0.5.2)",
                href: "/en/specs/v0.5.2/builtins",
            },
        });
    });

    it("falls back to the latest release's root page for a missing draft page", () => {
        const specs = [meta("en", "draft", "types"), meta("en", "v0.5.2", "spec")];

        expect(getSpecNotice(meta("en", "draft", "types"), specs)).toEqual({
            message: messages.notices.draft,
            link: {
                label: "Read the latest version (v0.5.2)",
                href: "/en/specs/v0.5.2",
            },
        });
    });

    it("keeps the language when the latest release has a translation of the root page", () => {
        const specs = [
            meta("fr", "v0.5.2", "spec"),
            meta("fr", "v0.5.2", "builtins"),
            meta("fr", "v0.3.0", "builtins"),
        ];

        expect(getSpecNotice(meta("fr", "v0.3.0", "builtins"), specs)?.link).toEqual({
            label: "Read the latest version (v0.5.2)",
            href: "/fr/specs/v0.5.2/builtins",
        });
    });

    it("links to the default language when the latest release is not translated", () => {
        const specs = [meta("en", "v0.5.2", "spec"), meta("fr", "v0.3.0", "types"), meta("fr", "v0.3.0", "spec")];

        expect(getSpecNotice(meta("fr", "v0.3.0", "types"), specs)?.link).toEqual({
            label: "Read the latest version (v0.5.2)",
            href: "/en/specs/v0.5.2",
        });
    });

    it("has no link when neither the page's language nor the default language has the latest release", () => {
        const specs = [meta("fr", "v0.5.2", "spec"), meta("en", "v0.3.0", "spec")];

        expect(getSpecNotice(meta("en", "v0.3.0", "spec"), specs)).toEqual({ message: messages.notices.outdated });
    });

    it("shows the draft notice without a link when there are no releases", () => {
        const specs = [meta("en", "draft", "spec")];

        expect(getSpecNotice(meta("en", "draft", "spec"), specs)).toEqual({ message: messages.notices.draft });
    });

    it("shows the outdated notice without a link when there are no releases", () => {
        const specs = [meta("en", "draft", "spec")];

        expect(getSpecNotice(meta("en", "v0.3.0", "spec"), specs)).toEqual({ message: messages.notices.outdated });
    });
});
