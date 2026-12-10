// Messages between the additive-processes page and its simulation worker.
import type { Shock } from '@/lib/additive';

export interface RunRequest {
    type: 'run';
    runId: number;
    shock: Shock;
    k: number;
    reps: number;
    seed: number;
    chunkSize: number;
}

export interface CancelRequest {
    type: 'cancel';
    runId: number;
}

export type ToWorker = RunRequest | CancelRequest;

export type FromWorker =
    | { type: 'chunk'; runId: number; start: number; sums: Float64Array }
    | { type: 'done'; runId: number }
    | { type: 'error'; runId: number; message: string };
