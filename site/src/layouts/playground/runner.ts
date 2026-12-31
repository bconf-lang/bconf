import type { EvaluationRequest, EvaluationResult, RemoteLoader } from "./engine";
import type { MessageFromWorker, MessageToWorker } from "./messages";

/** How long a document can take. Waiting for remote files does not count. */
export const TIME_LIMIT_MS = 5000;

export type Outcome = { status: "done"; result: EvaluationResult } | { status: "timeout" | "replaced" | "failed" };

type Run = { finish: (outcome: Outcome) => void; pendingFiles: number; timer?: ReturnType<typeof setTimeout> };

/** The part of a worker that the runner uses. */
export type RunnerWorker = Pick<Worker, "postMessage" | "terminate"> & {
    addEventListener(type: "message", listener: (event: MessageEvent<MessageFromWorker>) => void): void;
    addEventListener(type: "error", listener: () => void): void;
};

/** Evaluates one document at a time. A new one replaces the one that is still running. */
export class Runner {
    readonly #createWorker: () => RunnerWorker;
    readonly #loadRemote: RemoteLoader;
    #worker: RunnerWorker | undefined;
    #run: Run | undefined;

    constructor(createWorker: () => RunnerWorker, loadRemote: RemoteLoader) {
        this.#createWorker = createWorker;
        this.#loadRemote = loadRemote;
    }

    run(request: EvaluationRequest): Promise<Outcome> {
        if (this.#run !== undefined) {
            this.#stop({ status: "replaced" });
        }

        this.#worker ??= this.#startWorker();
        const { promise, resolve } = Promise.withResolvers<Outcome>();
        this.#run = { finish: resolve, pendingFiles: 0 };
        this.#post(this.#worker, { type: "run", request });
        return promise;
    }

    #startWorker(): RunnerWorker {
        const worker = this.#createWorker();
        worker.addEventListener("message", ({ data }) => {
            // A worker that was stopped can still have messages on the way.
            if (this.#worker === worker && this.#run !== undefined) {
                void this.#receive(data, worker, this.#run);
            }
        });
        // Its code could not be loaded, or it ran out of memory.
        worker.addEventListener("error", () => {
            if (this.#worker === worker) {
                this.#stop({ status: "failed" });
            }
        });
        return worker;
    }

    async #receive(message: MessageFromWorker, worker: RunnerWorker, run: Run): Promise<void> {
        if (message.type === "started") {
            // Not earlier, because the worker's code may still have to be downloaded.
            this.#startTimer(run);
            return;
        }

        clearTimeout(run.timer);
        if (message.type === "done") {
            this.#run = undefined;
            run.finish({ status: "done", result: message.result });
            return;
        }

        if (message.type === "answer") {
            return;
        }
        run.pendingFiles += 1;
        const response = await this.#loadRemote(message.url, message.from);
        run.pendingFiles -= 1;
        if (this.#run === run) {
            this.#post(worker, { type: "remote", id: message.id, response });
            if (run.pendingFiles === 0) {
                this.#startTimer(run);
            }
        }
    }

    #startTimer(run: Run): void {
        run.timer = setTimeout(() => this.#stop({ status: "timeout" }), TIME_LIMIT_MS);
    }

    #stop(outcome: Outcome): void {
        clearTimeout(this.#run?.timer);
        this.#worker?.terminate();
        this.#worker = undefined;
        this.#run?.finish(outcome);
        this.#run = undefined;
    }

    #post(worker: RunnerWorker, message: MessageToWorker): void {
        worker.postMessage(message);
    }
}
