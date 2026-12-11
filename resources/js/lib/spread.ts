// State, data, and arithmetic for the standard deviation page. The data set is
// small (at most 30 values), so the sums run here in the browser.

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
    // Where random draws center, and how far they typically fall from it.
    center: number;
    spread: number;
}

export const CRITTERS: Critter[] = [
    {
        id: 'people',
        one: 'person',
        many: 'people',
        measure: 'height',
        unit: 'cm',
        domain: [140, 200],
        step: 1,
        digits: 0,
        center: 170,
        spread: 8,
    },
    {
        id: 'lobsters',
        one: 'lobster',
        many: 'lobsters',
        measure: 'weight',
        unit: 'kg',
        domain: [0, 2.5],
        step: 0.1,
        digits: 1,
        center: 1.2,
        spread: 0.3,
    },
    {
        id: 'cats',
        one: 'cat',
        many: 'cats',
        measure: 'daily sleep',
        unit: 'hours',
        domain: [8, 22],
        step: 0.5,
        digits: 1,
        center: 15,
        spread: 2,
    },
    {
        id: 'snails',
        one: 'snail',
        many: 'snails',
        measure: 'speed',
        unit: 'cm/min',
        domain: [0, 12],
        step: 0.1,
        digits: 1,
        center: 6,
        spread: 1.6,
    },
    {
        id: 'cacti',
        one: 'cactus',
        many: 'cacti',
        measure: 'height',
        unit: 'cm',
        domain: [0, 120],
        step: 1,
        digits: 0,
        center: 60,
        spread: 16,
    },
];

export const critterById = (id: CritterId) => CRITTERS.find((critter) => critter.id === id) ?? CRITTERS[0];

export const SIZE = { min: 2, max: 30, default: 5 };

export interface SpreadState {
    step: number;
    critter: CritterId;
    values: number[];
    // True while the values are still the evenly spaced starting set.
    even: boolean;
}

export const SPREAD_STEPS = 1;
export const SPREAD_STATE_VERSION = 1;

// Rounds to the critter's grid and keeps the value on the number line.
export function snap(critter: Critter, value: number): number {
    const [lo, hi] = critter.domain;
    const snapped = Math.round(value / critter.step) * critter.step;

    return Number(Math.min(hi, Math.max(lo, snapped)).toFixed(critter.digits));
}

// `n` values spaced evenly two typical distances either side of the center.
export function evenValues(critter: Critter, n: number): number[] {
    const lo = critter.center - 2 * critter.spread;
    const hi = critter.center + 2 * critter.spread;

    return Array.from({ length: n }, (_, i) =>
        snap(critter, n === 1 ? critter.center : lo + ((hi - lo) * i) / (n - 1)),
    );
}

// One draw from a bell curve around the critter's center (Box–Muller).
export function randomValue(critter: Critter, random: () => number = Math.random): number {
    const u = 1 - random();
    const v = random();
    const z = Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);

    return snap(critter, critter.center + critter.spread * z);
}

// Moves values to another critter, keeping each one's place relative to the
// typical spread, so the data keeps its shape.
export function convertValues(values: number[], from: Critter, to: Critter): number[] {
    return values.map((value) => snap(to, to.center + ((value - from.center) / from.spread) * to.spread));
}

export function defaultSpreadState(): SpreadState {
    return {
        step: 0,
        critter: 'people',
        values: evenValues(CRITTERS[0], SIZE.default),
        even: true,
    };
}

// Restores a saved state field by field, falling back to the default for any
// field that is missing or out of range.
export function parseSpreadState(saved: unknown): SpreadState {
    const record = typeof saved === 'object' && saved !== null ? (saved as Record<string, unknown>) : {};
    const defaults = defaultSpreadState();
    const critter = CRITTERS.find((candidate) => candidate.id === record.critter) ?? CRITTERS[0];
    const values = Array.isArray(record.values)
        ? record.values.filter((value): value is number => typeof value === 'number' && Number.isFinite(value))
        : [];
    const usable = values.length >= SIZE.min && values.length <= SIZE.max;
    const step = typeof record.step === 'number' && Number.isFinite(record.step) ? record.step : 0;

    return {
        step: Math.round(Math.min(SPREAD_STEPS - 1, Math.max(0, step))),
        critter: critter.id,
        values: usable ? values.map((value) => snap(critter, value)) : evenValues(critter, defaults.values.length),
        even: usable ? record.even === 1 || record.even === true : true,
    };
}

export function serializeSpreadState(state: SpreadState): Record<string, string | number | number[]> {
    return {
        version: SPREAD_STATE_VERSION,
        step: state.step,
        critter: state.critter,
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
