import type { MarkdownHeading } from "astro";
import { parseAbnf } from "./parser";

export { parseAbnf, RFC5234_APPENDIX_B_URL } from "./parser";
export type { AbnfDocument, AbnfRule, AbnfSection, AbnfTarget, AbnfToken, AbnfTokenKind } from "./parser";

// The headings of an ABNF file: one h2 per comment section and one h3 per rule, in file order.
export function getAbnfHeadings(source: string): MarkdownHeading[] {
    const document = parseAbnf(source);
    const headings: MarkdownHeading[] = [];

    for (const rule of document.preamble) {
        headings.push({ depth: 3, slug: rule.id, text: rule.name });
    }

    for (const section of document.sections) {
        headings.push({ depth: 2, slug: section.id, text: section.title });
        for (const rule of section.rules) {
            headings.push({ depth: 3, slug: rule.id, text: rule.name });
        }
    }

    return headings;
}
