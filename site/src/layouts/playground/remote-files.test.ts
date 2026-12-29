import { describe, expect, it, vi } from "vitest";
import { RemoteFiles } from "./remote-files";

const URL_A = "https://a.test/one.bconf";

function create(respond: () => Response | Promise<Response>) {
    const request = vi.fn<typeof fetch>(async () => respond());
    return { request, files: new RemoteFiles(request) };
}

describe("RemoteFiles", () => {
    it("makes no request before a file is allowed", async () => {
        const { request, files } = create(() => new Response("a = 1"));
        expect(await files.load(URL_A, "app.bconf")).toEqual({ status: "blocked" });
        expect(request).not.toHaveBeenCalled();

        files.decide(URL_A, "file");
        expect(await files.load(URL_A, "app.bconf")).toEqual({ status: "loaded", url: URL_A, source: "a = 1" });
        expect(await files.load("https://a.test/two.bconf", "app.bconf")).toEqual({ status: "blocked" });
        expect(request).toHaveBeenCalledOnce();
    });

    it("allows every file of a server, but no other server", async () => {
        const { files } = create(() => new Response(""));
        files.decide(URL_A, "server");
        expect((await files.load("https://a.test/two.bconf", "app.bconf")).status).toBe("loaded");
        expect((await files.load("https://a.test.evil.test/", "app.bconf")).status).toBe("blocked");
        expect((await files.load("http://a.test/one.bconf", "app.bconf")).status).toBe("blocked");
    });

    it("allows what a file imports, at any depth and from any server", async () => {
        const { files } = create(() => new Response(""));
        files.decide(URL_A, "imports");
        // Not before the file itself is loaded.
        expect((await files.load("https://b.test/", URL_A)).status).toBe("blocked");
        await files.load(URL_A, "app.bconf");
        expect((await files.load("https://b.test/", URL_A)).status).toBe("loaded");
        expect((await files.load("https://c.test/", "https://b.test/")).status).toBe("loaded");
        expect((await files.load("https://b.test/", "app.bconf")).status).toBe("blocked");

        files.decide(URL_A, "file");
        await files.load(URL_A, "app.bconf");
        expect((await files.load("https://b.test/", URL_A)).status).toBe("blocked");
    });

    it("denies a file even if its server is allowed", async () => {
        const { files, request } = create(() => new Response(""));
        files.decide(URL_A, "server");
        files.decide("https://a.test/two.bconf", "denied");
        expect((await files.load("https://a.test/two.bconf", "app.bconf")).status).toBe("denied");
        expect(request).not.toHaveBeenCalled();
    });

    it("asks again when a decision is changed", async () => {
        const { files } = create(() => new Response(""));
        files.decide(URL_A, "server");
        files.askAgain(URL_A);
        expect((await files.load(URL_A, "app.bconf")).status).toBe("blocked");
        files.decide(URL_A, "denied");
        expect((await files.load(URL_A, "app.bconf")).status).toBe("denied");
        expect((await files.load("https://a.test/two.bconf", "app.bconf")).status).toBe("blocked");
    });

    it("requests a file once until it is reloaded, also when it fails", async () => {
        const { request, files } = create(() => new Response("", { status: 404 }));
        files.decide(URL_A, "file");
        expect(await files.load(URL_A, "app.bconf")).toMatchObject({
            status: "failed",
            reason: expect.stringContaining("404"),
        });
        await files.load(URL_A, "app.bconf");
        expect(request).toHaveBeenCalledOnce();

        files.reload(URL_A);
        await files.load(URL_A, "app.bconf");
        expect(request).toHaveBeenCalledTimes(2);
    });

    it.each([
        ["CORS", () => Promise.reject(new TypeError("Failed to fetch"))],
        ["larger than 1 MB", () => new Response("x".repeat(1_000_001))],
        ["not valid UTF-8", () => new Response(new Uint8Array([0xff]))],
        ["too long", () => Promise.reject(new DOMException("", "TimeoutError"))],
    ])("explains a failure: %s", async (reason, respond) => {
        const { files } = create(respond);
        files.decide(URL_A, "file");
        expect(await files.load(URL_A, "app.bconf")).toMatchObject({
            status: "failed",
            reason: expect.stringContaining(reason),
        });
    });
});
