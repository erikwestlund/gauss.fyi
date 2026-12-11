// State and arithmetic for the degrees of freedom page: a few critters whose
// mean is fixed, so every value but one can move and the last is forced.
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
export const FREEDOM_STEPS = 1;
export const FREEDOM_STATE_VERSION = 1;

export interface FreedomState {
    step: number;
    critter: CritterId;
    n: number;
    // The critter whose value the mean forces.
    locked: number;
    seed: number;
    values: number[];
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

    return { step: 0, critter, n, locked: n - 1, seed, values: drawValues(measureOf(critter), n, seed) };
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

    return {
        step: Math.round(Math.min(FREEDOM_STEPS - 1, Math.max(0, number(record.step, 0)))),
        critter: subject.id,
        n,
        locked: Math.round(Math.min(n - 1, Math.max(0, number(record.locked, n - 1)))),
        seed,
        values,
    };
}

export function serializeFreedomState(state: FreedomState): Record<string, string | number | number[]> {
    return { version: FREEDOM_STATE_VERSION, ...state };
}
