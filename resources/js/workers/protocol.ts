// Messages between a concept page and its simulation worker.
import type { Shock } from '@/lib/examples';

// One draw: noise + scale·(X₁ − μ) + … + scale·(X_k − μ), with X from `shock`.
export interface ProcessParams {
    shock: Shock;
    k: number;
    scale: number;
    noiseSd: number;
}

export interface RunRequest extends ProcessParams {
    type: 'run';
    runId: number;
    // Draws start .. n - 1; earlier draws are already on the page.
    start: number;
    n: number;
    seed: number;
    chunkSize: number;
}

export interface CancelRequest {
    type: 'cancel';
    runId: number;
}

export type ToWorker = RunRequest | CancelRequest;

export type FromWorker =
    | { type: 'chunk'; runId: number; start: number; values: Float64Array }
    | { type: 'done'; runId: number }
    | { type: 'error'; runId: number; message: string };
