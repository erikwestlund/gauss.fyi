import { useEffect, useMemo, useState } from 'react';

import { useStats } from '@/hooks/useStats';
import {
    type Analysis,
    COVARIATES,
    type MarginalState,
    REPLICATES,
    type ReplicateMode,
    type Standardized,
    type Study,
    analyze,
    simulateStudy,
    standardize,
} from '@/lib/marginal';
import type { Stats } from '@/lib/stats';

export interface MarginalStudy {
    stats: Stats | undefined;
    // Undefined while the engine loads.
    study: Study | undefined;
    // Undefined while the engine loads, or when the model cannot be fit to the data.
    analysis: Analysis | undefined;
    standardized: Standardized | undefined;
}

// The simulated people, the model fit to them, and the marginal quantities,
// recomputed on the main thread whenever a parameter or the seed changes. A
// study of 1,000 people takes well under a millisecond.
export function useMarginalStudy(state: MarginalState, seed: number): MarginalStudy {
    const stats = useStats();
    const { n, targetAge } = state;
    // The coefficients are a fresh array on every edit, so their values decide when to rerun.
    const truthKey = state.truth.join(',');

    const study = useMemo(
        () => (stats ? simulateStudy(stats, state.truth, n, seed) : undefined),
        // eslint-disable-next-line react-hooks/exhaustive-deps
        [stats, truthKey, n, seed],
    );
    const analysis = useMemo(() => {
        if (!stats || !study) return undefined;
        try {
            return analyze(stats, study);
        } catch {
            return undefined;
        }
    }, [stats, study]);
    const standardized = useMemo(
        () => (stats && study && analysis ? standardize(stats, study, analysis, state.truth, targetAge) : undefined),
        // eslint-disable-next-line react-hooks/exhaustive-deps
        [stats, study, analysis, truthKey, targetAge],
    );

    return { stats, study, analysis, standardized };
}

export interface Replicates {
    // Five numbers per replicate: risk0, risk1, risk difference, risk ratio, odds ratio.
    values: Float64Array;
    done: number;
    total: number;
}

const NONE = new Float64Array(0);
const VALUES_PER_REPLICATE = 5;

// Refits the model on bootstrap resamples of the study, or on new studies
// simulated from the true model, a chunk at a time between frames. Replicate r
// depends only on the data, r, and the seed, so the chunk size never changes a
// result. The work starts when `active` first becomes true.
export function useReplicates(
    { stats, study }: MarginalStudy,
    truth: number[],
    mode: ReplicateMode,
    seed: number,
    active: boolean,
): Replicates {
    const [progress, setProgress] = useState<{
        study?: Study;
        mode?: ReplicateMode;
        values: Float64Array;
        done: number;
    }>({ values: NONE, done: 0 });

    useEffect(() => {
        if (!stats || !study || !active) return;

        const values = new Float64Array(REPLICATES * VALUES_PER_REPLICATE);
        const coefficients = new Float64Array(truth);
        const chunk = Math.max(10, Math.round(40_000 / study.n));
        let done = 0;
        let timer = setTimeout(function run() {
            const count = Math.min(chunk, REPLICATES - done);
            const part =
                mode === 'bootstrap'
                    ? stats.marginal_bootstrap(study.data, NONE, done, count, seed)
                    : stats.marginal_resimulate(COVARIATES, coefficients, study.n, done, count, seed);
            values.set(part, done * VALUES_PER_REPLICATE);
            done += count;
            setProgress({ study, mode, values, done });
            if (done < REPLICATES) timer = setTimeout(run, 0);
        }, 0);

        return () => clearTimeout(timer);
        // The study already changes whenever the true coefficients do.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [stats, study, mode, seed, active]);

    const current = progress.study === study && progress.mode === mode;

    return { values: current ? progress.values : NONE, done: current ? progress.done : 0, total: REPLICATES };
}
