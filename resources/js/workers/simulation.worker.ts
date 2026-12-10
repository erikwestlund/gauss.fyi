// Simulates draws in chunks and streams them to the page. A draw is either a
// value of an additive process or the average of a sample from a population.
//
// Each draw depends only on its parameters, its index, and the seed, so chunks
// can be any size and arrive in order without changing the result. A new run, or a
// cancel, stops the previous run at its next chunk boundary.
import { loadStats, type Stats } from '@/lib/stats';
import { toShockKind } from '@/lib/shock-kind';
import type { FromWorker, RunRequest, ToWorker } from './protocol';

// The run allowed to keep posting chunks. A new run replaces it, and a cancel clears it.
let activeRunId: number | undefined;

self.onmessage = (event: MessageEvent<ToWorker>) => {
    const message = event.data;

    if (message.type === 'run') {
        activeRunId = message.runId;
        void run(message);
    } else if (activeRunId === message.runId) {
        activeRunId = undefined;
    }
};

async function run(request: RunRequest): Promise<void> {
    const stats = await loadStats();

    try {
        for (let start = request.start; start < request.n; start += request.chunkSize) {
            if (request.runId !== activeRunId) return;

            const count = Math.min(request.chunkSize, request.n - start);
            const values = simulate(stats, request, start, count);
            post({ type: 'chunk', runId: request.runId, start, values }, [values.buffer]);

            await yieldToMessages();
        }

        post({ type: 'done', runId: request.runId });
    } catch (error) {
        post({ type: 'error', runId: request.runId, message: String(error) });
    }
}

function simulate(wasm: Stats, request: RunRequest, start: number, count: number): Float64Array {
    const { source, seed } = request;

    if (source.kind === 'process') {
        const { shock, k, scale, noiseSd } = source;
        return wasm.simulate_process(toShockKind(shock), k, scale, noiseSd, start, count, seed);
    }

    const { lo, hi, weights, sampleSize, center } = source;
    if (source.kind === 'sample-t') {
        const stats = wasm.simulate_sample_stats(lo, hi, Float64Array.from(weights), sampleSize, start, count, seed);
        const root = Math.sqrt(sampleSize);
        return Float64Array.from({ length: count }, (_, i) => ((stats[i] - center) * root) / stats[count + i]);
    }

    const means = wasm.simulate_sample_means(lo, hi, Float64Array.from(weights), sampleSize, start, count, seed);
    for (let i = 0; i < means.length; i++) means[i] -= center;

    return means;
}

function post(message: FromWorker, transfer: Transferable[] = []): void {
    self.postMessage(message, { transfer });
}

// Lets a queued cancel or new run arrive before the next chunk starts.
function yieldToMessages(): Promise<void> {
    return new Promise((resolve) => setTimeout(resolve, 0));
}
