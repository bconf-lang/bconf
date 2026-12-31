import type { Documents } from "./documents";
import type { EvaluationRequest, EvaluationResult, RemoteResponse } from "./engine";
import type { Answers, Question } from "./language";

export type MessageToWorker =
    | { type: "run"; request: EvaluationRequest }
    | { type: "remote"; id: number; response: RemoteResponse }
    | { type: "ask"; id: number; documents: Documents; question: Question };

export type MessageFromWorker =
    | { type: "started" }
    | { type: "remote"; id: number; url: string; from: string }
    | { type: "done"; result: EvaluationResult }
    | { type: "answer"; id: number; answer: Answers[Question["type"]] };
