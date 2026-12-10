import { useMemo } from 'react';

import type { ChartPoints } from '@/components/viz/RegressionChart';
import { type Simulation, useDraws } from '@/hooks/useSimulation';
import { useStats } from '@/hooks/useStats';
import { CHILDREN, SONS } from '@/lib/galton';
import { FIT_LINES, FIT_SAMPLES, type ModelParams, type RegressionState, STEP, engineParams } from '@/lib/regression';
import { DistKind, type Stats } from '@/lib/stats';

const NO_SECOND_PREDICTOR = new Float64Array(0);
// The standard normal density from −3.2 to 3.2, the shape of every slice.
const BELL_POINTS = 33;
const BELL_REACH = 3.2;

export interface Bell {
    z: Float64Array;
    density: Float64Array;
}

export interface RegressionRun {
    // Whether the current step has two predictors: midparent height and the child's sex.
    groups: boolean;
    // Least squares estimates from Galton's records: sons alone, and all children with both predictors.
    estimates: { sons: ModelParams; children: ModelParams } | undefined;
    // The model in use: the reader's, or the estimates for the current step.
    model: ModelParams | undefined;
    bell: Bell | undefined;
    // The simulated sample of the current step.
    sample: Required<ChartPoints> | undefined;
    // The least squares fit to that sample.
    fit: ModelParams | undefined;
    // Fits to the first few samples, for the sons' line.
    fitLines: { intercept: number; slope: number }[];
    // Slope estimates across samples, each minus the true slope.
    slopes: Simulation;
    // The SD the slope estimates are expected to have.
    slopeSd: number | undefined;
}

// Everything the regression walkthrough computes in the engine: the least
// squares estimates from the real records, a simulated sample from the model
// in use, the fit to that sample, and the slope estimates of many samples.
export function useRegressionRun(state: RegressionState, seed: number): RegressionRun {
    const stats = useStats();
    const { step, n, spread } = state;
    const groups = step >= STEP.second;
    const growing = spread && step === STEP.assumptions;

    const estimates = useMemo(() => stats && dataEstimates(stats), [stats]);
    const bell = useMemo(() => {
        if (!stats) return undefined;
        const z = Float64Array.from(
            { length: BELL_POINTS },
            (_, i) => -BELL_REACH + (2 * BELL_REACH * i) / (BELL_POINTS - 1),
        );

        return { z, density: stats.pdf_grid(DistKind.Normal, Float64Array.of(0, 1), z) };
    }, [stats]);

    const chosen = state.params;
    const model = useMemo(() => {
        if (chosen) return chosen;
        if (!estimates) return undefined;

        // Sons alone keep their own estimates. The daughters' shift waits for the step that adds them.
        return groups ? estimates.children : { ...estimates.sons, daughter: estimates.children.daughter };
    }, [chosen, estimates, groups]);

    // The fitting steps use the reader's sample size. The others simulate as many children as Galton's records hold.
    const sized = step >= STEP.fit && step !== STEP.assumptions;
    const size = sized ? n : groups ? CHILDREN.height.length : SONS.height.length;
    const params = useMemo(() => model && engineParams(model, growing), [model, growing]);

    const sample = useMemo(() => {
        if (!stats || !params || step < STEP.change) return undefined;
        const drawn = stats.regression_sample(Float64Array.from(params), groups, size, state.sample, seed);
        // Each getter copies a column out of WASM memory. The handle is freed once all three are copied.
        const columns = { x: drawn.x, y: drawn.y, group: drawn.group };
        drawn.free();

        return columns;
    }, [stats, params, groups, size, state.sample, seed, step]);

    const fit = useMemo(() => {
        if (!stats || !sample || step < STEP.fit) return undefined;

        return fitOf(stats, sample.x, groups ? sample.group : NO_SECOND_PREDICTOR, sample.y);
    }, [stats, sample, groups, step]);

    const varying = step === STEP.variation && params !== undefined;
    const slopes = useDraws(
        { kind: 'regression-slopes', params: params ?? [], groups, sampleSize: n, center: model?.slope ?? 0 },
        varying ? FIT_SAMPLES : 0,
        seed,
    );

    const fitLines = useMemo(() => {
        if (!stats || !params || !varying) return [];
        const fits = stats.regression_fits(Float64Array.from(params), groups, n, 0, FIT_LINES, seed);

        return Array.from({ length: FIT_LINES }, (_, i) => ({ intercept: fits[4 * i], slope: fits[4 * i + 1] }));
    }, [stats, params, groups, n, seed, varying]);

    const slopeSd = useMemo(
        () =>
            stats && params && varying ? stats.regression_slope_sd(Float64Array.from(params), groups, n) : undefined,
        [stats, params, groups, n, varying],
    );

    return { groups, estimates, model, bell, sample, fit, fitLines, slopes, slopeSd };
}

function fitOf(stats: Stats, x: Float64Array, second: Float64Array, y: Float64Array): ModelParams {
    const [intercept, slope, daughter, sigma] = stats.least_squares(x, second, y);

    return { intercept, slope, daughter, sigma };
}

function dataEstimates(stats: Stats) {
    return {
        sons: fitOf(stats, SONS.midparent, NO_SECOND_PREDICTOR, SONS.height),
        children: fitOf(stats, CHILDREN.midparent, CHILDREN.daughter, CHILDREN.height),
    };
}
