// State and arithmetic for the degrees of freedom page: a few critters whose
// mean is fixed, so every value but one can move and the last is forced.
import { axesOf, pairsOf } from '@/lib/covariance';
import {
    type Critter,
    type CritterId,
    SUBJECTS,
    critterOf,
    normalShape,
    randomValues,
    seeded,
    snap,
    subjectById,
} from '@/lib/spread';

export const FREEDOM_SIZES = [5, 10];
export const FREEDOM_STEPS = 3;
// Sample sizes for the variance experiment, where small samples show the gap best.
export const SAMPLE_SIZES = [2, 3, 5, 10, 25];
export const SAMPLES = 2000;
export const FREEDOM_STATE_VERSION = 1;

export interface FreedomState {
    step: number;
    critter: CritterId;
    n: number;
    // The critter whose value the mean forces.
    locked: number;
    seed: number;
    values: number[];
    // The vertical measure of each pair on the line step; the horizontal ones come from the seed.
    heights: number[];
    // The sample size in the variance experiment.
    size: number;
}

// The subject's first measure, such as a cat's weight.
export const measureOf = (id: CritterId): Critter => critterOf(id, subjectById(id).measures[0].id);

// `n` values drawn from a normal shape. Every value is a whole number of the
// measure's steps, so their mean times n is too, and the forced value lands on
// the same grid as the rest.
export function drawValues(critter: Critter, n: number, seed: number): number[] {
    return randomValues(critter, normalShape(), n, seeded(seed));
}

const total = (values: number[]) => values.reduce((sum, value) => sum + value, 0);

// Moves one free value and lets the locked one absorb the change, so the total,
// and with it the mean, stays put. A move that would push the locked value off
// the number line is cut short where the locked value reaches the edge.
export function moveFree(critter: Critter, values: number[], locked: number, index: number, value: number): number[] {
    if (index === locked) return values;
    const [lo, hi] = critter.domain;
    const forced = values[locked] - (value - values[index]);
    const allowed = forced > hi ? value + (forced - hi) : forced < lo ? value - (lo - forced) : value;
    const next = snap(critter, Math.min(hi, Math.max(lo, allowed)));
    const moved = values.map((current, i) => (i === index ? next : current));
    const others = total(moved) - moved[locked];
    moved[locked] = snap(critter, total(values) - others);

    return moved;
}

export function defaultFreedomState(): FreedomState {
    const critter: CritterId = 'cats';
    const n = 10;
    const seed = 7;

    return {
        step: 0,
        critter,
        n,
        locked: n - 1,
        seed,
        values: drawValues(measureOf(critter), n, seed),
        heights: drawPairs(critter, n, seed).map((pair) => pair.y),
        size: 3,
    };
}

export function parseFreedomState(saved: unknown): FreedomState {
    const record = typeof saved === 'object' && saved !== null ? (saved as Record<string, unknown>) : {};
    const defaults = defaultFreedomState();
    const number = (value: unknown, fallback: number) =>
        typeof value === 'number' && Number.isFinite(value) ? value : fallback;
    const subject = SUBJECTS.find((candidate) => candidate.id === record.critter) ?? subjectById(defaults.critter);
    const critter = measureOf(subject.id);
    const n = FREEDOM_SIZES.includes(number(record.n, defaults.n)) ? number(record.n, defaults.n) : defaults.n;
    const seed = Math.round(Math.max(0, number(record.seed, defaults.seed)));
    const [lo, hi] = critter.domain;
    const savedValues = Array.isArray(record.values)
        ? record.values.filter((value): value is number => typeof value === 'number' && Number.isFinite(value))
        : [];
    const values =
        savedValues.length === n
            ? savedValues.map((value) => snap(critter, Math.min(hi, Math.max(lo, value))))
            : drawValues(critter, n, seed);

    const [, yAxis] = axesOf(subject.id);
    const savedHeights = Array.isArray(record.heights)
        ? record.heights.filter((value): value is number => typeof value === 'number' && Number.isFinite(value))
        : [];
    const heights =
        savedHeights.length === n
            ? savedHeights.map((value) => Math.min(yAxis.domain[1], Math.max(yAxis.domain[0], value)))
            : drawPairs(subject.id, n, seed).map((pair) => pair.y);
    const size = number(record.size, defaults.size);

    return {
        step: Math.round(Math.min(FREEDOM_STEPS - 1, Math.max(0, number(record.step, 0)))),
        critter: subject.id,
        n,
        locked: Math.round(Math.min(n - 1, Math.max(0, number(record.locked, n - 1)))),
        seed,
        values,
        heights,
        size: SAMPLE_SIZES.includes(size) ? size : defaults.size,
    };
}

export function serializeFreedomState(state: FreedomState): Record<string, string | number | number[]> {
    return { version: FREEDOM_STATE_VERSION, ...state };
}

type Pair = { x: number; y: number };

// Pairs scattered around a rising line, as on the covariance page.
export function drawPairs(critter: CritterId, n: number, seed: number): Pair[] {
    return pairsOf({ step: 0, critter, n, left: 0.25, right: 0.75, scatter: 0.12, seed });
}

// The least-squares line through the pairs.
export function fitLine(pairs: Pair[]): { intercept: number; slope: number } {
    const n = pairs.length;
    const mx = pairs.reduce((sum, pair) => sum + pair.x, 0) / n;
    const my = pairs.reduce((sum, pair) => sum + pair.y, 0) / n;
    const sxy = pairs.reduce((sum, pair) => sum + (pair.x - mx) * (pair.y - my), 0);
    const sxx = pairs.reduce((sum, pair) => sum + (pair.x - mx) ** 2, 0);
    const slope = sxx > 0 ? sxy / sxx : 0;

    return { intercept: my - slope * mx, slope };
}

// The two points a fitted line pins down: the leftmost and rightmost, whose
// horizontal positions always differ.
export function lockedPair(pairs: Pair[]): [number, number] {
    const order = pairs.map((pair, i) => [pair.x, i] as const).sort((a, b) => a[0] - b[0] || a[1] - b[1]);

    return [order[0][1], order[order.length - 1][1]];
}

// Moves one free point up or down while the fitted line stays put. A least-squares
// line leaves residuals that sum to zero and are uncorrelated with x, so the two
// locked points take whatever residuals restore both sums. A move that would push
// a locked point off the plot is refused.
export function moveOnLine(critter: CritterId, pairs: Pair[], index: number, y: number): Pair[] {
    const [a, b] = lockedPair(pairs);
    if (index === a || index === b) return pairs;
    const { intercept, slope } = fitLine(pairs);
    const moved = pairs.map((pair, i) => (i === index ? { ...pair, y } : pair));
    const residual = (pair: Pair) => pair.y - (intercept + slope * pair.x);

    let sum = 0;
    let weighted = 0;
    moved.forEach((pair, i) => {
        if (i === a || i === b) return;
        sum += residual(pair);
        weighted += pair.x * residual(pair);
    });
    const xa = moved[a].x;
    const xb = moved[b].x;
    const eb = (xa * sum - weighted) / (xb - xa);
    const ea = -sum - eb;
    moved[a] = { ...moved[a], y: intercept + slope * xa + ea };
    moved[b] = { ...moved[b], y: intercept + slope * xb + eb };

    const [, yAxis] = axesOf(critter);
    const [lo, hi] = yAxis.domain;
    const inside = (pair: Pair) => pair.y >= lo && pair.y <= hi;

    return inside(moved[a]) && inside(moved[b]) ? moved : pairs;
}

// The population on the variance step: normal, centered on the measure's
// range, with an SD of an eighth of it.
export function populationOf(critter: Critter): { mean: number; sd: number } {
    const [lo, hi] = critter.domain;

    return { mean: (lo + hi) / 2, sd: (hi - lo) / 8 };
}

// Many samples of `size` from the population, each with its sum of squares
// divided by n and by n − 1.
export function varianceRuns(critter: Critter, size: number, seed: number) {
    const { mean, sd } = populationOf(critter);
    const random = seeded(seed + 101);
    const normal = () => Math.sqrt(-2 * Math.log(1 - random())) * Math.cos(2 * Math.PI * random());
    const byN = new Float64Array(SAMPLES);
    const byDf = new Float64Array(SAMPLES);

    for (let s = 0; s < SAMPLES; s++) {
        const sample = Array.from({ length: size }, () => mean + sd * normal());
        const center = sample.reduce((sum, value) => sum + value, 0) / size;
        const ss = sample.reduce((sum, value) => sum + (value - center) ** 2, 0);
        byN[s] = ss / size;
        byDf[s] = ss / (size - 1);
    }

    return { byN, byDf, variance: sd ** 2 };
}
