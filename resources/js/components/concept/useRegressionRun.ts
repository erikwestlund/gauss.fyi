import { useMemo } from 'react';

import type { ChartPoints } from '@/components/viz/RegressionChart';
import { type Simulation, useDraws } from '@/hooks/useSimulation';
import { useStats } from '@/hooks/useStats';
import { ADULTS, adultsNear } from '@/lib/howell';
import {
    BAND,
    FIT_LINES,
    FIT_SAMPLES,
    type ModelParams,
    type RegressionState,
    STEP,
    Y_DOMAIN,
    engineParams,
} from '@/lib/regression';
import { DistKind, type Stats } from '@/lib/stats';

const NO_SECOND_PREDICTOR = new Float64Array(0);
// The standard normal density from −3.2 to 3.2, the shape of every slice.
const BELL_POINTS = 33;
const BELL_REACH = 3.2;
// Heights at which the band's kernel density estimate is evaluated, every half cm.
const HEIGHT_GRID = Float64Array.from({ length: 2 * (Y_DOMAIN[1] - Y_DOMAIN[0]) + 1 }, (_, i) => Y_DOMAIN[0] + i / 2);

export interface Bell {
    z: Float64Array;
    density: Float64Array;
}

export interface RegressionRun {
    // Whether the current step has two predictors: weight and sex.
    groups: boolean;
    // Least squares estimates from the adults in Howell's records: on weight alone, and on weight and sex.
    estimates: { weight: ModelParams; both: ModelParams } | undefined;
    // The model in use: the reader's, or the estimates for the current step.
    model: ModelParams | undefined;
    bell: Bell | undefined;
    // A kernel density estimate of the heights of the adults in the band, per cm.
    bandDensity: { y: Float64Array; density: Float64Array } | undefined;
    // The simulated sample of the current step.
    sample: Required<ChartPoints> | undefined;
    // The least squares fit to that sample.
    fit: ModelParams | undefined;
    // Fits to the first few samples, for the women's line.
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

    const bandDensity = useMemo(() => {
        if (!stats || step > STEP.bands) return undefined;
        const heights = adultsNear(state.band, BAND.half);
        // A band needs a few adults of different heights for an estimate.
        if (heights.length < 5 || heights.every((height) => height === heights[0])) return undefined;

        return { y: HEIGHT_GRID, density: stats.kernel_density(Float64Array.from(heights), HEIGHT_GRID) };
    }, [stats, state.band, step]);

    const chosen = state.params;
    const model = useMemo(() => {
        if (chosen) return chosen;
        if (!estimates) return undefined;

        // With weight alone the difference for men waits for the step that adds sex.
        return groups ? estimates.both : { ...estimates.weight, man: estimates.both.man };
    }, [chosen, estimates, groups]);

    // The fitting steps use the reader's sample size. The others simulate as many adults as Howell's records hold.
    const sized = step >= STEP.fit && step !== STEP.assumptions;
    const size = sized ? n : ADULTS.height.length;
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

    return { groups, estimates, model, bell, bandDensity, sample, fit, fitLines, slopes, slopeSd };
}

function fitOf(stats: Stats, x: Float64Array, second: Float64Array, y: Float64Array): ModelParams {
    const [intercept, slope, man, sigma] = stats.least_squares(x, second, y);

    return { intercept, slope, man, sigma };
}

function dataEstimates(stats: Stats) {
    return {
        weight: fitOf(stats, ADULTS.weight, NO_SECOND_PREDICTOR, ADULTS.height),
        both: fitOf(stats, ADULTS.weight, ADULTS.man, ADULTS.height),
    };
}
