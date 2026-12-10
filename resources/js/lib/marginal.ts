// The marginalization page's simulated study: its parameters, the saved page
// state, and the engine's results as typed values.
//
//   logit P(recovered) = β₀ + β₁·treated + β₂·age + β₃·female + β₄·treated·age

import type { Stats } from '@/lib/stats';

// The model's terms, in the engine's coefficient order.
export const TERMS = [
    { id: 'intercept', name: 'Intercept', tex: String.raw`\beta_0`, min: -6, max: 6, step: 0.1, digits: 3 },
    { id: 'treated', name: 'Treated', tex: String.raw`\beta_1`, min: -4, max: 4, step: 0.1, digits: 3 },
    { id: 'age', name: 'Age, per year', tex: String.raw`\beta_2`, min: -0.15, max: 0.15, step: 0.01, digits: 4 },
    { id: 'female', name: 'Female', tex: String.raw`\beta_3`, min: -3, max: 3, step: 0.1, digits: 3 },
    {
        id: 'treatedAge',
        name: 'Treated × age',
        tex: String.raw`\beta_4`,
        min: -0.1,
        max: 0.1,
        step: 0.01,
        digits: 4,
    },
] as const;

export type Coefficients = [number, number, number, number, number];

// Treatment helps most at young ages: its log odds ratio is 2.6 − 0.03·age,
// which is 1.7 at age 30 and 0.5 at age 70.
export const DEFAULT_TRUTH: Coefficients = [1.5, 2.6, -0.05, 0.8, -0.03];
// The same effect at every age, equal to the default's effect at age 50.
export const CONSTANT_ODDS_RATIO: Coefficients = [1.5, 1.1, -0.05, 0.8, 0];

export const MIN_AGE = 20;
export const MAX_AGE = 85;
export const AGE_MEAN = 50;
export const AGE_SD = 12;
export const SHARE_FEMALE = 0.5;
export const SHARE_TREATED = 0.5;
// `[age mean, age SD, share of women, chance of treatment]`, as the engine takes them.
export const COVARIATES = new Float64Array([AGE_MEAN, AGE_SD, SHARE_FEMALE, SHARE_TREATED]);

export const PEOPLE = { label: 'People', min: 100, max: 1000, default: 400, presets: [100, 400, 1000] };
export const TARGET_AGE = { label: 'Mean age of the target population', min: 35, max: 65, default: 60 };
export const REPLICATES = 2000;

export type ReplicateMode = 'bootstrap' | 'studies';
export type QuantityId = 'difference' | 'ratio' | 'oddsRatio';
export type GroupingId = 'sex' | 'treatment' | 'age';

export const QUANTITIES: { id: QuantityId; label: string; column: number }[] = [
    { id: 'difference', label: 'Risk difference', column: 2 },
    { id: 'ratio', label: 'Risk ratio', column: 3 },
    { id: 'oddsRatio', label: 'Odds ratio', column: 4 },
];

export interface MarginalState {
    step: number;
    n: number;
    truth: Coefficients;
    // The selected person's position in the data, counting from 0.
    person: number;
    targetAge: number;
    mode: ReplicateMode;
    quantity: QuantityId;
    grouping: GroupingId;
}

export const MARGINAL_STATE_VERSION = 1;
export const MARGINAL_STEPS = 8;

export function defaultMarginalState(): MarginalState {
    return {
        step: 0,
        n: PEOPLE.default,
        truth: [...DEFAULT_TRUTH],
        person: 0,
        targetAge: TARGET_AGE.default,
        mode: 'bootstrap',
        quantity: 'difference',
        grouping: 'sex',
    };
}

// Restores a saved state field by field, so an old or edited link still opens.
export function parseMarginalState(saved: unknown): MarginalState {
    const record = typeof saved === 'object' && saved !== null ? (saved as Record<string, unknown>) : {};
    const base = defaultMarginalState();
    const n = clampInt(record.n, PEOPLE.min, PEOPLE.max, base.n);
    const pick = <T extends string>(value: unknown, options: readonly T[], fallback: T) =>
        options.includes(value as T) ? (value as T) : fallback;

    return {
        step: clampInt(record.step, 0, MARGINAL_STEPS - 1, 0),
        n,
        truth: parseTruth(record.truth),
        person: clampInt(record.person, 0, n - 1, 0),
        targetAge: clampInt(record.targetAge, TARGET_AGE.min, TARGET_AGE.max, base.targetAge),
        mode: pick(record.mode, ['bootstrap', 'studies'], base.mode),
        quantity: pick(record.quantity, ['difference', 'ratio', 'oddsRatio'], base.quantity),
        grouping: pick(record.grouping, ['sex', 'treatment', 'age'], base.grouping),
    };
}

export function serializeMarginalState(state: MarginalState): Record<string, string | number | number[] | null> {
    return { version: MARGINAL_STATE_VERSION, ...state };
}

// A coefficient within its term's range, on the term's step.
export function cleanCoefficient(term: number, value: number): number {
    const { min, max, step } = TERMS[term];
    if (!Number.isFinite(value)) return DEFAULT_TRUTH[term];

    return Math.round(Math.min(max, Math.max(min, value)) / step) * step;
}

function parseTruth(saved: unknown): Coefficients {
    if (!Array.isArray(saved) || saved.length !== TERMS.length) return [...DEFAULT_TRUTH];

    return TERMS.map((_, term) =>
        cleanCoefficient(term, typeof saved[term] === 'number' ? saved[term] : NaN),
    ) as Coefficients;
}

function clampInt(value: unknown, min: number, max: number, fallback: number): number {
    if (typeof value !== 'number' || !Number.isFinite(value)) return fallback;
    return Math.min(max, Math.max(min, Math.round(value)));
}

// The marginal risk under each treatment and the contrasts built from them.
export interface Marginal {
    risk0: number;
    risk1: number;
    difference: number;
    ratio: number;
    oddsRatio: number;
}

export interface Fit {
    coefficients: Coefficients;
    standardErrors: number[];
    iterations: number;
    converged: boolean;
}

export interface Study {
    n: number;
    // The four columns end to end, as the engine takes them.
    data: Float64Array;
    age: Float64Array;
    female: Float64Array;
    treated: Float64Array;
    recovered: Float64Array;
    // The true marginal quantities in the simulated population.
    truth: Marginal;
    // The share of the population at each whole age, youngest first.
    ageShares: Float64Array;
}

// What the fitted model says about each person and about everyone together.
export interface Analysis {
    fit: Fit;
    // Each person's predicted risk untreated and treated.
    risk0: Float64Array;
    risk1: Float64Array;
    marginal: Marginal;
}

// The same predictions averaged over a population with another mean age.
export interface Standardized {
    weights: Float64Array;
    marginal: Marginal;
    truth: Marginal;
    ageShares: Float64Array;
}

const marginalOf = (values: ArrayLike<number>): Marginal => ({
    risk0: values[0],
    risk1: values[1],
    difference: values[2],
    ratio: values[3],
    oddsRatio: values[4],
});

export function simulateStudy(stats: Stats, truth: Coefficients, n: number, seed: number): Study {
    const coefficients = new Float64Array(truth);
    const data = stats.marginal_simulate(COVARIATES, coefficients, n, seed);

    return {
        n,
        data,
        age: data.subarray(0, n),
        female: data.subarray(n, 2 * n),
        treated: data.subarray(2 * n, 3 * n),
        recovered: data.subarray(3 * n),
        truth: marginalOf(stats.marginal_exact(COVARIATES, coefficients)),
        ageShares: stats.marginal_age_shares(COVARIATES),
    };
}

// Fits the model and averages its predictions. The engine throws when a term
// cannot be estimated, such as when everyone in the data has the same treatment.
export function analyze(stats: Stats, study: Study): Analysis {
    const fitted = stats.marginal_fit(study.data);
    const coefficients = fitted.slice(0, 5);
    const predictions = stats.marginal_predict(coefficients, study.data);

    return {
        fit: {
            coefficients: Array.from(coefficients) as Coefficients,
            standardErrors: Array.from(fitted.subarray(5, 10)),
            iterations: fitted[10],
            converged: fitted[11] === 1,
        },
        risk0: predictions.subarray(0, study.n),
        risk1: predictions.subarray(study.n),
        marginal: marginalOf(stats.marginal_quantities(predictions, new Float64Array(0))),
    };
}

export function standardize(
    stats: Stats,
    study: Study,
    analysis: Analysis,
    truth: Coefficients,
    targetAge: number,
): Standardized {
    const weights = stats.marginal_age_weights(COVARIATES, targetAge, study.age);
    const predictions = new Float64Array(2 * study.n);
    predictions.set(analysis.risk0);
    predictions.set(analysis.risk1, study.n);
    const target = new Float64Array([targetAge, AGE_SD, SHARE_FEMALE, SHARE_TREATED]);

    return {
        weights,
        marginal: marginalOf(stats.marginal_quantities(predictions, weights)),
        truth: marginalOf(stats.marginal_exact(target, new Float64Array(truth))),
        ageShares: stats.marginal_age_shares(target),
    };
}

// The linear predictor: a person's log-odds of recovery under the given coefficients.
export function linearPredictor(b: Coefficients, treated: number, age: number, female: number): number {
    return b[0] + b[1] * treated + b[2] * age + b[3] * female + b[4] * treated * age;
}

export const expit = (logOdds: number) => 1 / (1 + Math.exp(-logOdds));
export const odds = (risk: number) => risk / (1 - risk);

// A number to fixed places with a true minus sign, for text.
export function fixed(value: number, places: number): string {
    return Number.isFinite(value) ? value.toFixed(places).replace('-', '−') : '–';
}
