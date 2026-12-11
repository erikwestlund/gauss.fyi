// State, data, and arithmetic for the standard deviation page. The data set is
// small (at most 25 values), so the sums run here in the browser.
import { cleanHeight } from '@/lib/populations';

export type CritterId = 'people' | 'lobsters' | 'cats' | 'snails' | 'cacti';

export interface Critter {
    id: CritterId;
    one: string;
    many: string;
    // What is measured, as a noun ("height") and its unit ("cm").
    measure: string;
    unit: string;
    // The number line's range, and the grid every value snaps to.
    domain: [number, number];
    step: number;
    digits: number;
}

export const CRITTERS: Critter[] = [
    {
        id: 'people',
        one: 'person',
        many: 'people',
        measure: 'height',
        unit: 'cm',
        domain: [145, 195],
        step: 1,
        digits: 0,
    },
    {
        id: 'lobsters',
        one: 'lobster',
        many: 'lobsters',
        measure: 'weight',
        unit: 'kg',
        domain: [0.4, 2],
        step: 0.1,
        digits: 1,
    },
    {
        id: 'cats',
        one: 'cat',
        many: 'cats',
        measure: 'daily sleep',
        unit: 'hours',
        domain: [9, 21],
        step: 0.5,
        digits: 1,
    },
    {
        id: 'snails',
        one: 'snail',
        many: 'snails',
        measure: 'speed',
        unit: 'cm/min',
        domain: [1, 11],
        step: 0.1,
        digits: 1,
    },
    { id: 'cacti', one: 'cactus', many: 'cacti', measure: 'height', unit: 'cm', domain: [10, 110], step: 1, digits: 0 },
];

export const critterById = (id: CritterId) => CRITTERS.find((critter) => critter.id === id) ?? CRITTERS[0];

export const SIZES = [1, 5, 10, 25];
export const DEFAULT_SIZE = 5;
export const MAX_SIZE = 25;

// The drawn distribution: bar heights from 0 to 1 across the number line.
export const BINS = 20;
export const flatShape = () => Array.from({ length: BINS }, () => 0.5);
export const isFlat = (shape: number[]) => shape.every((height) => height === shape[0]);

export interface SpreadState {
    step: number;
    critter: CritterId;
    shape: number[];
    values: number[];
    // True while the values sit evenly through the drawn shape, rather than
    // drawn at random or dragged by hand.
    even: boolean;
}

export const SPREAD_STEPS = 1;
export const SPREAD_STATE_VERSION = 2;

// Rounds to the critter's grid and keeps the value on the number line.
export function snap(critter: Critter, value: number): number {
    const [lo, hi] = critter.domain;
    const snapped = Math.round(value / critter.step) * critter.step;

    return Number(Math.min(hi, Math.max(lo, snapped)).toFixed(critter.digits));
}

// The value below which a share `p` of the drawn shape's area lies.
function quantile(critter: Critter, shape: number[], p: number): number {
    const [lo, hi] = critter.domain;
    const total = shape.reduce((sum, height) => sum + height, 0);
    if (total <= 0) return lo + p * (hi - lo);
    let target = p * total;
    for (let bin = 0; bin < shape.length; bin++) {
        if (shape[bin] > 0 && target <= shape[bin]) {
            return lo + ((bin + target / shape[bin]) / shape.length) * (hi - lo);
        }
        target -= shape[bin];
    }

    return hi;
}

// `n` values spread evenly through the shape: the k-th sits where (k − ½)/n of
// the shape's area lies to its left. A flat shape gives evenly spaced values.
export function evenValues(critter: Critter, shape: number[], n: number): number[] {
    return Array.from({ length: n }, (_, i) => snap(critter, quantile(critter, shape, (i + 0.5) / n)));
}

// `n` values drawn at random from the shape.
export function randomValues(critter: Critter, shape: number[], n: number, random: () => number = Math.random) {
    return Array.from({ length: n }, () => snap(critter, quantile(critter, shape, random())));
}

// Moves values to another critter's number line, keeping each one's place on it.
export function convertValues(values: number[], from: Critter, to: Critter): number[] {
    const [a, b] = from.domain;
    const [c, d] = to.domain;

    return values.map((value) => snap(to, c + ((value - a) / (b - a)) * (d - c)));
}

export function defaultSpreadState(): SpreadState {
    const shape = flatShape();

    return { step: 0, critter: 'people', shape, values: evenValues(CRITTERS[0], shape, DEFAULT_SIZE), even: true };
}

// Restores a saved state field by field, falling back to the default for any
// field that is missing or out of range.
export function parseSpreadState(saved: unknown): SpreadState {
    const record = typeof saved === 'object' && saved !== null ? (saved as Record<string, unknown>) : {};
    const critter = CRITTERS.find((candidate) => candidate.id === record.critter) ?? CRITTERS[0];
    const numbers = (value: unknown) =>
        Array.isArray(value)
            ? value.filter((entry): entry is number => typeof entry === 'number' && Number.isFinite(entry))
            : [];
    const savedShape = numbers(record.shape).map(cleanHeight);
    const shape = savedShape.length === BINS && savedShape.some((height) => height > 0) ? savedShape : flatShape();
    const values = numbers(record.values);
    const usable = values.length >= 1 && values.length <= MAX_SIZE;
    const step = typeof record.step === 'number' && Number.isFinite(record.step) ? record.step : 0;

    return {
        step: Math.round(Math.min(SPREAD_STEPS - 1, Math.max(0, step))),
        critter: critter.id,
        shape,
        values: usable ? values.map((value) => snap(critter, value)) : evenValues(critter, shape, DEFAULT_SIZE),
        even: usable ? record.even === 1 || record.even === true : true,
    };
}

export function serializeSpreadState(state: SpreadState): Record<string, string | number | number[]> {
    return {
        version: SPREAD_STATE_VERSION,
        step: state.step,
        critter: state.critter,
        shape: state.shape,
        values: state.values,
        even: state.even ? 1 : 0,
    };
}

export const mean = (values: number[]) => values.reduce((sum, value) => sum + value, 0) / values.length;

// A number with a fixed number of decimals and a true minus sign.
export function fixed(value: number, places: number): string {
    const text = value.toFixed(places);

    return Number(text) === 0 ? text.replace('-', '') : text.replace('-', '−');
}
