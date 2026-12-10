// The linear regression page's model, controls, and saved state.
//
//   height = β₀ + β₁·midparent + β₂·daughter + ε        ε ~ N(0, σ²)
//
// `daughter` is 1 for a daughter and 0 for a son, so β₀ + β₁·midparent is the
// sons' line and β₂ shifts it for daughters.
import { MIDPARENT } from '@/lib/galton';

export interface ModelParams {
    intercept: number;
    slope: number;
    // β₂: how much taller a daughter is than a son of the same parents, on average. Negative in the data.
    daughter: number;
    sigma: number;
}

// One sideways normal curve: the conditional distribution at a midparent height, for sons or daughters.
export interface Slice {
    x: number;
    daughter: boolean;
}

export type PointSource = 'data' | 'simulated';

export interface RegressionState {
    // The reader's model, or null for the least squares estimates from Galton's records.
    params: ModelParams | null;
    slices: Slice[];
    // Center of the one-inch band of midparent heights in the first two steps.
    band: number;
    // Children in each simulated sample of the fitting steps.
    n: number;
    // Which simulated sample is shown.
    sample: number;
    source: PointSource;
    // Whether the simulated spread grows with midparent height, against the model's assumption.
    spread: boolean;
    step: number;
}

export const REGRESSION_STATE_VERSION = 1;

// The walkthrough's steps, in order.
export const STEP = {
    band: 0,
    bands: 1,
    model: 2,
    change: 3,
    second: 4,
    predictor: 5,
    fit: 6,
    variation: 7,
    residuals: 8,
    assumptions: 9,
};
export const REGRESSION_STEPS = 10;

// The chart's axes, in inches.
export const X_DOMAIN: [number, number] = [63, 76];
export const SONS_Y_DOMAIN: [number, number] = [58, 81];
export const CHILDREN_Y_DOMAIN: [number, number] = [53, 81];

export const BAND = { label: 'Midparent height', min: 65, max: 73, step: 0.5, default: 69, half: 0.5 };
export const SLICE_X = { min: 63.5, max: 75, step: 0.1 };
export const MAX_SLICES = 6;
// Where "Add a slice" puts each new slice, in order.
const SLICE_PLACES = [69, 66.5, 71.5, 73.5, 65, 70.2];

export const SLOPE = { label: 'Slope', min: 0, max: 1.5, step: 0.01 };
export const INTERCEPT = { label: 'Intercept', min: -60, max: 90, step: 0.1 };
export const DAUGHTER = { label: 'Difference for daughters', min: -12, max: 4, step: 0.1 };
export const SIGMA = { label: 'SD', min: 0.5, max: 6, step: 0.1 };

export const SAMPLE_SIZE = { label: 'Sample size', min: 6, max: 1000, default: 50, presets: [10, 50, 200, 1000] };
// Samples fitted for the distribution of the slope estimate.
export const FIT_SAMPLES = 2000;
// Fitted lines drawn behind the true line.
export const FIT_LINES = 40;

// With a growing spread the SD doubles over this many inches of midparent height: two SDs of midparent height.
export const SPREAD_DOUBLING = 3.6;
export const SPREAD_GROWTH = Math.log(2) / SPREAD_DOUBLING;

export const inches = (value: number, places = 1) => `${value.toFixed(places).replace('-', '−')} in`;
export const signed = (value: number, places: number) => value.toFixed(places).replace('-', '−');

// The conditional mean at a combination of the predictors: the linear predictor.
export function meanAt(model: ModelParams, x: number, daughter: boolean | number): number {
    return model.intercept + model.slope * x + (daughter ? model.daughter : 0);
}

// The model with a new slope, turned about the mean midparent height so the line stays on the chart.
export function withSlope(model: ModelParams, slope: number): ModelParams {
    const level = meanAt(model, MIDPARENT.mean, false);

    return { ...model, slope, intercept: level - slope * MIDPARENT.mean };
}

// The model as the engine takes it: [intercept, slope, group_effect, sigma, spread_growth, x_mean, x_sd].
export function engineParams(model: ModelParams, spread: boolean): number[] {
    return [
        model.intercept,
        model.slope,
        model.daughter,
        model.sigma,
        spread ? SPREAD_GROWTH : 0,
        MIDPARENT.mean,
        MIDPARENT.sd,
    ];
}

// The SD the simulation uses at midparent height `x`.
export function sdAt(model: ModelParams, x: number, spread: boolean): number {
    return spread ? model.sigma * Math.exp(SPREAD_GROWTH * (x - MIDPARENT.mean)) : model.sigma;
}

// With two groups the first added slice is for daughters, so both lines carry one.
export function nextSlice(slices: Slice[], groups: boolean): Slice {
    const free = SLICE_PLACES.find((x) => !slices.some((slice) => Math.abs(slice.x - x) < 0.05));

    return { x: free ?? SLICE_PLACES[0], daughter: groups && !slices.some((slice) => slice.daughter) };
}

export function defaultRegressionState(): RegressionState {
    return {
        params: null,
        slices: [{ x: SLICE_PLACES[0], daughter: false }],
        band: BAND.default,
        n: SAMPLE_SIZE.default,
        sample: 0,
        source: 'simulated',
        spread: false,
        step: 0,
    };
}

// Restores a saved state field by field, falling back to the default for anything missing or out of range.
export function parseRegressionState(saved: unknown): RegressionState {
    const record = typeof saved === 'object' && saved !== null ? (saved as Record<string, unknown>) : {};
    const fallback = defaultRegressionState();

    return {
        params: parseParams(record.params),
        slices: parseSlices(record.slices) ?? fallback.slices,
        band: clamp(record.band, BAND.min, BAND.max, BAND.default),
        n: Math.round(clamp(record.n, SAMPLE_SIZE.min, SAMPLE_SIZE.max, SAMPLE_SIZE.default)),
        sample: Math.round(clamp(record.sample, 0, 1_000_000, 0)),
        source: record.source === 'data' ? 'data' : 'simulated',
        spread: record.spread === 1,
        step: Math.round(clamp(record.step, 0, REGRESSION_STEPS - 1, 0)),
    };
}

// Flat values only, as the Share button sends them: the model as four numbers
// and the slices as pairs of [midparent height, daughter].
export function serializeRegressionState(state: RegressionState): Record<string, string | number | number[] | null> {
    const { params } = state;

    return {
        version: REGRESSION_STATE_VERSION,
        params: params && [params.intercept, params.slope, params.daughter, params.sigma],
        slices: state.slices.flatMap((slice) => [slice.x, slice.daughter ? 1 : 0]),
        band: state.band,
        n: state.n,
        sample: state.sample,
        source: state.source,
        spread: state.spread ? 1 : 0,
        step: state.step,
    };
}

function parseParams(saved: unknown): ModelParams | null {
    if (!Array.isArray(saved) || saved.length !== 4 || !saved.every((value) => Number.isFinite(value))) return null;
    const [intercept, slope, daughter, sigma] = saved as number[];
    const clamped = {
        slope: clamp(slope, SLOPE.min, SLOPE.max, 0),
        daughter: clamp(daughter, DAUGHTER.min, DAUGHTER.max, 0),
        sigma: clamp(sigma, SIGMA.min, SIGMA.max, 1),
    };

    return { intercept: clamp(intercept, INTERCEPT.min, INTERCEPT.max, 0), ...clamped };
}

function parseSlices(saved: unknown): Slice[] | null {
    if (!Array.isArray(saved) || saved.length % 2 !== 0 || !saved.every((value) => Number.isFinite(value))) return null;
    const values = saved as number[];
    const slices: Slice[] = [];
    for (let i = 0; i < values.length && slices.length < MAX_SLICES; i += 2) {
        slices.push({ x: clamp(values[i], SLICE_X.min, SLICE_X.max, SLICE_PLACES[0]), daughter: values[i + 1] === 1 });
    }

    return slices;
}

function clamp(value: unknown, min: number, max: number, fallback: number): number {
    if (typeof value !== 'number' || !Number.isFinite(value)) return fallback;

    return Math.min(max, Math.max(min, value));
}
