import type { EvaluationRequest, EvaluationResult, RemoteResponse } from "./engine";

export type MessageToWorker =
    | { type: "run"; request: EvaluationRequest }
    | { type: "remote"; id: number; response: RemoteResponse };

export type MessageFromWorker =
    | { type: "started" }
    | { type: "remote"; id: number; url: string; from: string }
    | { type: "done"; result: EvaluationResult };
