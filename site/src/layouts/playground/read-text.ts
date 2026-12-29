export class TooLargeError extends Error {}

/** Reads UTF-8 text, and stops as soon as there is more than `maxBytes` of it. Throws if it is not valid UTF-8. */
export async function readText(stream: ReadableStream<Uint8Array>, maxBytes: number): Promise<string> {
    const decoder = new TextDecoder("utf-8", { fatal: true });
    const reader = stream.getReader();
    let size = 0;
    let text = "";

    for (;;) {
        const { done, value } = await reader.read();
        if (done) {
            return text + decoder.decode();
        }
        size += value.byteLength;
        if (size > maxBytes) {
            await reader.cancel().catch(() => undefined);
            throw new TooLargeError();
        }
        text += decoder.decode(value, { stream: true });
    }
}
