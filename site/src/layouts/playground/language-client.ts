import type { Documents } from "./documents";
import type { Answers, Question } from "./language";
import type { MessageFromWorker, MessageToWorker } from "./messages";
import { TIME_LIMIT_MS, type RunnerWorker } from "./runner";

/**
 * Asks about documents while they are written. This has its own worker, so that the answers do not wait for a document
 * that is still being evaluated, or are lost when that one is stopped.
 */
export class LanguageClient {
    readonly #createWorker: () => RunnerWorker;
    readonly #waiting = new Map<number, (answer: unknown) => void>();
    #worker: RunnerWorker | undefined;
    #timer: ReturnType<typeof setTimeout> | undefined;
    #lastId = 0;

    constructor(createWorker: () => RunnerWorker) {
        this.#createWorker = createWorker;
    }

    /** Resolves to `undefined` if there is no answer, or finding it takes too long. */
    ask<Q extends Question>(documents: Documents, question: Q): Promise<Answers[Q["type"]] | undefined> {
        this.#worker ??= this.#startWorker();
        this.#lastId += 1;
        const id = this.#lastId;
        const { promise, resolve } = Promise.withResolvers<Answers[Q["type"]] | undefined>();
        this.#waiting.set(id, resolve as (answer: unknown) => void);
        const message: MessageToWorker = { type: "ask", id, documents, question };
        this.#worker.postMessage(message);
        return promise;
    }

    #startWorker(): RunnerWorker {
        const worker = this.#createWorker();
        worker.addEventListener("message", ({ data }: MessageEvent<MessageFromWorker>) => {
            if (this.#worker !== worker) {
                return;
            }
            clearTimeout(this.#timer);
            if (data.type === "started") {
                this.#timer = setTimeout(() => this.#stop(), TIME_LIMIT_MS);
            } else if (data.type === "answer") {
                this.#waiting.get(data.id)?.(data.answer);
                this.#waiting.delete(data.id);
            }
        });
        worker.addEventListener("error", () => {
            if (this.#worker === worker) {
                this.#stop();
            }
        });
        return worker;
    }

    #stop(): void {
        clearTimeout(this.#timer);
        this.#worker?.terminate();
        this.#worker = undefined;
        for (const resolve of this.#waiting.values()) {
            resolve(undefined);
        }
        this.#waiting.clear();
    }
}
