// A small parser for the ABNF files in versions/, tailored to a readable grammar page. It keeps enough of the source
// formatting to render definitions with syntax highlighting, while also producing headings, rule summaries, and
// cross-references between rules.

export const RFC5234_APPENDIX_B_URL = "https://www.rfc-editor.org/rfc/rfc5234#appendix-B.1";

export type AbnfTokenKind =
    | "whitespace"
    | "comment"
    | "string"
    | "prose"
    | "rule-name"
    | "number"
    | "repetition"
    | "operator"
    | "reference"
    | "plain";

export type AbnfTarget = {
    kind: "rule" | "core";
    name: string;
    href: string;
    title: string;
};

export type AbnfToken = {
    kind: AbnfTokenKind;
    text: string;
    target?: AbnfTarget;
};

export type AbnfRule = {
    id: string;
    name: string;
    operator: "=" | "=/";
    tokens: AbnfToken[];
    // A one-line, comment-free rendering of the definition, used for hover previews.
    definition: string;
    // The rules in this file that reference this rule, alphabetically.
    usedBy: string[];
};

export type AbnfSection = {
    id: string;
    title: string;
    rules: AbnfRule[];
};

export type AbnfDocument = {
    // Paragraphs from the leading comment block.
    intro: string[];
    // Rules that appear before the first section header.
    preamble: AbnfRule[];
    sections: AbnfSection[];
    // Every rule in file order.
    rules: AbnfRule[];
};

// RFC 5234 Appendix B.1 core rules. References to these link to the RFC when the file does not define them itself.
const RFC5234_CORE_RULES: Record<string, string> = {
    ALPHA: "%x41-5A / %x61-7A",
    BIT: '"0" / "1"',
    CHAR: "%x01-7F",
    CR: "%x0D",
    CRLF: "CR LF",
    CTL: "%x00-1F / %x7F",
    DIGIT: "%x30-39",
    DQUOTE: "%x22",
    HEXDIG: "%x30-39 / %x41-46",
    HTAB: "%x09",
    LF: "%x0A",
    LWSP: "*(WSP / CRLF WSP)",
    OCTET: "%x00-FF",
    SP: "%x20",
    VCHAR: "%x21-7E",
    WSP: "SP / HTAB",
};

const CORE_RULES_BY_NAME = new Map(
    Object.entries(RFC5234_CORE_RULES).map(([name, definition]) => [name.toLowerCase(), { name, definition }])
);

type RawToken = {
    kind: AbnfTokenKind;
    text: string;
};

type DraftRule = {
    id: string;
    name: string;
    operator: "=" | "=/";
    // One entry per `name =`/`name =/` line, with continuation lines appended to the current entry.
    chunks: string[];
};

type DraftSection = {
    title: string;
    rules: DraftRule[];
};

const RULE_START_PATTERN = /^([A-Za-z][A-Za-z0-9-]*)[ \t]*(=\/|=)[ \t]*(.*)$/;

function isCommentOnlyLine(line: string): boolean {
    return /^[ \t]*;/.test(line);
}

function isBlankLine(line: string): boolean {
    return line.trim() === "";
}

function stripCommentPrefix(line: string): string {
    const content = line.replace(/^[ \t]*/, "");
    if (!content.startsWith(";")) {
        return content;
    }

    const rest = content.slice(1);
    return rest.startsWith(" ") ? rest.slice(1) : rest;
}

function parseIntro(commentLines: string[]): string[] {
    const paragraphs: string[] = [];
    let current: string[] = [];

    const flush = () => {
        if (current.length > 0) {
            paragraphs.push(current.join(" ").trim());
            current = [];
        }
    };

    for (const line of commentLines) {
        const text = stripCommentPrefix(line).trim();
        if (text === "") {
            flush();
        } else {
            current.push(text);
        }
    }
    flush();

    return paragraphs;
}

// Section headers are comment blocks of the shape `;`, `; Title`, `;`.
function getSectionTitle(commentLines: string[]): string | undefined {
    if (commentLines.length !== 3) {
        return undefined;
    }

    const texts = commentLines.map((line) => stripCommentPrefix(line).trim());
    if (texts[0] !== "" || texts[2] !== "") {
        return undefined;
    }

    return texts[1] || undefined;
}

/**
 * Whether a section header (a lone ";", "; Title", a lone ";") starts at this line and is followed by something other
 * than a comment. Stops the intro from swallowing a header that follows it with no blank line between.
 */
function startsSectionHeader(lines: string[], index: number): boolean {
    const next = lines[index + 3];
    return (
        getSectionTitle(lines.slice(index, index + 3)) !== undefined && (next === undefined || !isCommentOnlyLine(next))
    );
}

function isWhitespaceChar(char: string): boolean {
    return char === " " || char === "\t" || char === "\n" || char === "\r";
}

function isDigit(char: string): boolean {
    return char >= "0" && char <= "9";
}

function isLetter(char: string): boolean {
    return (char >= "A" && char <= "Z") || (char >= "a" && char <= "z");
}

function tokenizeDefinition(text: string): RawToken[] {
    const tokens: RawToken[] = [];
    let index = 0;

    const push = (kind: AbnfTokenKind, value: string) => {
        if (value.length === 0) {
            return;
        }

        const previous = tokens.at(-1);
        if (kind === "whitespace" && previous?.kind === "whitespace") {
            previous.text += value;
            return;
        }
        if (kind === "plain" && previous?.kind === "plain") {
            previous.text += value;
            return;
        }

        tokens.push({ kind, text: value });
    };

    while (index < text.length) {
        const char = text.charAt(index);

        if (isWhitespaceChar(char)) {
            const start = index;
            while (index < text.length && isWhitespaceChar(text.charAt(index))) {
                index++;
            }
            push("whitespace", text.slice(start, index));
            continue;
        }

        // Prose values: <free text>. Checked before comments, since the text may contain ";".
        if (char === "<") {
            const start = index;
            index++;
            while (index < text.length && !">\n\r".includes(text.charAt(index))) {
                index++;
            }
            if (text.charAt(index) === ">") {
                index++;
            }
            push("prose", text.slice(start, index));
            continue;
        }

        if (char === ";") {
            const start = index;
            while (index < text.length && text.charAt(index) !== "\n" && text.charAt(index) !== "\r") {
                index++;
            }
            push("comment", text.slice(start, index));
            continue;
        }

        // Quoted strings, including RFC 7405 case-sensitive/case-insensitive strings such as %s"true".
        const nextChar = text.charAt(index + 1);
        const charAfterNext = text.charAt(index + 2);
        const isCaseString =
            char === "%" &&
            (nextChar === "s" || nextChar === "S" || nextChar === "i" || nextChar === "I") &&
            charAfterNext === '"';
        if (char === '"' || isCaseString) {
            const start = index;
            const quoteIndex = isCaseString ? index + 2 : index;
            index = quoteIndex + 1;
            while (index < text.length) {
                const current = text.charAt(index);
                if (current === '"') {
                    index++;
                    break;
                }
                if (current === "\n" || current === "\r") {
                    break;
                }
                index++;
            }
            push("string", text.slice(start, index));
            continue;
        }

        // Numeric values: %x41-5A, %d13, %b0101, %x41.42.
        if (char === "%" && /^[xXdDbB]$/.test(nextChar)) {
            const match = /^%[xXdDbB][0-9A-Fa-f]+(?:-[0-9A-Fa-f]+)?(?:\.[0-9A-Fa-f]+(?:-[0-9A-Fa-f]+)?)*/.exec(
                text.slice(index)
            );
            if (match) {
                push("number", match[0]);
                index += match[0].length;
                continue;
            }
        }

        // Repetitions: 3PERIOD, 1*WSP, *WSP, 3*5foo.
        if (isDigit(char) || char === "*") {
            const match =
                char === "*" ? /^\*[0-9]*/.exec(text.slice(index)) : /^[0-9]+\*[0-9]*|^[0-9]+/.exec(text.slice(index));
            if (match) {
                push("repetition", match[0]);
                index += match[0].length;
                continue;
            }
        }

        if (
            char === "/" ||
            char === "(" ||
            char === ")" ||
            char === "[" ||
            char === "]" ||
            char === "." ||
            char === "="
        ) {
            push("operator", char);
            index++;
            continue;
        }

        if (isLetter(char)) {
            const start = index;
            index++;
            while (index < text.length && /[A-Za-z0-9-]/.test(text.charAt(index))) {
                index++;
            }
            push("reference", text.slice(start, index));
            continue;
        }

        push("plain", char);
        index++;
    }

    return tokens;
}

const COMMENT_GAP = 2;

/**
 * Narrows the gap before trailing comments. The grammar file pads comments so they line up across neighbouring rules,
 * which leaves wide gaps once each rule is shown on its own.
 *
 * Only spaces between code and a trailing comment are removed, and the same number from every such gap in the rule,
 * so comments within a rule keep their exact positions relative to each other; the narrowest gap ends up two spaces
 * wide. Nothing else changes: strings, prose values and comment text are separate tokens and are never touched. A
 * rule is left exactly as written when a gap contains a tab, or when it also has comments on lines of their own,
 * whose alignment with the trailing comments could otherwise break.
 */
function narrowCommentGaps(tokens: AbnfToken[]): void {
    const gaps: AbnfToken[] = [];
    let lineHasCode = false;
    let hasCommentOnlyLine = false;

    tokens.forEach((token, index) => {
        if (token.kind === "comment") {
            const previous = tokens[index - 1];
            if (lineHasCode && previous?.kind === "whitespace") {
                gaps.push(previous);
            } else if (!lineHasCode) {
                hasCommentOnlyLine = true;
            }
        }

        if (token.kind === "whitespace") {
            if (token.text.includes("\n")) {
                lineHasCode = false;
            }
        } else if (token.kind !== "comment") {
            lineHasCode = true;
        }
    });

    if (gaps.length === 0 || gaps.some((gap) => !/^ +$/.test(gap.text))) {
        return;
    }

    const shift = Math.min(...gaps.map((gap) => gap.text.length)) - COMMENT_GAP;
    if (shift <= 0 || hasCommentOnlyLine) {
        return;
    }

    for (const gap of gaps) {
        gap.text = gap.text.slice(shift);
    }
}

function summarizeChunk(tokens: RawToken[]): string {
    return tokens
        .filter((token) => token.kind !== "comment")
        .map((token) => token.text)
        .join("")
        .replace(/\s+/g, " ")
        .trim();
}

function slugifySectionTitle(title: string): string {
    return title
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-+|-+$/g, "");
}

function compareStrings(left: string, right: string): number {
    if (left < right) {
        return -1;
    }
    if (left > right) {
        return 1;
    }
    return 0;
}

export function parseAbnf(source: string): AbnfDocument {
    const lines = source.replace(/\r\n?/g, "\n").split("\n");
    let index = 0;

    while (index < lines.length && isBlankLine(lines[index] ?? "")) {
        index++;
    }

    const introLines: string[] = [];
    if (index < lines.length && isCommentOnlyLine(lines[index] ?? "")) {
        while (index < lines.length && isCommentOnlyLine(lines[index] ?? "") && !startsSectionHeader(lines, index)) {
            introLines.push(lines[index] ?? "");
            index++;
        }
    }
    const intro = parseIntro(introLines);

    const preamble: DraftRule[] = [];
    const draftSections: DraftSection[] = [];
    const draftRules: DraftRule[] = [];
    const rulesByName = new Map<string, DraftRule>();
    let currentSection: DraftSection | undefined;

    while (index < lines.length) {
        const line = lines[index] ?? "";

        if (isBlankLine(line)) {
            index++;
            continue;
        }

        if (isCommentOnlyLine(line)) {
            const block: string[] = [];
            while (index < lines.length && isCommentOnlyLine(lines[index] ?? "")) {
                block.push(lines[index] ?? "");
                index++;
            }

            const title = getSectionTitle(block);
            if (title) {
                currentSection = { title, rules: [] };
                draftSections.push(currentSection);
            }
            continue;
        }

        const ruleMatch = RULE_START_PATTERN.exec(line);
        if (!ruleMatch) {
            // Unknown top-level lines are skipped rather than treated as part of the previous rule.
            index++;
            continue;
        }

        const name = ruleMatch[1] ?? "";
        const operator = ruleMatch[2] === "=/" ? "=/" : "=";
        const definition = ruleMatch[3] ?? "";
        const key = name.toLowerCase();
        const existing = rulesByName.get(key);
        let rule: DraftRule;

        if (existing) {
            rule = existing;
            rule.chunks.push(definition);
        } else {
            rule = { id: name, name, operator, chunks: [definition] };
            rulesByName.set(key, rule);
            draftRules.push(rule);
            if (currentSection) {
                currentSection.rules.push(rule);
            } else {
                preamble.push(rule);
            }
        }

        index++;

        // Continuation lines normally start with whitespace, but this file also has a closing ")" at column 0. An
        // indented comment line continues the rule (ABNF allows it); a comment at column 0 starts a new block.
        while (index < lines.length) {
            const nextLine = lines[index] ?? "";
            if (isBlankLine(nextLine) || nextLine.startsWith(";") || RULE_START_PATTERN.test(nextLine)) {
                break;
            }
            const lastChunk = rule.chunks.length - 1;
            rule.chunks[lastChunk] = `${rule.chunks[lastChunk] ?? ""}\n${nextLine}`;
            index++;
        }
    }

    const rulesByDraft = new Map<DraftRule, AbnfRule>();
    const rules: AbnfRule[] = [];

    for (const draft of draftRules) {
        const tokens: AbnfToken[] = [];
        const chunkSummaries: string[] = [];

        draft.chunks.forEach((chunk, chunkIndex) => {
            const chunkTokens = tokenizeDefinition(chunk);
            chunkSummaries.push(summarizeChunk(chunkTokens));

            // Show each line as the full statement from the grammar file, "name = ..." or "name =/ ...".
            if (chunkIndex > 0) {
                tokens.push({ kind: "whitespace", text: "\n" });
            }
            tokens.push({ kind: "rule-name", text: draft.name });
            tokens.push({ kind: "whitespace", text: " " });
            tokens.push({ kind: "operator", text: chunkIndex === 0 ? draft.operator : "=/" });
            tokens.push({ kind: "whitespace", text: " " });
            tokens.push(...chunkTokens);
        });

        narrowCommentGaps(tokens);

        const summary = chunkSummaries.filter((part) => part !== "").join(" / ");
        const rule: AbnfRule = {
            id: draft.id,
            name: draft.name,
            operator: draft.operator,
            tokens,
            definition: summary || draft.name,
            usedBy: [],
        };

        rules.push(rule);
        rulesByDraft.set(draft, rule);
    }

    const rulesById = new Map(rules.map((rule) => [rule.id.toLowerCase(), rule]));
    const usedBySets = new Map(rules.map((rule) => [rule.id, new Set<string>()]));

    for (const rule of rules) {
        for (const token of rule.tokens) {
            if (token.kind !== "reference") {
                continue;
            }

            const target = rulesById.get(token.text.toLowerCase());
            if (target) {
                token.target = {
                    kind: "rule",
                    name: target.name,
                    href: `#${target.id}`,
                    title: target.definition,
                };
                usedBySets.get(target.id)?.add(rule.id);
                continue;
            }

            const core = CORE_RULES_BY_NAME.get(token.text.toLowerCase());
            if (core) {
                token.target = {
                    kind: "core",
                    name: core.name,
                    href: RFC5234_APPENDIX_B_URL,
                    title: core.definition,
                };
            }
        }
    }

    for (const rule of rules) {
        rule.usedBy = [...(usedBySets.get(rule.id) ?? [])].sort(compareStrings);
    }

    // Rule names and section ids share the page, so keep section slugs out of the rule namespace.
    const usedIds = new Set(rules.map((rule) => rule.id));
    const sections: AbnfSection[] = draftSections.map((section) => {
        const slug = slugifySectionTitle(section.title) || "section";
        const base = `section-${slug}`;
        let id = base;
        let suffix = 1;
        while (usedIds.has(id)) {
            id = `${base}-${suffix}`;
            suffix++;
        }
        usedIds.add(id);

        return {
            id,
            title: section.title,
            rules: section.rules.map((draft) => rulesByDraft.get(draft)).filter((rule): rule is AbnfRule => !!rule),
        };
    });

    return {
        intro,
        preamble: preamble.map((draft) => rulesByDraft.get(draft)).filter((rule): rule is AbnfRule => !!rule),
        sections,
        rules,
    };
}
