// Simulates trials in chunks for the odds-ratio collapsibility page and
// streams each trial's two estimates to the page.
//
// Each trial depends only on its parameters, its index, and the seed, so chunks
// can be any size. A new run, or a cancel, stops the previous run at its next
// chunk boundary.
import { loadStats } from '@/lib/stats';

export interface TrialParams {
    baseline: number;
    orX: number;
    orZ: number;
    prevalence: number;
    // Participants per trial.
    size: number;
}

export type ToTrialsWorker =
    | { type: 'run'; runId: number; params: TrialParams; trials: number; seed: number; chunkSize: number }
    | { type: 'cancel'; runId: number };

export type FromTrialsWorker =
    // Two log odds ratios per trial from `start`: without the covariate, then with it.
    | { type: 'chunk'; runId: number; start: number; estimates: Float64Array }
    | { type: 'error'; runId: number; message: string };

let activeRunId: number | undefined;

self.onmessage = (event: MessageEvent<ToTrialsWorker>) => {
    const message = event.data;

    if (message.type === 'run') {
        activeRunId = message.runId;
        void run(message);
    } else if (activeRunId === message.runId) {
        activeRunId = undefined;
    }
};

async function run(request: Extract<ToTrialsWorker, { type: 'run' }>): Promise<void> {
    const stats = await loadStats();
    const { baseline, orX, orZ, prevalence, size } = request.params;

    try {
        for (let start = 0; start < request.trials; start += request.chunkSize) {
            if (request.runId !== activeRunId) return;

            const count = Math.min(request.chunkSize, request.trials - start);
            // Every simulated trial is randomized, so the imbalance is 0.
            const estimates = stats.simulate_trials(
                baseline,
                orX,
                orZ,
                prevalence,
                0,
                size,
                start,
                count,
                request.seed,
            );
            post({ type: 'chunk', runId: request.runId, start, estimates }, [estimates.buffer]);

            await new Promise((resolve) => setTimeout(resolve, 0));
        }
    } catch (error) {
        post({ type: 'error', runId: request.runId, message: String(error) });
    }
}

function post(message: FromTrialsWorker, transfer: Transferable[] = []): void {
    self.postMessage(message, { transfer });
}
