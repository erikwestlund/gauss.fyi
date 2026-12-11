// State and arithmetic for the covariance page: pairs of measures on the same
// critters, such as a lobster's length and weight. The pairs come from a seed,
// so a shared link redraws the same data.
import {
    type Critter,
    type CritterId,
    type Measure,
    SUBJECTS,
    critterOf,
    seeded,
    snap,
    subjectById,
} from '@/lib/spread';

export const PAIR_SIZES = [5, 10, 25, 50];
export const DEFAULT_PAIRS = 10;
// The standard deviation of points around the drawn line, as a share of the
// vertical range. The page shows it in the vertical measure's units.
export const SCATTER = { min: 0, max: 1, step: 0.01, default: 0.12 };

export interface CovarianceState {
    step: number;
    critter: CritterId;
    n: number;
    // The drawn line, as its height at the left and right edges of the plot:
    // 0 is the bottom of the vertical range and 1 the top.
    left: number;
    right: number;
    scatter: number;
    seed: number;
}

export const COVARIANCE_STEPS = 8;
export const COVARIANCE_STATE_VERSION = 1;

// A critter's first two measures: the horizontal and vertical axes.
export function axesOf(id: CritterId): [Critter, Critter] {
    const [x, y] = subjectById(id).measures as [Measure, Measure, ...Measure[]];

    return [critterOf(id, x.id), critterOf(id, y.id)];
}

// A drawn line, as its height (0 to 1) at the left and right edges of the plot.
export type DrawnLine = { left: number; right: number };

// The line's height (0 to 1) at a horizontal position (0 to 1).
export const lineAt = (state: Pick<CovarianceState, 'left' | 'right'>, u: number) =>
    state.left + (state.right - state.left) * u;

// A line through two points given as fractions of the plot, extended to both
// edges. A nearly vertical stroke keeps the line as it was.
export function lineThrough(from: { u: number; v: number }, to: { u: number; v: number }): DrawnLine | null {
    if (Math.abs(to.u - from.u) < 0.04) return null;
    const slope = (to.v - from.v) / (to.u - from.u);
    const clamp = (v: number) => Math.min(1.5, Math.max(-0.5, v));

    return { left: clamp(from.v - slope * from.u), right: clamp(from.v + slope * (1 - from.u)) };
}

// `n` pairs scattered around the drawn line. Horizontal positions cluster in
// the middle of the range; each point sits above or below the line by a random
// amount that grows with `scatter`.
export function pairsOf(state: CovarianceState): { x: number; y: number }[] {
    const [xAxis, yAxis] = axesOf(state.critter);
    const random = seeded(state.seed + 1);
    const normal = () => {
        const u = 1 - random();
        const v = random();

        return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
    };
    const place = (axis: Critter, fraction: number) => {
        const [lo, hi] = axis.domain;

        return snap(axis, lo + Math.min(1, Math.max(0, fraction)) * (hi - lo));
    };

    return Array.from({ length: state.n }, () => {
        const u = Math.min(0.97, Math.max(0.03, 0.5 + 0.2 * normal()));
        // A point that would fall off the plot is drawn again rather than
        // clamped to the edge, which would pile points up along it.
        let v = lineAt(state, u) + state.scatter * normal();
        for (let tries = 0; (v < 0 || v > 1) && tries < 50; tries++) v = lineAt(state, u) + state.scatter * normal();

        return { x: place(xAxis, u), y: place(yAxis, v) };
    });
}

export const meanOf = (values: number[]) => values.reduce((sum, value) => sum + value, 0) / values.length;

// The covariance, dividing by n as the standard deviation page does.
export function covarianceOf(pairs: { x: number; y: number }[]): number {
    const mx = meanOf(pairs.map((pair) => pair.x));
    const my = meanOf(pairs.map((pair) => pair.y));

    return pairs.reduce((sum, pair) => sum + (pair.x - mx) * (pair.y - my), 0) / pairs.length;
}

export function defaultCovarianceState(): CovarianceState {
    return {
        step: 0,
        critter: 'lobsters',
        n: DEFAULT_PAIRS,
        left: 0.25,
        right: 0.75,
        scatter: SCATTER.default,
        seed: 26,
    };
}

export function parseCovarianceState(saved: unknown): CovarianceState {
    const record = typeof saved === 'object' && saved !== null ? (saved as Record<string, unknown>) : {};
    const defaults = defaultCovarianceState();
    const number = (value: unknown, fallback: number) =>
        typeof value === 'number' && Number.isFinite(value) ? value : fallback;
    const subject = SUBJECTS.find((candidate) => candidate.id === record.critter) ?? subjectById(defaults.critter);
    const n = number(record.n, defaults.n);

    return {
        step: Math.round(Math.min(COVARIANCE_STEPS - 1, Math.max(0, number(record.step, 0)))),
        critter: subject.id,
        n: PAIR_SIZES.includes(n) ? n : defaults.n,
        left: Math.min(1.5, Math.max(-0.5, number(record.left, defaults.left))),
        right: Math.min(1.5, Math.max(-0.5, number(record.right, defaults.right))),
        scatter: Math.min(SCATTER.max, Math.max(SCATTER.min, number(record.scatter, defaults.scatter))),
        seed: Math.round(Math.max(0, number(record.seed, defaults.seed))),
    };
}

export function serializeCovarianceState(state: CovarianceState): Record<string, string | number> {
    return { version: COVARIANCE_STATE_VERSION, ...state };
}
