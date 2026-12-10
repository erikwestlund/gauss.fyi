// The three simulations on the "normal in nature" page. Each is the same
// additive process with different units and a different kind of nudge:
//
//   value = center + noise + scale·(X₁ − μ) + … + scale·(X_k − μ)

export type ExampleId = 'genetics' | 'diffusion' | 'measurement';
export type Shock = 'coin' | 'uniform';

interface Range {
    label: string;
    min: number;
    max: number;
    default: number;
    step?: number;
    // One-tap values shown beside the slider.
    presets: number[];
    // A log slider, for counts that span several powers of ten.
    log?: boolean;
}

export interface Example {
    id: ExampleId;
    title: string;
    scenario: string;
    shock: Shock;
    // How many shocks the engine draws for setting k: one per source of error or
    // time step, two per gene (one copy from each parent).
    shocks: (k: number) => number;
    center: number;
    // Size of each shock for setting k. Genetics keeps the total spread fixed so only the shape changes.
    scale: (k: number) => number;
    noiseSd: number;
    unit: string;
    digits: number;
    // The x axis for k nudges. Genetics and diffusion keep one fixed
    // axis, so piles grow and spread; measurement zooms to fit the spread.
    axis: (k: number) => Axis;
    k: Range;
    n: Range;
    item: { one: string; many: string };
    part: { one: string; many: string };
    formula: (k: number) => string;
    rules: (k: number) => string[];
}

// Height for adult women: a mean of 163 cm (women in Italy, silventoinen2003),
// an SD of 7 cm (a modeling choice), 80% of the variance genetic (within the
// 68–84% twin-study range for women, silventoinen2003) and 20% environmental,
// spread over about 12,000 variants (12,111 mapped by yengo2022).
export const HEIGHT = {
    mean: 163,
    sd: 7,
    geneticSd: 7 * Math.sqrt(0.8),
    environmentSd: 7 * Math.sqrt(0.2),
    variants: 12_000,
};

// How much one copy of one variant shifts height, in cm, when k variants
// share the genetic variance equally: 2k copies, each ±s, so 2k·s² = geneticSd².
export const perCopyEffect = (k: number) => HEIGHT.geneticSd / Math.sqrt(2 * k);

// Effects under a centimeter read better in millimeters.
export function formatEffect(cm: number): string {
    return cm < 1 ? `${(cm * 10).toFixed(cm < 0.1 ? 2 : 1)} mm` : `${cm.toFixed(2)} cm`;
}

export interface Axis {
    domain: [number, number];
}

const fixedAxis = (domain: [number, number]) => (): Axis => ({ domain });

// About ±4.5 SD, rounded out to a half unit.
function fittedAxis(sd: number): Axis {
    const half = Math.max(1, Math.ceil(4.5 * sd * 2) / 2);

    return { domain: [-half, half] };
}

// The sources of error named in the measurement walkthrough, after Hagen's "elementary errors".
export const ERROR_SOURCES = [
    'Air shimmer',
    'Telescope mount',
    'Clock timing',
    "Observer's reaction",
    'Lens and mirror',
    'Temperature',
];

export const EXAMPLES: Example[] = [
    {
        id: 'genetics',
        title: 'Genetics',
        scenario: "A person's height adds up small effects from thousands of genetic variants and their environment.",
        shock: 'coin',
        shocks: (k) => 2 * k,
        center: HEIGHT.mean,
        scale: perCopyEffect,
        noiseSd: HEIGHT.environmentSd,
        unit: 'cm',
        digits: 0,
        axis: fixedAxis([130, 200]),
        k: {
            label: 'Variants',
            min: 1,
            max: 25_000,
            default: HEIGHT.variants,
            log: true,
            presets: [1, 2, 10, 100, 1000, HEIGHT.variants],
        },
        n: {
            label: 'People',
            min: 1000,
            max: 10_000_000,
            default: 10_000,
            log: true,
            presets: [1000, 10_000, 100_000, 1_000_000, 10_000_000],
        },
        item: { one: 'person', many: 'people' },
        part: { one: 'variant', many: 'variants' },
        formula: (k) =>
            String.raw`\text{height} = ${HEIGHT.mean} + \text{variant}_1 + \cdots + \text{variant}_{${k.toLocaleString()}} + \text{environment}`,
        rules: (k) => [
            `Each copy of a variant adds or subtracts ${formatEffect(perCopyEffect(k))} with equal chance.`,
            `Environment adds normal variation with a standard deviation of ${HEIGHT.environmentSd.toFixed(1)} cm.`,
        ],
    },
    {
        id: 'measurement',
        title: 'Measurement',
        scenario:
            "Each measurement of a star's position adds up many small errors from the instrument, the air, and the observer.",
        shock: 'uniform',
        shocks: (k) => k,
        center: 0,
        scale: () => 1,
        noiseSd: 0,
        unit: '″',
        digits: 2,
        axis: (k) => fittedAxis(Math.sqrt(k / 12)),
        k: { label: 'Sources of error', min: 1, max: 50, default: 6, presets: [1, 2, 3, 6, 12, 50] },
        n: {
            label: 'Sightings',
            min: 1000,
            max: 10_000_000,
            default: 5000,
            log: true,
            presets: [1000, 10_000, 100_000, 1_000_000, 10_000_000],
        },
        item: { one: 'sighting', many: 'sightings' },
        part: { one: 'error', many: 'errors' },
        formula: (k) => String.raw`\text{error} = e_1 + \cdots + e_{${k}}`,
        rules: (k) => [
            'Each source is off by any amount between −0.5″ and +0.5″. Every amount is equally likely.',
            `The combined spread is √(${k} / 12) = ${Math.sqrt(k / 12).toFixed(2)}″.`,
        ],
    },
    {
        id: 'diffusion',
        title: 'Diffusion',
        scenario: 'Each particle of ink moves as water molecules collide with it from random directions.',
        shock: 'uniform',
        shocks: (k) => k,
        center: 0,
        scale: () => 2,
        noiseSd: 0,
        unit: 'mm',
        digits: 1,
        axis: fixedAxis([-60, 60]),
        k: { label: 'Time steps', min: 1, max: 400, default: 100, presets: [1, 25, 100, 400] },
        n: {
            label: 'Particles',
            min: 1000,
            max: 10_000_000,
            default: 5000,
            log: true,
            presets: [1000, 10_000, 100_000, 1_000_000, 10_000_000],
        },
        item: { one: 'particle', many: 'particles' },
        part: { one: 'step', many: 'steps' },
        formula: (k) => String.raw`\text{position} = \text{step}_1 + \cdots + \text{step}_{${k}}`,
        rules: (k) => [
            'Each step moves a particle up to 1 mm left or right. Every distance is equally likely.',
            `The spread grows with the square root of time: 0.58 × √${k} = ${Math.sqrt(k / 3).toFixed(2)} mm.`,
        ],
    },
];

export function example(id: ExampleId): Example {
    return EXAMPLES.find((e) => e.id === id) ?? EXAMPLES[0];
}

export interface PageState {
    example: ExampleId;
    k: number;
    n: number;
    // The walkthrough step, for examples that have one.
    step: number;
}

export const STATE_VERSION = 2;
export const SEED_MAX = 4_294_967_295;
export const DEFAULT_SEED = 20_260_101;

export const MAX_STEPS = 12;

export function defaultState(id: ExampleId = EXAMPLES[0].id): PageState {
    const e = example(id);
    return { example: e.id, k: e.k.default, n: e.n.default, step: 0 };
}

// Restores a saved state field by field: a missing or invalid field falls back
// to its default and numbers are clamped, so an old or edited link still opens.
export function parseState(saved: unknown): PageState {
    const record = typeof saved === 'object' && saved !== null ? (saved as Record<string, unknown>) : {};
    const e = EXAMPLES.find((candidate) => candidate.id === record.example) ?? EXAMPLES[0];

    return {
        example: e.id,
        k: clampInt(record.k, e.k.min, e.k.max, e.k.default),
        n: clampInt(record.n, e.n.min, e.n.max, e.n.default),
        step: clampInt(record.step, 0, MAX_STEPS - 1, 0),
    };
}

export function parseSeed(saved: unknown): number {
    return clampInt(saved, 0, SEED_MAX, DEFAULT_SEED);
}

export function serializeState(state: PageState): Record<string, string | number> {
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

// Running sums of x, x², and x³ over a prefix of an array, extended as the
// prefix grows. During playback this avoids rereading millions of values on
// every frame. It starts over when the array changes or the prefix shrinks.
export class RunningMoments {
    private values: Float64Array | undefined;
    private n = 0;
    private s1 = 0;
    private s2 = 0;
    private s3 = 0;

    // Clamps the count to the array, and starts over if a sum ever goes non-finite.
    of(values: Float64Array, count: number): Moments | undefined {
        const n = Number.isFinite(count) ? Math.min(Math.max(0, Math.floor(count)), values.length) : 0;
        if (values !== this.values || n < this.n || !Number.isFinite(this.s3)) {
            this.values = values;
            this.n = 0;
            this.s1 = this.s2 = this.s3 = 0;
        }
        for (let i = this.n; i < n; i++) {
            const x = values[i];
            this.s1 += x;
            this.s2 += x * x;
            this.s3 += x * x * x;
        }
        this.n = n;
        if (n < 3) return undefined;

        const mean = this.s1 / n;
        const m2 = this.s2 / n - mean * mean;
        const m3 = this.s3 / n - 3 * mean * (this.s2 / n) + 2 * mean ** 3;

        return {
            mean,
            sd: Math.sqrt(Math.max(0, (m2 * n) / (n - 1))),
            skewness: m2 > 0 ? m3 / m2 ** 1.5 : 0,
        };
    }
}

// Counts per bin over the domain for the first n values plus `offset`; values outside it are dropped.
export function binCounts(
    values: Float64Array,
    n: number,
    domain: [number, number],
    width: number,
    offset = 0,
): Uint32Array {
    const bins = Math.round((domain[1] - domain[0]) / width) + 1;
    const counts = new Uint32Array(bins);
    for (let i = 0; i < n; i++) {
        const bin = binOf(values[i] + offset, domain, width);
        if (bin >= 0 && bin < bins) counts[bin]++;
    }

    return counts;
}

// Bins are centered on multiples of the width, so a value of 170 cm sits in the middle of its bin.
export function binOf(value: number, domain: [number, number], width: number): number {
    return Math.floor((value - domain[0]) / width + 0.5);
}
