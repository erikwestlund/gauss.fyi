// The linear regression page's model, controls, and saved state.
//
//   height = β₀ + β₁·weight + β₂·man + ε        ε ~ N(0, σ²)
//
// `man` is 1 for a man and 0 for a woman, so β₀ + β₁·weight is the women's
// line and β₂ shifts it for men. Heights are in cm and weights in kg.
import { WEIGHT } from '@/lib/howell';

export interface ModelParams {
    intercept: number;
    slope: number;
    // β₂: how much taller a man is than a woman of the same weight, on average.
    man: number;
    sigma: number;
}

// One sideways normal curve: the conditional distribution at a weight, for women or men.
export interface Slice {
    x: number;
    man: boolean;
}

export type PointSource = 'data' | 'simulated';

export interface RegressionState {
    // The reader's model, or null for the least squares estimates from Howell's records.
    params: ModelParams | null;
    slices: Slice[];
    // Center of the band of weights in the first two steps.
    band: number;
    // Adults in each simulated sample of the fitting steps.
    n: number;
    // Which simulated sample is shown.
    sample: number;
    source: PointSource;
    // Whether the simulated spread grows with weight, against the model's assumption.
    spread: boolean;
    step: number;
}

// Version 1 held Galton's family heights in inches. Its saved states do not fit these axes.
export const REGRESSION_STATE_VERSION = 2;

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

// The chart's axes: weight in kg and height in cm.
export const X_DOMAIN: [number, number] = [30, 64];
export const Y_DOMAIN: [number, number] = [130, 185];

// The band is 3 kg wide, and its bars count heights in bins of 2 cm.
export const BAND = { label: 'Weight', min: 33, max: 57, step: 1, default: 45, half: 1.5, bin: 2 };
export const SLICE_X = { min: 31, max: 63, step: 0.5 };
export const MAX_SLICES = 6;
// Where "Add a slice" puts each new slice, in order.
const SLICE_PLACES = [45, 38, 52, 57, 34, 48.5];

export const SLOPE = { label: 'Slope', min: 0, max: 2, step: 0.01 };
export const INTERCEPT = { label: 'Intercept', min: 40, max: 180, step: 0.1 };
export const MAN = { label: 'Difference for men', min: -5, max: 20, step: 0.1 };
export const SIGMA = { label: 'SD', min: 1, max: 12, step: 0.1 };

export const SAMPLE_SIZE = { label: 'Sample size', min: 6, max: 1000, default: 50, presets: [10, 50, 200, 1000] };
// Samples fitted for the distribution of the slope estimate.
export const FIT_SAMPLES = 2000;
// Fitted lines drawn behind the true line.
export const FIT_LINES = 40;

// With a growing spread the SD doubles over this many kg of weight, about two SDs of weight.
export const SPREAD_DOUBLING = 13;
export const SPREAD_GROWTH = Math.log(2) / SPREAD_DOUBLING;

export const cm = (value: number, places = 1) => `${value.toFixed(places).replace('-', '−')} cm`;
export const kg = (value: number, places = 1) => `${value.toFixed(places).replace('-', '−')} kg`;
export const signed = (value: number, places: number) => value.toFixed(places).replace('-', '−');

// The conditional mean at a combination of the predictors: the linear predictor.
export function meanAt(model: ModelParams, x: number, man: boolean | number): number {
    return model.intercept + model.slope * x + (man ? model.man : 0);
}

// The model with a new slope, turned about the mean weight so the line stays on the chart.
export function withSlope(model: ModelParams, slope: number): ModelParams {
    const level = meanAt(model, WEIGHT.mean, false);

    return { ...model, slope, intercept: level - slope * WEIGHT.mean };
}

// The model as the engine takes it: [intercept, slope, group_effect, sigma, spread_growth, x_mean, x_sd].
export function engineParams(model: ModelParams, spread: boolean): number[] {
    return [model.intercept, model.slope, model.man, model.sigma, spread ? SPREAD_GROWTH : 0, WEIGHT.mean, WEIGHT.sd];
}

// The SD the simulation uses at weight `x`.
export function sdAt(model: ModelParams, x: number, spread: boolean): number {
    return spread ? model.sigma * Math.exp(SPREAD_GROWTH * (x - WEIGHT.mean)) : model.sigma;
}

// With two groups the first added slice is for men, so both lines carry one.
export function nextSlice(slices: Slice[], groups: boolean): Slice {
    const free = SLICE_PLACES.find((x) => !slices.some((slice) => Math.abs(slice.x - x) < 0.05));

    return { x: free ?? SLICE_PLACES[0], man: groups && !slices.some((slice) => slice.man) };
}

export function defaultRegressionState(): RegressionState {
    return {
        params: null,
        slices: [{ x: SLICE_PLACES[0], man: false }],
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
    const fallback = defaultRegressionState();
    const record = typeof saved === 'object' && saved !== null ? (saved as Record<string, unknown>) : {};
    if (record.version !== REGRESSION_STATE_VERSION) return fallback;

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
// and the slices as pairs of [weight, man].
export function serializeRegressionState(state: RegressionState): Record<string, string | number | number[] | null> {
    const { params } = state;

    return {
        version: REGRESSION_STATE_VERSION,
        params: params && [params.intercept, params.slope, params.man, params.sigma],
        slices: state.slices.flatMap((slice) => [slice.x, slice.man ? 1 : 0]),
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
    const [intercept, slope, man, sigma] = saved as number[];
    const clamped = {
        slope: clamp(slope, SLOPE.min, SLOPE.max, 0),
        man: clamp(man, MAN.min, MAN.max, 0),
        sigma: clamp(sigma, SIGMA.min, SIGMA.max, SIGMA.min),
    };

    return { intercept: clamp(intercept, INTERCEPT.min, INTERCEPT.max, INTERCEPT.min), ...clamped };
}

function parseSlices(saved: unknown): Slice[] | null {
    if (!Array.isArray(saved) || saved.length % 2 !== 0 || !saved.every((value) => Number.isFinite(value))) return null;
    const values = saved as number[];
    const slices: Slice[] = [];
    for (let i = 0; i < values.length && slices.length < MAX_SLICES; i += 2) {
        slices.push({ x: clamp(values[i], SLICE_X.min, SLICE_X.max, SLICE_PLACES[0]), man: values[i + 1] === 1 });
    }

    return slices;
}

function clamp(value: unknown, min: number, max: number, fallback: number): number {
    if (typeof value !== 'number' || !Number.isFinite(value)) return fallback;

    return Math.min(max, Math.max(min, value));
}
