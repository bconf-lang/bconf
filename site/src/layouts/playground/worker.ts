import { evaluate, type RemoteResponse } from "./engine";
import { answer } from "./language";
import type { MessageFromWorker, MessageToWorker } from "./messages";

// Evaluates documents outside of the page, so that a slow one can be stopped and never freezes it. The page decides
// which remote files can be loaded, and loads them.

const waiting = new Map<number, (response: RemoteResponse) => void>();
let lastId = 0;

function send(message: MessageFromWorker): void {
    self.postMessage(message);
}

function loadRemote(url: string, from: string): Promise<RemoteResponse> {
    lastId += 1;
    const id = lastId;
    return new Promise((resolve) => {
        waiting.set(id, resolve);
        send({ type: "remote", id, url, from });
    });
}

self.addEventListener("message", async ({ data }: MessageEvent<MessageToWorker>) => {
    if (data.type === "remote") {
        waiting.get(data.id)?.(data.response);
        waiting.delete(data.id);
        return;
    }

    send({ type: "started" });
    if (data.type === "ask") {
        send({ type: "answer", id: data.id, answer: await answer(data.documents, data.question) });
        return;
    }
    send({ type: "done", result: await evaluate(data.request, loadRemote) });
});
