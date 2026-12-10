// The librarian-or-farmer page's state and its arithmetic. Everything is a
// whole number: groups are whole columns of ten people and each share is a
// number of tenths, so every count, fraction, and probability is exact.

// People per column of the grid.
export const ROWS = 10;
// Columns a group can have: 10 to 200 people.
export const COLUMNS = { min: 1, max: 20 };
// Tenths of a group that can fit a piece of evidence: 10% to 100%.
export const TENTHS = { min: 1, max: 10 };

export interface BayesState {
    // Columns of librarians and of farmers.
    librarians: number;
    farmers: number;
    // Tenths of each group who fit Steve's description.
    fitLibrarians: number;
    fitFarmers: number;
    // Tenths of each group who fit the second fact.
    secondLibrarians: number;
    secondFarmers: number;
    step: number;
}

export const BAYES_STATE_VERSION = 1;
export const BAYES_STEPS = 8;

// 10 librarians and 200 farmers, with 40% and 10% fitting the description, as
// in the 3Blue1Brown lesson. The second fact's 90% and 30% are this page's own.
export function defaultBayesState(): BayesState {
    return {
        librarians: 1,
        farmers: 20,
        fitLibrarians: 4,
        fitFarmers: 1,
        secondLibrarians: 9,
        secondFarmers: 3,
        step: 0,
    };
}

export function parseBayesState(saved: unknown): BayesState {
    const record = typeof saved === 'object' && saved !== null ? (saved as Record<string, unknown>) : {};
    const initial = defaultBayesState();
    const columns = (value: unknown, fallback: number) => clampInt(value, COLUMNS.min, COLUMNS.max, fallback);
    const tenths = (value: unknown, fallback: number) => clampInt(value, TENTHS.min, TENTHS.max, fallback);

    return {
        librarians: columns(record.librarians, initial.librarians),
        farmers: columns(record.farmers, initial.farmers),
        fitLibrarians: tenths(record.fitLibrarians, initial.fitLibrarians),
        fitFarmers: tenths(record.fitFarmers, initial.fitFarmers),
        secondLibrarians: tenths(record.secondLibrarians, initial.secondLibrarians),
        secondFarmers: tenths(record.secondFarmers, initial.secondFarmers),
        step: clampInt(record.step, 0, BAYES_STEPS - 1, 0),
    };
}

export function serializeBayesState(state: BayesState): Record<string, number> {
    return { version: BAYES_STATE_VERSION, ...state };
}

// A fraction in lowest terms.
export interface Fraction {
    n: number;
    d: number;
}

export function fraction(n: number, d: number): Fraction {
    const divisor = gcd(n, d) || 1;

    return { n: n / divisor, d: d / divisor };
}

export const valueOf = ({ n, d }: Fraction) => n / d;

// The counts behind every number on the page.
export interface Counts {
    librarians: number;
    farmers: number;
    people: number;
    // People in each group who fit the description.
    fitLibrarians: number;
    fitFarmers: number;
    fit: number;
    prior: Fraction;
    likelihoodLibrarians: Fraction;
    likelihoodFarmers: Fraction;
    posterior: Fraction;
    priorOdds: Fraction;
    likelihoodRatio: Fraction;
    posteriorOdds: Fraction;
    // The second fact, applied to the people who fit the description.
    secondRatio: Fraction;
    secondOdds: Fraction;
    secondPosterior: Fraction;
}

export function countsOf(state: BayesState): Counts {
    const librarians = state.librarians * ROWS;
    const farmers = state.farmers * ROWS;
    // A column of ten people has exactly `tenths` who fit.
    const fitLibrarians = state.librarians * state.fitLibrarians;
    const fitFarmers = state.farmers * state.fitFarmers;
    // Weights of each group after both pieces of evidence, in hundredths of a person.
    const bothLibrarians = fitLibrarians * state.secondLibrarians;
    const bothFarmers = fitFarmers * state.secondFarmers;

    return {
        librarians,
        farmers,
        people: librarians + farmers,
        fitLibrarians,
        fitFarmers,
        fit: fitLibrarians + fitFarmers,
        prior: fraction(librarians, librarians + farmers),
        likelihoodLibrarians: fraction(state.fitLibrarians, ROWS),
        likelihoodFarmers: fraction(state.fitFarmers, ROWS),
        posterior: fraction(fitLibrarians, fitLibrarians + fitFarmers),
        priorOdds: fraction(librarians, farmers),
        likelihoodRatio: fraction(state.fitLibrarians, state.fitFarmers),
        posteriorOdds: fraction(fitLibrarians, fitFarmers),
        secondRatio: fraction(state.secondLibrarians, state.secondFarmers),
        secondOdds: fraction(bothLibrarians, bothFarmers),
        secondPosterior: fraction(bothLibrarians, bothLibrarians + bothFarmers),
    };
}

// The posterior for a prior and two likelihoods, for the curve of posterior against prior.
export function posteriorAt(prior: number, likelihoodLibrarians: number, likelihoodFarmers: number): number {
    const librarians = prior * likelihoodLibrarians;

    return librarians / (librarians + (1 - prior) * likelihoodFarmers);
}

function gcd(a: number, b: number): number {
    return b === 0 ? Math.abs(a) : gcd(b, a % b);
}

function clampInt(value: unknown, min: number, max: number, fallback: number): number {
    if (typeof value !== 'number' || !Number.isFinite(value)) return fallback;
    return Math.min(max, Math.max(min, Math.round(value)));
}
