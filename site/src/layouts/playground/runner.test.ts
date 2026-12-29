import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { EvaluationResult, RemoteResponse } from "./engine";
import type { MessageFromWorker, MessageToWorker } from "./messages";
import { Runner, TIME_LIMIT_MS, type RunnerWorker } from "./runner";

const request = { files: {}, main: "", env: {}, tree: "" };
const result = { output: "{}" } as EvaluationResult;

class FakeWorker implements RunnerWorker {
    received: MessageToWorker[] = [];
    terminate = vi.fn();
    #listener: ((event: MessageEvent<MessageFromWorker>) => void) | undefined;

    postMessage(message: MessageToWorker): void {
        this.received.push(message);
    }

    fail: () => void = () => undefined;

    addEventListener(type: string, listener: (event: MessageEvent<MessageFromWorker>) => void): void {
        if (type === "message") {
            this.#listener = listener;
        } else {
            this.fail = listener as () => void;
        }
    }

    send(data: MessageFromWorker): void {
        this.#listener?.({ data } as MessageEvent<MessageFromWorker>);
    }
}

describe("Runner", () => {
    let workers: FakeWorker[];
    let respond: (response: RemoteResponse) => void;
    let runner: Runner;

    beforeEach(() => {
        vi.useFakeTimers();
        workers = [];
        runner = new Runner(
            () => {
                const worker = new FakeWorker();
                workers.push(worker);
                return worker;
            },
            () => new Promise((resolve) => (respond = resolve))
        );
    });

    afterEach(() => {
        vi.useRealTimers();
    });

    it("keeps the worker for the next document", async () => {
        for (let count = 0; count < 2; count += 1) {
            const outcome = runner.run(request);
            workers[0]?.send({ type: "started" });
            workers[0]?.send({ type: "done", result });
            expect(await outcome).toEqual({ status: "done", result });
        }
        expect(workers).toHaveLength(1);
    });

    it("stops a document that takes too long, and starts again after it", async () => {
        const outcome = runner.run(request);
        // The time to download the worker does not count.
        await vi.advanceTimersByTimeAsync(TIME_LIMIT_MS * 2);
        expect(workers[0]?.terminate).not.toHaveBeenCalled();

        workers[0]?.send({ type: "started" });
        await vi.advanceTimersByTimeAsync(TIME_LIMIT_MS);
        expect(await outcome).toEqual({ status: "timeout" });
        expect(workers[0]?.terminate).toHaveBeenCalled();

        void runner.run(request);
        expect(workers).toHaveLength(2);
    });

    it("does not count the time that remote files take", async () => {
        const outcome = runner.run(request);
        workers[0]?.send({ type: "started" });
        workers[0]?.send({ type: "remote", id: 1, url: "https://a.test/", from: "app.bconf" });
        await vi.advanceTimersByTimeAsync(TIME_LIMIT_MS * 2);
        expect(workers[0]?.terminate).not.toHaveBeenCalled();

        respond({ status: "blocked" });
        await vi.advanceTimersByTimeAsync(0);
        expect(workers[0]?.received.at(-1)).toEqual({ type: "remote", id: 1, response: { status: "blocked" } });

        await vi.advanceTimersByTimeAsync(TIME_LIMIT_MS);
        expect(await outcome).toEqual({ status: "timeout" });
    });

    it("reports a worker that fails, and starts a new one after it", async () => {
        const outcome = runner.run(request);
        workers[0]?.fail();
        expect(await outcome).toEqual({ status: "failed" });

        void runner.run(request);
        expect(workers).toHaveLength(2);
    });

    it("replaces a document that is still running", async () => {
        const first = runner.run(request);
        const second = runner.run(request);
        expect(await first).toEqual({ status: "replaced" });

        workers[0]?.send({ type: "done", result: { ...result, output: "old" } });
        workers[1]?.send({ type: "done", result });
        expect(await second).toEqual({ status: "done", result });
    });
});
