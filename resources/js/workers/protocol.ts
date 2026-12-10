// Messages between a concept page and its simulation worker.
import type { Shock } from '@/lib/examples';

// One draw: noise + scale·(X₁ − μ) + … + scale·(X_k − μ), with X from `shock`.
export interface ProcessParams {
    shock: Shock;
    k: number;
    scale: number;
    noiseSd: number;
}

// One draw: the average of `sampleSize` values from a population given as
// weights on equal-width bins from `lo` to `hi`, minus `center`.
export interface SampleMeanParams {
    lo: number;
    hi: number;
    weights: number[];
    sampleSize: number;
    // Subtracted from each average, so the page's running sums stay small.
    center: number;
}

// 'sample-t' draws the same samples as 'sample-means' and reports each one's
// t statistic, (x̄ − center) / (s / √n): an interval x̄ ± c·s/√n contains
// `center` exactly when |t| ≤ c.
export type DrawSource =
    | ({ kind: 'process' } & ProcessParams)
    | ({ kind: 'sample-means' } & SampleMeanParams)
    | ({ kind: 'sample-t' } & SampleMeanParams);

export interface RunRequest {
    type: 'run';
    runId: number;
    source: DrawSource;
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
