import { useEffect, useMemo, useRef, useState } from 'react';

import { useStats } from '@/hooks/useStats';
import {
    BASELINE,
    type CollapsibilityState,
    DRUG_SHARE,
    type Exact,
    PREVALENCE,
    TRIALS,
    unpackExact,
} from '@/lib/collapsibility';
import { createModuleWorker } from '@/lib/worker';
import type { FromTrialsWorker, ToTrialsWorker, TrialParams } from '@/workers/trials.worker';
import trialsWorkerUrl from '@/workers/trials.worker?worker&url';

// Points along each curve of the "Averaged probabilities" step.
const CURVE_POINTS = 97;
// The curves' horizontal range, as factors multiplying the odds.
export const CURVE_DOMAIN: [number, number] = [0.25, 64];
// About two million simulated participants per message.
const PARTICIPANTS_PER_CHUNK = 2_000_000;

export interface Curves {
    // Factors multiplying the odds, evenly spaced on a log scale.
    factors: number[];
    // Success probability at each factor: the two subgroups, their average, and
    // the logistic curve through the average's value at a factor of 1.
    strata: [Float64Array, Float64Array];
    average: Float64Array;
    logistic: Float64Array;
}

export interface TrialEstimates {
    // Log odds ratios, two per trial: without the biomarker, then with it. NaN where no estimate exists.
    values: Float64Array;
    // Trials computed so far.
    received: number;
    total: number;
    error?: string;
}

export interface CollapsibilityRun {
    // The randomized trial: both treatment groups are 50% biomarker-positive.
    randomized: Exact | undefined;
    // The trial with the biomarker distributed as the confounding step sets it.
    confounded: Exact | undefined;
    // The confounded trial at the two ends of that step's slider, for a steady axis.
    extremes: [Exact, Exact] | undefined;
    curves: Curves | undefined;
    estimates: TrialEstimates;
}

// Everything the collapsibility walkthrough shows: the exact values from the
// engine, the probability curves, and the estimates from simulated trials.
export function useCollapsibilityRun(state: CollapsibilityState, seed: number): CollapsibilityRun {
    const stats = useStats();
    const { orX, orZ, drugShare, size } = state;

    const exact = useMemo(() => {
        if (!stats) return undefined;
        const at = (share: number) =>
            unpackExact(stats.collapsibility_exact(BASELINE, orX, orZ, PREVALENCE, share / 100 - PREVALENCE));

        return {
            randomized: at(100 * PREVALENCE),
            confounded: at(drugShare),
            extremes: [at(DRUG_SHARE.min), at(DRUG_SHARE.max)] as [Exact, Exact],
        };
    }, [stats, orX, orZ, drugShare]);

    const curves = useMemo(() => {
        if (!stats) return undefined;
        const [lo, hi] = CURVE_DOMAIN.map(Math.log);
        const ts = Float64Array.from({ length: CURVE_POINTS }, (_, i) => lo + ((hi - lo) * i) / (CURVE_POINTS - 1));
        const values = stats.collapsibility_curves(BASELINE, orZ, PREVALENCE, ts);
        const run = (i: number) => values.subarray(i * CURVE_POINTS, (i + 1) * CURVE_POINTS);

        return {
            factors: Array.from(ts, Math.exp),
            strata: [run(0), run(1)],
            average: run(2),
            logistic: run(3),
        } as Curves;
    }, [stats, orZ]);

    const estimates = useTrials({ baseline: BASELINE, orX, orZ, prevalence: PREVALENCE, size }, TRIALS, seed);

    return {
        randomized: exact?.randomized,
        confounded: exact?.confounded,
        extremes: exact?.extremes,
        curves,
        estimates,
    };
}

// Streams the estimates of `trials` simulated trials from the worker. Any
// change to the parameters or the seed starts over.
function useTrials(params: TrialParams, trials: number, seed: number): TrialEstimates {
    const key = JSON.stringify([params, trials, seed]);
    const worker = useRef<Worker>(undefined);
    const runId = useRef(0);
    const [estimates, setEstimates] = useState<TrialEstimates>(() => ({
        values: new Float64Array(0),
        received: 0,
        total: trials,
    }));

    useEffect(() => {
        const instance = createModuleWorker(trialsWorkerUrl, 'trials');
        worker.current = instance;

        return () => {
            instance.terminate();
            worker.current = undefined;
        };
    }, []);

    useEffect(() => {
        const instance = worker.current;
        if (!instance) return;

        const [params, trials, seed] = JSON.parse(key) as [TrialParams, number, number];
        const id = ++runId.current;
        const values = new Float64Array(2 * trials);
        const send = (message: ToTrialsWorker) => instance.postMessage(message);

        // The previous run's estimates stay on screen until the first chunk of this one.
        instance.onmessage = (event: MessageEvent<FromTrialsWorker>) => {
            const message = event.data;
            if (message.runId !== id) return;

            if (message.type === 'chunk') {
                values.set(message.estimates, 2 * message.start);
                setEstimates({ values, received: message.start + message.estimates.length / 2, total: trials });
            } else {
                setEstimates({ values, received: 0, total: trials, error: message.message });
            }
        };
        instance.onerror = (event) =>
            setEstimates({
                values,
                received: 0,
                total: trials,
                error: event.message || 'The simulation worker failed to load.',
            });

        const chunkSize = Math.max(50, Math.round(PARTICIPANTS_PER_CHUNK / params.size));
        send({ type: 'run', runId: id, params, trials, seed, chunkSize });

        return () => send({ type: 'cancel', runId: id });
    }, [key]);

    return estimates;
}
