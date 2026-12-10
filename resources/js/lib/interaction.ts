// The interaction-effects page: its data, its saved state, and number formats.
//
// The model is E[Y | X, Z] = β₀ + β₁X + β₂Z + β₃XZ, where Y is systolic blood
// pressure (mmHg), X is 1 for women and 0 for men, and Z is age in years.
import { AGE, FEMALE, SYSTOLIC } from './nhanes-blood-pressure';

// One entry per participant, as the typed arrays the engine takes.
export const DATA = {
    x: Float64Array.from(FEMALE, (flag) => (flag === '1' ? 1 : 0)),
    z: Float64Array.from(AGE),
    y: Float64Array.from(SYSTOLIC),
};

export const PARTICIPANTS = DATA.z.length;
export const AGE_MIN = 20;
export const AGE_MAX = 79;
export const MEAN_AGE = DATA.z.reduce((sum, age) => sum + age, 0) / PARTICIPANTS;
export const SD_AGE = Math.sqrt(DATA.z.reduce((sum, age) => sum + (age - MEAN_AGE) ** 2, 0) / (PARTICIPANTS - 1));
// One SD of age below and above the mean, where step 5 compares the difference.
export const AGE_LOW = MEAN_AGE - SD_AGE;
export const AGE_HIGH = MEAN_AGE + SD_AGE;

// Confidence level of every interval on the page.
export const LEVEL = 0.95;

// The yes-or-no outcome of the logistic step: systolic pressure at or above this.
export const HIGH_PRESSURE = 130;
// Age is centered here in the logistic step.
export const LOGISTIC_CENTER = 50;

export const B3 = { min: -0.3, max: 0.6, step: 0.01 };
export const SUBSAMPLE_PRESETS = [100, 300, 1000, PARTICIPANTS];
export const SAMPLE_SIZE = { min: 50, max: 6000, default: 500, presets: [100, 500, 2000, 5000] };

// Log-odds coefficients chosen by hand to roughly follow the observed proportions. Not a fitted model.
export const GAMMA = {
    g0: { min: -3, max: 2, step: 0.05, default: -0.95 },
    g1: { min: -1.5, max: 1.5, step: 0.05, default: -0.6 },
    g2: { min: 0, max: 0.08, step: 0.001, default: 0.033 },
    g3: { min: -0.05, max: 0.08, step: 0.005, default: 0.04, presets: [0, 0.01, 0.04] },
};

export interface InteractionState {
    step: number;
    // The age (Z) the figures mark.
    age: number;
    // β₃ as the reader set it, or null for the least-squares estimate.
    b3: number | null;
    // 1 when age is centered at its mean in the "Meaning of β₁" step.
    centered: number;
    // Participants in the "Simple slopes" step's fit, and which random subset.
    n: number;
    subset: number;
    // People in each simulated sample of the "Precision" step.
    size: number;
    // The logistic step's coefficients on the log-odds scale.
    g0: number;
    g1: number;
    g2: number;
    g3: number;
}

export const INTERACTION_STATE_VERSION = 1;
export const INTERACTION_STEPS = 6;

export function defaultInteractionState(): InteractionState {
    return {
        step: 0,
        age: 45,
        b3: null,
        centered: 0,
        n: PARTICIPANTS,
        subset: 0,
        size: SAMPLE_SIZE.default,
        g0: GAMMA.g0.default,
        g1: GAMMA.g1.default,
        g2: GAMMA.g2.default,
        g3: GAMMA.g3.default,
    };
}

// Restores a saved state field by field, clamping each value to its control's range.
export function parseInteractionState(saved: unknown): InteractionState {
    const record = typeof saved === 'object' && saved !== null ? (saved as Record<string, unknown>) : {};
    const fallback = defaultInteractionState();
    const number = (key: keyof InteractionState, min: number, max: number, step = 1) => {
        const value = record[key];
        if (typeof value !== 'number' || !Number.isFinite(value)) return fallback[key] as number;

        return snap(Math.min(max, Math.max(min, value)), step);
    };
    const gamma = (key: 'g0' | 'g1' | 'g2' | 'g3') => number(key, GAMMA[key].min, GAMMA[key].max, GAMMA[key].step);

    return {
        step: number('step', 0, INTERACTION_STEPS - 1),
        age: number('age', 0, AGE_MAX),
        b3: record.b3 === null || record.b3 === undefined ? null : number('b3', B3.min, B3.max, B3.step),
        centered: record.centered === 1 ? 1 : 0,
        n: number('n', 20, PARTICIPANTS),
        subset: number('subset', 0, 1_000_000),
        size: number('size', SAMPLE_SIZE.min, SAMPLE_SIZE.max),
        g0: gamma('g0'),
        g1: gamma('g1'),
        g2: gamma('g2'),
        g3: gamma('g3'),
    };
}

export function serializeInteractionState(state: InteractionState): Record<string, string | number | null> {
    return { version: INTERACTION_STATE_VERSION, ...state };
}

// Rounds to the control's step, without the binary noise of 0.1 + 0.2.
export function snap(value: number, step: number): number {
    return Number((Math.round(value / step) * step).toFixed(6));
}

// A number with a true minus sign: −6.9, not -6.9.
export function show(value: number | undefined, digits = 1): string {
    if (value === undefined || !Number.isFinite(value)) return '…';
    const text = value.toFixed(digits);

    return Number(text) === 0 ? text.replace('-', '') : text.replace('-', '−');
}

// The same for TeX, where a plain hyphen already typesets as a minus.
export function tex(value: number | undefined, digits = 1): string {
    if (value === undefined || !Number.isFinite(value)) return String.raw`\ldots`;
    const text = value.toFixed(digits);

    return Number(text) === 0 ? text.replace('-', '') : text;
}

// "6.9 mmHg lower than" or "2.1 mmHg higher than", for a difference of women minus men.
export function comparison(difference: number | undefined, digits = 1, unit = ' mmHg'): string {
    if (difference === undefined || !Number.isFinite(difference)) return '…';

    return `${Math.abs(difference).toFixed(digits)}${unit} ${difference < 0 ? 'lower' : 'higher'} than`;
}

export interface AgeGroup {
    from: number;
    to: number;
    // Share with systolic pressure of HIGH_PRESSURE or more: men, then women.
    share: [number, number];
    count: [number, number];
}

// The observed proportion with high pressure by ten-year age group and sex. Counted, not modeled.
export const AGE_GROUPS: AgeGroup[] = Array.from({ length: 6 }, (_, i) => {
    const group: AgeGroup = { from: AGE_MIN + 10 * i, to: AGE_MIN + 10 * i + 9, share: [0, 0], count: [0, 0] };
    const high = [0, 0];
    for (let row = 0; row < PARTICIPANTS; row++) {
        if (DATA.z[row] < group.from || DATA.z[row] > group.to) continue;
        group.count[DATA.x[row]]++;
        if (DATA.y[row] >= HIGH_PRESSURE) high[DATA.x[row]]++;
    }
    group.share = [high[0] / group.count[0], high[1] / group.count[1]];

    return group;
});
