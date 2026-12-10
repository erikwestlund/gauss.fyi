// The odds-ratio collapsibility page: its example, its saved state, and the
// engine's exact values with names.
//
// The example is Table 1 of the FDA's 2023 guidance on covariate adjustment
// (reference `fda2023`): a hypothetical trial in which half the participants
// are biomarker-positive, success rates are 33.3% and 80.0% in that subgroup
// and 4.0% and 25.0% in the other, and the odds ratio is 8.0 in both.

// Success probability on the placebo for a biomarker-negative participant.
export const BASELINE = 0.04;
// The biomarker-positive share of all participants.
export const PREVALENCE = 0.5;
// The trial size the tables of expected counts use. Every count of the FDA table is whole at this size.
export const TABLE_SIZE = 2400;

export const ARMS = ['Placebo', 'New drug'] as const;
export const STRATA = ['Biomarker-negative', 'Biomarker-positive'] as const;

export const DRUG_ODDS_RATIO = { min: 1, max: 50, default: 8 };
export const BIOMARKER_ODDS_RATIO = { min: 1, max: 100, default: 12 };
// The biomarker-positive share of the new-drug group, in percent. The placebo
// group's share is 100 minus this, so 50 is a randomized trial.
export const DRUG_SHARE = { min: 10, max: 90, step: 5, default: 50 };
export const PROBABILITY = { min: 1, max: 80 };
export const TRIAL_SIZE = { min: 200, max: 20_000, default: 2000, presets: [500, 2000, 8000] };
// Simulated trials shown in the last step.
export const TRIALS = 2000;

export const STATE_VERSION = 1;

export interface CollapsibilityState {
    step: number;
    // The two probabilities of the first step, in percent.
    probabilityA: number;
    probabilityB: number;
    // Odds ratio for the drug within each subgroup.
    orX: number;
    // Odds ratio for the biomarker within each treatment group.
    orZ: number;
    // Biomarker-positive share of the new-drug group, in percent.
    drugShare: number;
    // Participants in each simulated trial.
    size: number;
}

export function defaultCollapsibilityState(): CollapsibilityState {
    return {
        step: 0,
        probabilityA: 20,
        probabilityB: 50,
        orX: DRUG_ODDS_RATIO.default,
        orZ: BIOMARKER_ODDS_RATIO.default,
        drugShare: DRUG_SHARE.default,
        size: TRIAL_SIZE.default,
    };
}

// Reads a saved state, falling back to the default for any field that is missing or out of range.
export function parseCollapsibilityState(saved: unknown): CollapsibilityState {
    const defaults = defaultCollapsibilityState();
    if (typeof saved !== 'object' || saved === null) return defaults;
    const fields = saved as Record<string, unknown>;
    const int = (key: keyof CollapsibilityState, min: number, max: number, step = 1) => {
        const value = fields[key];
        if (typeof value !== 'number' || !Number.isFinite(value)) return defaults[key];

        return Math.min(max, Math.max(min, Math.round(value / step) * step));
    };

    return {
        step: int('step', 0, 20),
        probabilityA: int('probabilityA', PROBABILITY.min, PROBABILITY.max),
        probabilityB: int('probabilityB', PROBABILITY.min, PROBABILITY.max),
        orX: int('orX', DRUG_ODDS_RATIO.min, DRUG_ODDS_RATIO.max),
        orZ: int('orZ', BIOMARKER_ODDS_RATIO.min, BIOMARKER_ODDS_RATIO.max),
        drugShare: int('drugShare', DRUG_SHARE.min, DRUG_SHARE.max, DRUG_SHARE.step),
        size: int('size', TRIAL_SIZE.min, TRIAL_SIZE.max),
    };
}

export function serializeCollapsibilityState(state: CollapsibilityState): Record<string, number> {
    return { version: STATE_VERSION, ...state };
}

// Whether the state is the FDA's table.
export function isPublishedExample(state: CollapsibilityState): boolean {
    return state.orX === DRUG_ODDS_RATIO.default && state.orZ === BIOMARKER_ODDS_RATIO.default;
}

// Two success probabilities and the three measures that compare them.
export interface Effect {
    control: number;
    treated: number;
    riskDifference: number;
    riskRatio: number;
    oddsRatio: number;
}

// The engine's exact values for a trial. See `collapsibility_exact` in stats-wasm.
export interface Exact {
    // Biomarker-negative, then biomarker-positive.
    strata: [Effect, Effect];
    // Both treatment groups with the population's mix of the biomarker.
    marginal: Effect;
    // The treatment groups as observed, each with its own mix.
    crude: Effect;
    // Biomarker-positive share of the placebo group and of the new-drug group.
    share: [number, number];
    // Weights that average the subgroup risk ratios into the marginal one.
    riskRatioWeights: [number, number];
}

export function unpackExact(numbers: ArrayLike<number>): Exact {
    const effect = (at: number): Effect => ({
        control: numbers[at],
        treated: numbers[at + 1],
        riskDifference: numbers[at + 2],
        riskRatio: numbers[at + 3],
        oddsRatio: numbers[at + 4],
    });

    return {
        strata: [effect(0), effect(5)],
        marginal: effect(10),
        crude: effect(15),
        share: [numbers[20], numbers[21]],
        riskRatioWeights: [numbers[22], numbers[23]],
    };
}

export const odds = (probability: number) => probability / (1 - probability);

// 0.3333 → "33.3%"
export const percent = (probability: number, digits = 1) => `${(100 * probability).toFixed(digits)}%`;
// A difference of probabilities in percentage points: 0.2100 → "21.0 points"
export const points = (difference: number) => `${(100 * difference).toFixed(1).replace('-', '−')} points`;
// An odds ratio, a risk ratio, or odds: 4.816 → "4.82"
export const ratio = (value: number) => (value >= 100 ? value.toFixed(0) : value.toFixed(2));
// An expected count: whole when it is whole, otherwise one decimal.
export const count = (value: number) =>
    Math.abs(value - Math.round(value)) < 1e-6
        ? Math.round(value).toLocaleString()
        : value.toLocaleString(undefined, { minimumFractionDigits: 1, maximumFractionDigits: 1 });
