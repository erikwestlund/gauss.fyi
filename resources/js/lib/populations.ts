// The populations on the "averages" page. Each is a histogram on equal-width
// bins: published bracket counts spread evenly within each bracket, which is
// exactly how the engine samples (a bin by its weight, then a uniform point in it).
import type { ReferenceId } from '@/lib/references';

export type PopulationId = 'commute' | 'income' | 'lead';
export type ShapeId = 'flat' | 'humps' | 'spike' | 'lol';

interface Bracket {
    from: number;
    to: number;
    count: number;
}

export interface Population {
    id: PopulationId;
    label: string;
    // The data's source. A made-up population has none.
    source?: ReferenceId;
    // The value of one member, as in "the commute time of one worker".
    quantity: { one: string; many: string };
    member: { one: string; many: string };
    // Whose value a dot stands for: "worker's commute time" and "workers' commute times".
    valueOf: { one: string; many: string };
    // The unit in words, such as "minutes".
    unit: string;
    lo: number;
    hi: number;
    // Bar heights from 0 to 1, one per bin. The tallest bin of the data is 0.9.
    heights: number[];
    format: (value: number, places?: number) => string;
    // Decimal places for a mean or an average.
    digits: number;
}

// The tallest bin of the original data, leaving room to draw higher.
const DATA_PEAK = 0.9;

// Spreads each bracket's count evenly over the bins it covers. Bin edges line
// up with bracket edges, so no count is split unevenly.
function binned(brackets: Bracket[], width: number): number[] {
    const lo = brackets[0].from;
    const hi = brackets[brackets.length - 1].to;
    const counts = Array.from({ length: Math.round((hi - lo) / width) }, (_, bin) => {
        const middle = lo + (bin + 0.5) * width;
        const bracket = brackets.find((b) => middle > b.from && middle < b.to);

        return bracket ? (bracket.count * width) / (bracket.to - bracket.from) : 0;
    });
    const peak = Math.max(...counts);

    return counts.map((count) => (DATA_PEAK * count) / peak);
}

const brackets = (edges: number[], counts: number[]): Bracket[] =>
    counts.map((count, i) => ({ from: edges[i], to: edges[i + 1], count }));

// ACS 2025 1-year estimates, table B08303, United States: workers 16 years and
// over who did not work from home, by travel time to work. The last bracket,
// "90 or more minutes", is spread over 90 to 120 minutes.
const COMMUTE = brackets(
    [0, 5, 10, 15, 20, 25, 30, 35, 40, 45, 60, 90, 120],
    [
        3_944_569, 13_254_656, 18_492_055, 21_567_485, 20_084_377, 10_137_366, 19_662_888, 4_996_250, 5_930_301,
        12_174_408, 9_269_392, 4_412_313,
    ],
);

// ACS 2025 1-year estimates, table B19001, United States: households by income
// in the past 12 months. The last bracket, "$200,000 or more", is spread over
// $200,000 to $500,000. That upper limit puts the simulated mean near the mean
// of $118,740 that table B19025's aggregate income implies.
const INCOME = brackets(
    [0, 10, 15, 20, 25, 30, 35, 40, 45, 50, 60, 75, 100, 125, 150, 200, 500].map((thousands) => thousands * 1000),
    [
        6_907_494, 4_122_559, 3_562_681, 4_134_814, 3_798_283, 4_244_777, 4_115_542, 4_418_938, 4_088_045, 8_349_679,
        12_163_886, 16_814_245, 13_869_394, 10_149_590, 13_521_827, 19_801_668,
    ],
);

// NHANES August 2021–August 2023, file PBCD_L, variable LBXBPB (blood lead,
// µg/dL): 7,586 participants weighted by the phlebotomy weight WTPH2YR, in
// bins of 0.1 µg/dL from 0 to 5. The 0.6% of the weighted sample at 5 µg/dL
// or more (the maximum is 48.07) is left out. Each number is a weighted count.
const LEAD = [
    272_808, 9_570_734, 37_469_884, 42_493_279, 40_870_616, 33_726_922, 27_056_102, 23_175_776, 19_159_048, 14_996_170,
    11_989_720, 10_478_502, 7_076_539, 6_374_364, 6_070_202, 3_966_180, 3_900_691, 2_543_332, 1_997_253, 2_083_779,
    2_077_196, 1_489_974, 1_632_514, 1_150_021, 681_371, 1_053_029, 512_405, 887_995, 241_177, 633_543, 345_195,
    688_212, 161_681, 353_492, 425_831, 258_940, 57_898, 150_896, 171_878, 157_577, 69_911, 155_330, 465_336, 30_991,
    132_416, 93_581, 311_686, 25_547, 98_714, 139_734,
].map((count, bin) => ({ from: bin / 10, to: (bin + 1) / 10, count }));

// A shape that spells LOL, as 120 heights across the axis. Each L is a tall
// narrow stem with a low foot to its right. The O is a wide block with rounded
// top corners. It is drawn on the current population's axis like the other shapes.
const LOL_STEM = 0.95;
const LOL_FOOT = 0.2;
const O_WIDTH = 29;
// The corners round over this many bins and drop this share of the height at the edge.
const O_CORNER = 6;
const O_CORNER_DROP = 0.45;
const roundedBlock = (width: number, height: number) =>
    Array.from({ length: width }, (_, i) => {
        const fromEdge = Math.min(i, width - 1 - i) + 0.5;
        if (fromEdge >= O_CORNER) return height;
        const dx = (O_CORNER - fromEdge) / O_CORNER;
        return height * (1 - O_CORNER_DROP * (1 - Math.sqrt(1 - dx * dx)));
    });
const run = (width: number, height: number) => Array.from({ length: width }, () => height);
const LOL = [
    ...run(9, 0),
    ...run(7, LOL_STEM),
    ...run(17, LOL_FOOT),
    ...run(10, 0),
    ...roundedBlock(O_WIDTH, LOL_STEM),
    ...run(10, 0),
    ...run(7, LOL_STEM),
    ...run(17, LOL_FOOT),
    ...run(14, 0),
];

export const POPULATIONS: Population[] = [
    {
        id: 'commute',
        label: 'Commute times',
        source: 'acsTravelTime2025',
        quantity: { one: 'commute time', many: 'commute times' },
        member: { one: 'worker', many: 'workers' },
        valueOf: { one: "worker's commute time", many: "workers' commute times" },
        unit: 'minutes',
        lo: 0,
        hi: 120,
        heights: binned(COMMUTE, 5),
        format: (value, places = 1) => `${value.toFixed(places)} min`,
        digits: 1,
    },
    {
        id: 'income',
        label: 'Household income',
        source: 'acsHouseholdIncome2025',
        quantity: { one: 'income', many: 'incomes' },
        member: { one: 'household', many: 'households' },
        valueOf: { one: "household's income", many: "households' incomes" },
        unit: 'dollars',
        lo: 0,
        hi: 500_000,
        heights: binned(INCOME, 5000),
        format: (value) => `${value < 0 ? '−' : ''}$${Math.abs(Math.round(value)).toLocaleString('en-US')}`,
        digits: 0,
    },
    {
        id: 'lead',
        label: 'Blood lead',
        source: 'nhanesBloodLead2023',
        quantity: { one: 'blood lead level', many: 'blood lead levels' },
        member: { one: 'person', many: 'people' },
        valueOf: { one: "person's blood lead level", many: "people's blood lead levels" },
        unit: 'µg/dL',
        lo: 0,
        hi: 5,
        heights: binned(LEAD, 0.1),
        format: (value, places = 2) => `${value.toFixed(places)} µg/dL`,
        digits: 2,
    },
];

export const DATA_POPULATIONS = POPULATIONS;

export function population(id: PopulationId): Population {
    return POPULATIONS.find((p) => p.id === id) ?? POPULATIONS[0];
}

export const SHAPES: { id: ShapeId; label: string }[] = [
    { id: 'flat', label: 'Flat' },
    { id: 'humps', label: 'Two humps' },
    { id: 'spike', label: 'One spike' },
    { id: 'lol', label: 'LOL' },
];

// An abstract shape on a population's own axis, as bar heights.
export function shapeHeights(shape: ShapeId, bins: number): number[] {
    const at = (bin: number) => (bin + 0.5) / bins;
    const bump = (x: number, center: number, spread: number) => Math.exp(-0.5 * ((x - center) / spread) ** 2);

    switch (shape) {
        case 'flat':
            return Array.from({ length: bins }, () => 0.5);
        case 'humps':
            return Array.from({ length: bins }, (_, bin) => {
                const height = 0.9 * bump(at(bin), 0.2, 0.06) + 0.6 * bump(at(bin), 0.78, 0.07);
                return height < MIN_HEIGHT ? 0 : round(height);
            });
        case 'spike':
            return Array.from({ length: bins }, (_, bin) => (bin === Math.floor(bins * 0.7) ? 1 : 0));
        case 'lol':
            return resample(LOL, bins);
    }
}

// Averages a profile over each of `bins` equal spans, so it fits any population's bins.
function resample(profile: number[], bins: number): number[] {
    return Array.from({ length: bins }, (_, bin) => {
        const from = (bin * profile.length) / bins;
        const to = ((bin + 1) * profile.length) / bins;
        let total = 0;
        for (let i = Math.floor(from); i < Math.ceil(to); i++) {
            total += profile[i] * (Math.min(to, i + 1) - Math.max(from, i));
        }
        const height = total / (to - from);
        return height < MIN_HEIGHT ? 0 : round(height);
    });
}

// Heights below this are drawn and stored as 0, so a bin is either visible or empty.
export const MIN_HEIGHT = 0.02;

const round = (height: number) => Math.round(height * 1000) / 1000;

// A drawn height: between 0 and 1, to three decimals, and 0 when too small to see.
export function cleanHeight(height: number): number {
    if (!Number.isFinite(height) || height < MIN_HEIGHT) return 0;

    return round(Math.min(1, height));
}

export const SAMPLE_SIZE = { label: 'Sample size', min: 1, max: 400, default: 10, log: true };
export const SAMPLE_SIZE_PRESETS = [1, 2, 5, 10, 30, 100];
// Each is four times the one before, so each halves the standard error.
export const QUADRUPLING_PRESETS = [1, 4, 16, 64, 256];
export const SAMPLES = {
    label: 'Samples',
    min: 1000,
    max: 10_000_000,
    default: 10_000,
    log: true,
    presets: [1000, 10_000, 100_000, 1_000_000, 10_000_000],
};

export interface SamplingState {
    population: PopulationId;
    // Bar heights the reader drew, or null for the population's original data.
    heights: number[] | null;
    // Values in each sample.
    k: number;
    // Samples, each contributing one average.
    n: number;
    step: number;
}

export const SAMPLING_STATE_VERSION = 2;
export const SAMPLING_STEPS = 13;
// Where each step of version 1's eight-step walkthrough is now.
const STEPS_FROM_V1 = [0, 1, 2, 4, 5, 6, 7, 12];

export function defaultSamplingState(): SamplingState {
    return { population: 'commute', heights: null, k: SAMPLE_SIZE.default, n: SAMPLES.default, step: 0 };
}

// The heights to draw and sample from: the reader's, or the original data.
export function heightsOf(state: Pick<SamplingState, 'population' | 'heights'>): number[] {
    return state.heights ?? population(state.population).heights;
}

// Restores a saved state field by field, as `parseState` does for the first
// concept. Drawn heights must fit the population's bins and leave some weight.
export function parseSamplingState(saved: unknown): SamplingState {
    const record = typeof saved === 'object' && saved !== null ? (saved as Record<string, unknown>) : {};
    const chosen = POPULATIONS.find((p) => p.id === record.population) ?? POPULATIONS[0];
    const step = clampInt(record.step, 0, SAMPLING_STEPS - 1, 0);

    return {
        population: chosen.id,
        heights: parseHeights(record.heights, chosen.heights.length),
        k: clampInt(record.k, SAMPLE_SIZE.min, SAMPLE_SIZE.max, SAMPLE_SIZE.default),
        n: clampInt(record.n, SAMPLES.min, SAMPLES.max, SAMPLES.default),
        step: record.version === 1 ? (STEPS_FROM_V1[step] ?? 0) : step,
    };
}

export function serializeSamplingState(state: SamplingState): Record<string, string | number | number[] | null> {
    return { version: SAMPLING_STATE_VERSION, ...state };
}

function parseHeights(saved: unknown, bins: number): number[] | null {
    if (!Array.isArray(saved) || saved.length !== bins) return null;
    const heights = saved.map((height) => (typeof height === 'number' ? cleanHeight(Math.max(0, height)) : 0));

    return heights.some((height) => height > 0) ? heights : null;
}

function clampInt(value: unknown, min: number, max: number, fallback: number): number {
    if (typeof value !== 'number' || !Number.isFinite(value)) return fallback;
    return Math.min(max, Math.max(min, Math.round(value)));
}

// Mean, SD, skewness, and excess kurtosis: 0 and 0 for a normal distribution.
export interface Shape {
    mean: number;
    sd: number;
    skewness: number;
    kurtosis: number;
}

// Running sums of x to x⁴ over a prefix of an array, extended as the prefix
// grows, like RunningMoments with the fourth moment added. The values are
// centered near 0, so the sums stay accurate.
export class RunningShape {
    private values: Float64Array | undefined;
    private n = 0;
    private sums = [0, 0, 0, 0];

    of(values: Float64Array, count: number): Shape | undefined {
        const n = Number.isFinite(count) ? Math.min(Math.max(0, Math.floor(count)), values.length) : 0;
        if (values !== this.values || n < this.n || !Number.isFinite(this.sums[3])) {
            this.values = values;
            this.n = 0;
            this.sums = [0, 0, 0, 0];
        }
        for (let i = this.n; i < n; i++) {
            const x = values[i];
            const x2 = x * x;
            this.sums[0] += x;
            this.sums[1] += x2;
            this.sums[2] += x2 * x;
            this.sums[3] += x2 * x2;
        }
        this.n = n;
        if (n < 4) return undefined;

        const [m1, r2, r3, r4] = this.sums.map((sum) => sum / n);
        const m2 = r2 - m1 * m1;
        const m3 = r3 - 3 * m1 * r2 + 2 * m1 ** 3;
        const m4 = r4 - 4 * m1 * r3 + 6 * m1 * m1 * r2 - 3 * m1 ** 4;

        return {
            mean: m1,
            sd: Math.sqrt(Math.max(0, (m2 * n) / (n - 1))),
            skewness: m2 > 0 ? m3 / m2 ** 1.5 : 0,
            kurtosis: m2 > 0 ? m4 / (m2 * m2) - 3 : 0,
        };
    }
}

// How many of the first `count` values are within ±limit, counted once per
// value as the prefix grows. Each value is a sample's t statistic, so this is
// how many intervals x̄ ± limit·s/√n contain μ.
export class RunningCoverage {
    private values: Float64Array | undefined;
    private limit = 0;
    private n = 0;
    private inside = 0;

    of(values: Float64Array, count: number, limit: number): number {
        const n = Math.min(Math.max(0, Math.floor(count)), values.length);
        if (values !== this.values || limit !== this.limit || n < this.n) {
            this.values = values;
            this.limit = limit;
            this.n = 0;
            this.inside = 0;
        }
        for (let i = this.n; i < n; i++) if (Math.abs(values[i]) <= limit) this.inside++;
        this.n = n;

        return this.inside;
    }
}
