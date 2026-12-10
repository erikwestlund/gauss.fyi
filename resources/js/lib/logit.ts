// State, data, and small formulas for the logit page. The simulation and the
// model fit run in the WASM engine (crates/stats-core/src/logit.rs). The
// one-line conversions below are repeated here so the charts can draw on the
// server and follow a drag without waiting for the module to load.
import type { Stats } from '@/lib/stats';

// The log-odds of a probability. −∞ at 0 and +∞ at 1.
export const logit = (p: number) => Math.log(p) - Math.log1p(-p);

// The probability with log-odds `eta`. Each branch only exponentiates a
// negative number, so large values do not overflow.
export function logistic(eta: number): number {
    if (eta >= 0) return 1 / (1 + Math.exp(-eta));
    const e = Math.exp(eta);

    return e / (1 + e);
}

export const oddsOf = (p: number) => p / (1 - p);

// The density of the standard logistic distribution.
export function logisticDensity(x: number): number {
    const p = logistic(x);

    return p * (1 - p);
}

export interface Line {
    intercept: number;
    slope: number;
}

export const logOddsAt = (line: Line, x: number) => line.intercept + line.slope * x;
export const probabilityAt = (line: Line, x: number) => logistic(logOddsAt(line, x));

// A number with a fixed number of decimals and a true minus sign.
export function fixed(value: number, places = 2): string {
    if (value === Infinity) return '∞';
    if (value === -Infinity) return '−∞';
    const text = value.toFixed(places);

    // −0.00 reads as a rounding artifact, so it is shown as 0.00.
    return Number(text) === 0 ? text.replace('-', '') : text.replace('-', '−');
}

// Odds span several orders of magnitude, so small values get more decimals.
export function formatOdds(odds: number): string {
    if (!Number.isFinite(odds)) return '∞';
    if (odds >= 1000) return Math.round(odds).toLocaleString();
    if (odds >= 100) return odds.toFixed(1);
    if (odds >= 1) return odds.toFixed(3);

    return odds.toFixed(4);
}

export type Noise = 'logistic' | 'normal';

export interface LogitState {
    step: number;
    // The probability on the three linked scales.
    p: number;
    // The log-odds dragged along the logistic curve and under the latent density.
    eta: number;
    noise: Noise;
    // The line on the log-odds scale, which also generates the simulated data.
    intercept: number;
    slope: number;
    // Where the charts of the line read off the log-odds, odds, and probability.
    x: number;
    // The divisor that rescales the normal curve to match the logistic curve.
    scale: number;
    // Simulated observations.
    n: number;
    // Where the O-ring charts read off the fitted values, in °F.
    temperature: number;
}

export const LOGIT_STEPS = 10;
export const LOGIT_STATE_VERSION = 1;

export const ETA = { min: -7, max: 7, step: 0.1, default: -1.4 };
export const INTERCEPT = { label: 'Intercept', min: -8, max: 8, step: 0.1, default: -4 };
export const SLOPE = { label: 'Slope', min: -2, max: 2, step: 0.05, default: 0.8 };
// The predictor's range in the charts of the line and in the simulated data.
export const X = { min: 0, max: 10, step: 0.1, default: 3 };
// 1.702 is the published scale factor for matching the two curves (Camilli, 1994).
export const PROBIT_SCALE = 1.702;
export const SCALE = { label: 'Scale', min: 1, max: 2.5, step: 0.01, default: 1 };
export const OBSERVATIONS = {
    label: 'Observations',
    min: 20,
    max: 2000,
    default: 200,
    presets: [50, 200, 1000],
};
export const TEMPERATURE = { min: 30, max: 85, step: 1, default: 31 };

export function defaultLogitState(): LogitState {
    return {
        step: 0,
        p: 0.2,
        eta: ETA.default,
        noise: 'logistic',
        intercept: INTERCEPT.default,
        slope: SLOPE.default,
        x: X.default,
        scale: SCALE.default,
        n: OBSERVATIONS.default,
        temperature: TEMPERATURE.default,
    };
}

// Restores a saved state field by field, falling back to the default for any
// field that is missing or out of range.
export function parseLogitState(saved: unknown): LogitState {
    const record = typeof saved === 'object' && saved !== null ? (saved as Record<string, unknown>) : {};
    const defaults = defaultLogitState();

    return {
        step: Math.round(clamp(record.step, 0, LOGIT_STEPS - 1, 0)),
        p: clamp(record.p, 0, 1, defaults.p),
        eta: clamp(record.eta, ETA.min, ETA.max, defaults.eta),
        noise: record.noise === 'normal' ? 'normal' : 'logistic',
        intercept: clamp(record.intercept, INTERCEPT.min, INTERCEPT.max, defaults.intercept),
        slope: clamp(record.slope, SLOPE.min, SLOPE.max, defaults.slope),
        x: clamp(record.x, X.min, X.max, defaults.x),
        scale: clamp(record.scale, SCALE.min, SCALE.max, defaults.scale),
        n: Math.round(clamp(record.n, OBSERVATIONS.min, OBSERVATIONS.max, defaults.n)),
        temperature: clamp(record.temperature, TEMPERATURE.min, TEMPERATURE.max, defaults.temperature),
    };
}

export function serializeLogitState(state: LogitState): Record<string, string | number> {
    return { version: LOGIT_STATE_VERSION, ...state };
}

function clamp(value: unknown, min: number, max: number, fallback: number): number {
    if (typeof value !== 'number' || !Number.isFinite(value)) return fallback;

    return Math.min(max, Math.max(min, value));
}

// The 23 space shuttle flights before Challenger, in flight order: the launch
// temperature in °F and the number of primary O-rings (of six) with thermal
// distress, meaning erosion or blowby. From the UCI Machine Learning
// Repository's "Challenger USA Space Shuttle O-Ring" data set (Draper, 1993),
// file o-ring-erosion-or-blowby.data. See `draper1993` in references.ts.
const O_RING_FLIGHTS: [temperature: number, distressed: number][] = [
    [66, 0],
    [70, 1],
    [69, 0],
    [68, 0],
    [67, 0],
    [72, 0],
    [73, 0],
    [70, 0],
    [57, 1],
    [63, 1],
    [70, 1],
    [78, 0],
    [67, 0],
    [53, 2],
    [67, 0],
    [75, 0],
    [70, 0],
    [81, 0],
    [76, 0],
    [79, 0],
    [75, 2],
    [76, 0],
    [58, 1],
];

export interface Observations {
    x: Float64Array;
    // 0 or 1 for each observation.
    y: Float64Array;
}

// The outcome is 1 for a flight with thermal distress in at least one O-ring.
export const O_RINGS: Observations = {
    x: Float64Array.from(O_RING_FLIGHTS, ([temperature]) => temperature),
    y: Float64Array.from(O_RING_FLIGHTS, ([, distressed]) => (distressed > 0 ? 1 : 0)),
};
export const COLDEST_FLIGHT = Math.min(...O_RINGS.x);
// The temperature forecast for the Challenger launch, in °F.
export const CHALLENGER_FORECAST = 31;

export interface Iterate extends Line {
    logLikelihood: number;
}

export interface Fit extends Line {
    seIntercept: number;
    seSlope: number;
    logLikelihood: number;
    converged: boolean;
    // The starting line and the line after each iteration.
    path: Iterate[];
}

// `n` simulated observations from a line, with x uniform over the chart's range.
export function simulate(stats: Stats, line: Line, n: number, seed: number): Observations {
    const sample = stats.simulate_logit(line.intercept, line.slope, X.min, X.max, 0, n, seed);
    const observations = { x: sample.x, y: sample.y };
    sample.free();

    return observations;
}

// The maximum likelihood line, or the engine's message when the data rule one out.
export function fitLine(stats: Stats, data: Observations): Fit | { error: string } {
    try {
        const fit = stats.fit_logit(data.x, data.y);
        const flat = fit.path;
        const result: Fit = {
            intercept: fit.intercept,
            slope: fit.slope,
            seIntercept: fit.se_intercept,
            seSlope: fit.se_slope,
            logLikelihood: fit.log_likelihood,
            converged: fit.converged,
            path: Array.from({ length: flat.length / 3 }, (_, i) => ({
                intercept: flat[3 * i],
                slope: flat[3 * i + 1],
                logLikelihood: flat[3 * i + 2],
            })),
        };
        fit.free();

        return result;
    } catch (error) {
        return { error: error instanceof Error ? error.message : String(error) };
    }
}

export interface Bin {
    // The middle of the bin on the x axis.
    center: number;
    count: number;
    // The share of the bin's observations with outcome 1.
    proportion: number;
}

// Observed proportions in equal-width bins from `lo` to `hi`. Empty bins are left out.
export function binned(data: Observations, lo: number, hi: number, bins: number): Bin[] {
    const counts = Array.from({ length: bins }, () => 0);
    const ones = Array.from({ length: bins }, () => 0);
    for (let i = 0; i < data.x.length; i++) {
        const bin = Math.min(bins - 1, Math.max(0, Math.floor(((data.x[i] - lo) / (hi - lo)) * bins)));
        counts[bin]++;
        ones[bin] += data.y[i];
    }

    return counts
        .map((count, bin) => ({
            center: lo + ((bin + 0.5) * (hi - lo)) / bins,
            count,
            proportion: count ? ones[bin] / count : 0,
        }))
        .filter((bin) => bin.count > 0);
}
