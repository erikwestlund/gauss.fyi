// Pure logic for the additive-processes page: state, defaults, restoring saved
// state, the plot range, and binning. No React and no WASM, so it is easy to test.

export type Shock = 'uniform' | 'exponential' | 'bimodal';

export const SHOCKS: { value: Shock; label: string; description: string }[] = [
    { value: 'uniform', label: 'Uniform', description: 'Flat on 0 to 1' },
    { value: 'exponential', label: 'Skewed', description: 'Exponential, long right tail' },
    { value: 'bimodal', label: 'Bimodal', description: 'Two humps at −1 and 1' },
];

export const LIMITS = {
    k: { min: 1, max: 100 },
    reps: { min: 100, max: 50_000, step: 100 },
    seed: { min: 0, max: 4_294_967_295 },
} as const;

export const STATE_VERSION = 1;

export interface AdditiveState {
    shock: Shock;
    k: number;
    reps: number;
}

export const DEFAULT_STATE: AdditiveState = { shock: 'exponential', k: 1, reps: 5_000 };
export const DEFAULT_SEED = 20_260_101;

// Restores a saved state field by field: a missing or invalid field falls back
// to its default and numbers are clamped, so an old or edited link still opens.
export function parseState(saved: unknown): AdditiveState {
    const record = typeof saved === 'object' && saved !== null ? (saved as Record<string, unknown>) : {};
    const shock = SHOCKS.some((s) => s.value === record.shock) ? (record.shock as Shock) : DEFAULT_STATE.shock;

    return {
        shock,
        k: clampInt(record.k, LIMITS.k.min, LIMITS.k.max, DEFAULT_STATE.k),
        reps: clampInt(record.reps, LIMITS.reps.min, LIMITS.reps.max, DEFAULT_STATE.reps),
    };
}

export function parseSeed(saved: unknown): number {
    return clampInt(saved, LIMITS.seed.min, LIMITS.seed.max, DEFAULT_SEED);
}

export function serializeState(state: AdditiveState): Record<string, string | number> {
    return { version: STATE_VERSION, ...state };
}

function clampInt(value: unknown, min: number, max: number, fallback: number): number {
    if (typeof value !== 'number' || !Number.isFinite(value)) return fallback;

    return Math.min(max, Math.max(min, Math.round(value)));
}

export interface Moments {
    mean: number;
    sd: number;
    skewness: number;
}

// The x range shows kμ ± 4.5σ√k, which holds essentially every sum once k is
// moderate. For k = 1 it also widens to the shock's own support.
export function plotRange(shock: Shock, sum: Moments, k: number): [number, number] {
    let lo = sum.mean - 4.5 * sum.sd;
    let hi = sum.mean + 4.5 * sum.sd;

    if (shock === 'uniform') {
        lo = Math.max(lo, 0);
        hi = Math.min(hi, k);
    }
    if (shock === 'exponential') lo = Math.max(lo, 0);

    return [lo, hi];
}

export const BIN_COUNT = 60;

export class Histogram {
    readonly counts: Uint32Array;
    readonly width: number;
    total = 0;

    constructor(
        readonly lo: number,
        readonly hi: number,
        readonly bins = BIN_COUNT,
    ) {
        this.counts = new Uint32Array(bins);
        this.width = (hi - lo) / bins;
    }

    add(values: Float64Array, from = 0, to = values.length): void {
        for (let i = from; i < to; i++) {
            const bin = Math.floor((values[i] - this.lo) / this.width);
            if (bin >= 0 && bin < this.bins) this.counts[bin]++;
            this.total++;
        }
    }

    // Density so the bars share a scale with the normal curve: count / (n · bin width).
    density(bin: number): number {
        return this.total === 0 ? 0 : this.counts[bin] / (this.total * this.width);
    }

    maxDensity(): number {
        let max = 0;
        for (let bin = 0; bin < this.bins; bin++) max = Math.max(max, this.density(bin));

        return max;
    }
}

// Running moments of the revealed sums, for comparing the sample with theory.
export function sampleMoments(values: Float64Array, n: number): Moments | undefined {
    if (n < 3) return undefined;

    let mean = 0;
    for (let i = 0; i < n; i++) mean += values[i];
    mean /= n;

    let m2 = 0;
    let m3 = 0;
    for (let i = 0; i < n; i++) {
        const d = values[i] - mean;
        m2 += d * d;
        m3 += d * d * d;
    }
    const variance = m2 / n;
    const skewness = variance > 0 ? m3 / n / variance ** 1.5 : 0;

    return { mean, sd: Math.sqrt(m2 / (n - 1)), skewness };
}
