// State, data, and arithmetic for the standard deviation page. The data set is
// small (at most 100 values), so the sums run here in the browser.
import { cleanHeight } from '@/lib/populations';

export type CritterId = 'people' | 'lobsters' | 'cats' | 'snails' | 'cacti';

// One thing to measure about a subject, with a believable range for it.
export interface Measure {
    id: string;
    // A noun for the axis and the picker, such as "height".
    measure: string;
    unit: string;
    // The number line's range, and the grid every value snaps to.
    domain: [number, number];
    step: number;
    digits: number;
}

export interface Subject {
    id: CritterId;
    one: string;
    many: string;
    measures: Measure[];
}

// A subject with one of its measures chosen: what the charts draw.
export type Critter = Omit<Subject, 'measures'> & Measure & { measureId: string };

const m = (id: string, unit: string, domain: [number, number], step: number, measure = id): Measure => ({
    id,
    measure,
    unit,
    domain,
    step,
    digits: step < 1 ? 1 : 0,
});

// The ranges are made up, but in a believable range for each subject.
export const SUBJECTS: Subject[] = [
    {
        id: 'people',
        one: 'person',
        many: 'people',
        measures: [
            m('height', 'cm', [145, 195], 1),
            m('weight', 'kg', [45, 115], 1),
            m('sleep', 'hours', [4, 11], 0.5),
        ],
    },
    {
        id: 'lobsters',
        one: 'lobster',
        many: 'lobsters',
        measures: [m('length', 'cm', [20, 50], 1), m('weight', 'kg', [0.4, 2], 0.1)],
    },
    {
        id: 'cats',
        one: 'cat',
        many: 'cats',
        measures: [m('weight', 'kg', [2.5, 7.5], 0.1), m('sleep', 'hours', [9, 21], 0.5)],
    },
    {
        id: 'snails',
        one: 'snail',
        many: 'snails',
        measures: [m('speed', 'cm/min', [1, 11], 0.1), m('shell', 'mm', [20, 45], 1, 'shell width')],
    },
    {
        id: 'cacti',
        one: 'cactus',
        many: 'cacti',
        measures: [m('height', 'cm', [10, 110], 1), m('age', 'years', [1, 51], 1)],
    },
];

export const subjectById = (id: CritterId) => SUBJECTS.find((subject) => subject.id === id) ?? SUBJECTS[0];

// The subject with the named measure, or its first measure when it has none by that name.
export function critterOf(id: CritterId, measureId: string): Critter {
    const { measures, ...subject } = subjectById(id);
    const measure = measures.find((candidate) => candidate.id === measureId) ?? measures[0];

    return { ...subject, ...measure, id: subject.id, measureId: measure.id };
}

export const SIZES = [1, 5, 10, 25, 50, 100];
export const DEFAULT_SIZE = 10;
export const MAX_SIZE = 100;

// The drawn distribution: bar heights from 0 to 1 across the number line.
export const BINS = 20;
export const flatShape = () => Array.from({ length: BINS }, () => 0.5);
// A bell curve centered on the number line, with three standard deviations
// either side, so its tails just reach the ends.
export const normalShape = () =>
    Array.from({ length: BINS }, (_, bin) => {
        const z = ((bin + 0.5) / BINS - 0.5) * 6;

        return cleanHeight(0.9 * Math.exp((-z * z) / 2));
    });
export const isFlat = (shape: number[]) => shape.every((height) => height === shape[0]);

export interface SpreadState {
    step: number;
    critter: CritterId;
    measure: string;
    shape: number[];
    values: number[];
    // True while the values sit evenly through the drawn shape, rather than
    // drawn at random or dragged by hand.
    even: boolean;
    // The shape random draws come from. Once values are drawn or dragged, the
    // drawing shows their histogram instead, and this keeps the shape they
    // came from, so repeated draws don't drift.
    source?: number[];
}

export const SPREAD_STEPS = 5;
export const SPREAD_STATE_VERSION = 3;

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

// `n` values spread evenly through the shape: one sits where (k − ½)/n of the
// shape's area lies to its left, for each k. A flat shape gives evenly spaced
// values. They come in a shuffled order, as data collected one at a time
// would, but the same order every time for a given size, so the server and the
// browser agree.
export function evenValues(critter: Critter, shape: number[], n: number): number[] {
    const sorted = Array.from({ length: n }, (_, i) => snap(critter, quantile(critter, shape, (i + 0.5) / n)));

    return shuffle(sorted, seeded(n));
}

// A small seeded generator (mulberry32), for orders that look random but repeat.
export function seeded(seed: number): () => number {
    let state = seed * 2654435761;

    return () => {
        state = (state + 0x6d2b79f5) | 0;
        let t = Math.imul(state ^ (state >>> 15), 1 | state);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;

        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

// The values in a new order (Fisher–Yates).
function shuffle(values: number[], random: () => number): number[] {
    const out = [...values];
    for (let i = out.length - 1; i > 0; i--) {
        const j = Math.floor(random() * (i + 1));
        [out[i], out[j]] = [out[j], out[i]];
    }

    return out;
}

// The values' histogram as a drawn shape: the fullest bin is 0.9 tall.
export function histogramShape(critter: Critter, values: number[]): number[] {
    const [lo, hi] = critter.domain;
    const counts = Array.from({ length: BINS }, () => 0);
    for (const value of values) {
        counts[Math.min(BINS - 1, Math.max(0, Math.floor(((value - lo) / (hi - lo)) * BINS)))] += 1;
    }
    const most = Math.max(1, ...counts);

    return counts.map((count) => cleanHeight((0.9 * count) / most));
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

    const critter = critterOf('lobsters', 'weight');

    return {
        step: 0,
        critter: critter.id,
        measure: critter.measureId,
        shape,
        values: evenValues(critter, shape, DEFAULT_SIZE),
        even: true,
    };
}

// Restores a saved state field by field, falling back to the default for any
// field that is missing or out of range.
export function parseSpreadState(saved: unknown): SpreadState {
    const record = typeof saved === 'object' && saved !== null ? (saved as Record<string, unknown>) : {};
    const subject = SUBJECTS.find((candidate) => candidate.id === record.critter) ?? SUBJECTS[0];
    const critter = critterOf(subject.id, typeof record.measure === 'string' ? record.measure : '');
    const numbers = (value: unknown) =>
        Array.isArray(value)
            ? value.filter((entry): entry is number => typeof entry === 'number' && Number.isFinite(entry))
            : [];
    const savedShape = numbers(record.shape).map(cleanHeight);
    const savedSource = numbers(record.source).map(cleanHeight);
    const shape = savedShape.length === BINS && savedShape.some((height) => height > 0) ? savedShape : flatShape();
    const values = numbers(record.values);
    const usable = values.length >= 1 && values.length <= MAX_SIZE;
    const step = typeof record.step === 'number' && Number.isFinite(record.step) ? record.step : 0;

    return {
        step: Math.round(Math.min(SPREAD_STEPS - 1, Math.max(0, step))),
        critter: critter.id,
        measure: critter.measureId,
        shape,
        values: usable ? values.map((value) => snap(critter, value)) : evenValues(critter, shape, DEFAULT_SIZE),
        even: usable ? record.even === 1 || record.even === true : true,
        source:
            usable && savedSource.length === BINS && savedSource.some((height) => height > 0) ? savedSource : undefined,
    };
}

export function serializeSpreadState(state: SpreadState): Record<string, string | number | number[]> {
    return {
        version: SPREAD_STATE_VERSION,
        step: state.step,
        critter: state.critter,
        measure: state.measure,
        shape: state.shape,
        ...(state.source ? { source: state.source } : {}),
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
