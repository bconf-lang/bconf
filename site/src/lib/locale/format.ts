/** Replaces `{name}` placeholders in a message with the given values. Unknown placeholders are left as-is. */
export function format(template: string, values: Record<string, string | number>): string {
    return template.replace(/\{(\w+)\}/g, (placeholder, name: string) => {
        const value = values[name];
        return value === undefined ? placeholder : String(value);
    });
}
