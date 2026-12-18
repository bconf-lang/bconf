import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { getAbnfHeadings, parseAbnf, RFC5234_APPENDIX_B_URL, type AbnfDocument } from "./index";

function tokensOf(doc: AbnfDocument, ruleName: string) {
    const rule = doc.rules.find((candidate) => candidate.name === ruleName);
    if (!rule) {
        throw new Error(`No rule named ${ruleName}`);
    }
    return rule.tokens;
}

describe("parseAbnf", () => {
    it("parses rule definitions, alternation, repetitions, strings and comments", () => {
        const source = [
            'foo = bar / "x" / 1*WSP / %x41  ; trailing comment',
            'bar = %s"True" / <free text ; not a comment>',
            "",
        ].join("\n");

        const doc = parseAbnf(source);

        expect(doc.intro).toEqual([]);
        expect(doc.sections).toEqual([]);
        expect(doc.rules.map((rule) => rule.name)).toEqual(["foo", "bar"]);
        expect(doc.rules[0]).toMatchObject({
            id: "foo",
            name: "foo",
            operator: "=",
            definition: 'bar / "x" / 1*WSP / %x41',
        });

        const fooTokens = tokensOf(doc, "foo");
        expect(fooTokens.find((token) => token.kind === "repetition")?.text).toBe("1*");
        expect(fooTokens.find((token) => token.kind === "number")?.text).toBe("%x41");
        expect(fooTokens.find((token) => token.kind === "string")?.text).toBe('"x"');
        expect(fooTokens.find((token) => token.kind === "comment")?.text).toBe("; trailing comment");

        const barTokens = tokensOf(doc, "bar");
        expect(barTokens.filter((token) => token.kind === "string").map((token) => token.text)).toEqual(['%s"True"']);
        expect(barTokens.find((token) => token.kind === "prose")?.text).toBe("<free text ; not a comment>");
        expect(doc.rules[1]?.definition).toBe('%s"True" / <free text ; not a comment>');
    });

    it("merges incremental definitions with =/", () => {
        const source = ["baz = foo", 'baz =/ %x41 / "b" / %s"yes"', ""].join("\n");

        const doc = parseAbnf(source);

        expect(doc.rules).toHaveLength(1);
        expect(doc.rules[0]?.operator).toBe("=");
        expect(doc.rules[0]?.definition).toBe('foo / %x41 / "b" / %s"yes"');
        const operators = tokensOf(doc, "baz")
            .filter((token) => token.kind === "operator")
            .map((token) => token.text);
        expect(operators).toEqual(["=", "=/", "/", "/"]);
    });

    it("parses continuation lines as part of the rule", () => {
        const source = ['foo = ( "a"', '/ "b"', ")", ""].join("\n");

        const doc = parseAbnf(source);

        expect(doc.rules).toHaveLength(1);
        expect(doc.rules[0]?.definition).toBe('( "a" / "b" )');
    });

    it("resolves references between rules and tracks usedBy", () => {
        const source = ["foo = bar / baz", "bar = foo", "baz = bar", ""].join("\n");

        const doc = parseAbnf(source);
        const fooRef = tokensOf(doc, "foo").find((token) => token.kind === "reference" && token.text === "bar");
        expect(fooRef?.target).toEqual({
            kind: "rule",
            name: "bar",
            href: "#bar",
            title: "foo",
        });

        const rule = (name: string) => doc.rules.find((candidate) => candidate.name === name);
        expect(rule("foo")?.usedBy).toEqual(["bar"]);
        expect(rule("bar")?.usedBy).toEqual(["baz", "foo"]);
        expect(rule("baz")?.usedBy).toEqual(["foo"]);
    });

    it("links RFC 5234 core rules to the RFC appendix", () => {
        const source = ["greeting = WSP / lf", ""].join("\n");

        const doc = parseAbnf(source);
        const references = tokensOf(doc, "greeting").filter((token) => token.kind === "reference");

        expect(references).toHaveLength(2);
        expect(references[0]?.target).toEqual({
            kind: "core",
            name: "WSP",
            href: RFC5234_APPENDIX_B_URL,
            title: "SP / HTAB",
        });
        expect(references[1]?.target).toEqual({
            kind: "core",
            name: "LF",
            href: RFC5234_APPENDIX_B_URL,
            title: "%x0A",
        });
    });

    it("parses intro comments and sections", () => {
        const source = [
            "; Intro first line",
            "; second line",
            ";",
            "; Values",
            ";",
            'alpha = "a"',
            "",
            ";",
            "; More Stuff!",
            ";",
            "beta = alpha",
            "",
        ].join("\n");

        const doc = parseAbnf(source);

        expect(doc.intro).toEqual(["Intro first line second line"]);
        expect(doc.preamble).toEqual([]);
        expect(doc.sections.map((section) => ({ id: section.id, title: section.title }))).toEqual([
            { id: "section-values", title: "Values" },
            { id: "section-more-stuff", title: "More Stuff!" },
        ]);
        expect(doc.sections[0]?.rules.map((rule) => rule.name)).toEqual(["alpha"]);
        expect(doc.sections[1]?.rules.map((rule) => rule.name)).toEqual(["beta"]);
        expect(doc.rules.map((rule) => rule.name)).toEqual(["alpha", "beta"]);
    });

    it("keeps rules before the first section in the preamble", () => {
        const source = ["; Intro", "", 'top = "a"', "", ";", "; Section", ";", "child = top", ""].join("\n");

        const doc = parseAbnf(source);

        expect(doc.intro).toEqual(["Intro"]);
        expect(doc.preamble.map((rule) => rule.name)).toEqual(["top"]);
        expect(doc.sections).toHaveLength(1);
        expect(doc.sections[0]?.rules.map((rule) => rule.name)).toEqual(["child"]);
        expect(doc.rules.map((rule) => rule.name)).toEqual(["top", "child"]);
    });

    it("skips unknown top-level lines", () => {
        const source = ["not a rule", 'foo = "x"', ""].join("\n");

        const doc = parseAbnf(source);

        expect(doc.rules.map((rule) => rule.name)).toEqual(["foo"]);
    });
});

describe("getAbnfHeadings", () => {
    it("returns preamble rules, then each section followed by its rules", () => {
        const source = ['top = "a"', "", ";", "; My Section", ";", "child = top", ""].join("\n");

        expect(getAbnfHeadings(source)).toEqual([
            { depth: 3, slug: "top", text: "top" },
            { depth: 2, slug: "section-my-section", text: "My Section" },
            { depth: 3, slug: "child", text: "child" },
        ]);
    });
});

describe("repository grammar files", () => {
    const versionsDir = fileURLToPath(new URL("../../../../versions", import.meta.url));
    const grammars = readdirSync(versionsDir, { withFileTypes: true })
        .filter((entry) => entry.isDirectory() && existsSync(join(versionsDir, entry.name, "bconf.abnf")))
        .map((entry) => ({
            version: entry.name,
            source: readFileSync(join(versionsDir, entry.name, "bconf.abnf"), "utf8"),
        }))
        .sort((a, b) => a.version.localeCompare(b.version));

    // Known typos in the historical grammar files, left untouched here so tests do not edit spec sources:
    // - v0.2.0 and v0.3.0: rule "text-key" references undefined "singleline-strinr".
    // - v0.4.0: rule "value" references undefined "object".
    const knownUndefinedReferences: Record<string, string[]> = {
        "v0.2.0": ["text-key -> singleline-strinr"],
        "v0.3.0": ["text-key -> singleline-strinr"],
        "v0.4.0": ["value -> object"],
    };

    function undefinedReferences(source: string): string[] {
        const doc = parseAbnf(source);
        return doc.rules.flatMap((rule) =>
            rule.tokens
                .filter((token) => token.kind === "reference" && !token.target)
                .map((token) => `${rule.name} -> ${token.text}`)
        );
    }

    it("finds the version grammar files", () => {
        expect(grammars.map((grammar) => grammar.version)).toContain("draft");
        expect(grammars.length).toBeGreaterThan(0);
    });

    for (const grammar of grammars) {
        describe(grammar.version, () => {
            it("parses", () => {
                const doc = parseAbnf(grammar.source);
                expect(doc.rules.length).toBeGreaterThan(0);
            });

            it("links resolved references to a rule or RFC 5234 core rule", () => {
                const doc = parseAbnf(grammar.source);
                for (const rule of doc.rules) {
                    for (const token of rule.tokens) {
                        if (token.kind !== "reference" || !token.target) {
                            continue;
                        }
                        if (token.target.kind === "rule") {
                            expect(token.target.href).toBe(`#${token.target.name}`);
                            expect(doc.rules.some((target) => target.name === token.target?.name)).toBe(true);
                        } else {
                            expect(token.target.kind).toBe("core");
                            expect(token.target.href).toBe(RFC5234_APPENDIX_B_URL);
                        }
                    }
                }
            });

            const known = knownUndefinedReferences[grammar.version];
            if (known) {
                it.fails(`resolves every rule reference (known undefined references: ${known.join(", ")})`, () => {
                    expect(undefinedReferences(grammar.source)).toEqual([]);
                });
            } else {
                it("resolves every rule reference", () => {
                    expect(undefinedReferences(grammar.source)).toEqual([]);
                });
            }
        });
    }
});
