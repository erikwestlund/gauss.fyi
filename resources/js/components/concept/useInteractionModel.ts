import { useEffect, useMemo, useRef, useState } from 'react';

import { useStats } from '@/hooks/useStats';
import {
    AGE_MAX,
    AGE_MIN,
    DATA,
    type InteractionState,
    LEVEL,
    LOGISTIC_CENTER,
    MEAN_AGE,
    PARTICIPANTS,
    SD_AGE,
} from '@/lib/interaction';
import { DistKind, type Stats } from '@/lib/stats';

// A least-squares fit with the product term, unpacked from the engine's flat array.
export interface Fit {
    // β₀, β₁, β₂, β₃.
    b: number[];
    se: number[];
    sigma: number;
    df: number;
    // The engine's own array, handed back for simple slopes and regions.
    raw: Float64Array;
}

// The slope of X (women minus men) at one age, with its confidence interval.
export interface Slope {
    age: number;
    slope: number;
    se: number;
    lower: number;
    upper: number;
}

function unpack(raw: Float64Array): Fit {
    return {
        b: Array.from(raw.subarray(0, 4)),
        se: [0, 1, 2, 3].map((i) => Math.sqrt(raw[6 + 5 * i])),
        sigma: raw[4],
        df: raw[5],
        raw,
    };
}

function slopesAt(stats: Stats, fit: Fit, ages: number[]): Slope[] {
    const values = stats.interaction_simple_slopes(fit.raw, Float64Array.from(ages), LEVEL);

    return ages.map((age, i) => ({
        age,
        slope: values[4 * i],
        se: values[4 * i + 1],
        lower: values[4 * i + 2],
        upper: values[4 * i + 3],
    }));
}

// Ages across the data, close enough together to draw a smooth band.
const BAND_AGES = Array.from({ length: 2 * (AGE_MAX - AGE_MIN) + 1 }, (_, i) => AGE_MIN + i / 2);
const CENTERED_AGE = DATA.z.map((age) => age - MEAN_AGE);

// Everything the linear steps show, computed by the engine from the data and
// the reader's β₃. All of it is undefined until the WASM module has loaded.
export function useInteractionModel(state: InteractionState) {
    const stats = useStats();

    // The fits to all participants: without the product term, with it, and with age centered at its mean.
    const fits = useMemo(() => {
        if (!stats) return undefined;
        const additive = stats.interaction_fit_additive(DATA.x, DATA.z, DATA.y);

        return {
            additive: { b: Array.from(additive.subarray(0, 3)), sigma: additive[3] },
            // The residual SD with β₃ held at 0, on the same footing as the full fit's.
            sigmaAtZero: stats.interaction_fit_given_product(DATA.x, DATA.z, DATA.y, 0)[4],
            full: unpack(stats.interaction_fit(DATA.x, DATA.z, DATA.y)),
            centered: unpack(stats.interaction_fit(DATA.x, CENTERED_AGE, DATA.y)),
        };
    }, [stats]);

    // The model at the reader's β₃: the other three coefficients refit, and the residual SD.
    const b3 = state.b3 ?? fits?.full.b[3];
    const held = useMemo(() => {
        if (!stats || b3 === undefined) return undefined;
        const values = stats.interaction_fit_given_product(DATA.x, DATA.z, DATA.y, b3);

        return { b: Array.from(values.subarray(0, 4)), sigma: values[4] };
    }, [stats, b3]);

    // The women's line at the oldest age is a straight-line function of β₃,
    // so a dragged height there converts back to a β₃.
    const b3At = useMemo(() => {
        if (!stats) return undefined;
        const height = (value: number) => {
            const [b0, b1, b2, product] = stats.interaction_fit_given_product(DATA.x, DATA.z, DATA.y, value);

            return b0 + b1 + (b2 + product) * AGE_MAX;
        };
        const [at0, at1] = [height(0), height(1)];

        return (systolic: number) => (systolic - at0) / (at1 - at0);
    }, [stats]);

    const density = useMemo(
        () =>
            stats &&
            ((values: number[], mean: number, sd: number) =>
                Array.from(
                    stats.pdf_grid(DistKind.Normal, Float64Array.of(mean, sd), Float64Array.from(values)),
                    (value) => value * sd,
                )),
        [stats],
    );

    return { stats, fits, held, b3, b3At, density };
}

export type InteractionModel = ReturnType<typeof useInteractionModel>;

// The fit to a random subset of `n` participants, the slope of X across the
// ages with its confidence band, and the ages where the interval excludes zero.
export function useSimpleSlopes(stats: Stats | undefined, n: number, subset: number, seed: number, age: number) {
    const fit = useMemo(() => {
        if (!stats) return undefined;
        if (n >= PARTICIPANTS) return unpack(stats.interaction_fit(DATA.x, DATA.z, DATA.y));

        const rows = stats.interaction_sample_rows(PARTICIPANTS, n, subset, seed);
        const pick = (values: Float64Array) => Float64Array.from(rows, (row) => values[row]);
        try {
            return unpack(stats.interaction_fit(pick(DATA.x), pick(DATA.z), pick(DATA.y)));
        } catch {
            // A subset with one sex only cannot estimate the model.
            return undefined;
        }
    }, [stats, n, subset, seed]);

    return useMemo(() => {
        if (!stats || !fit) return undefined;
        const region = stats.interaction_johnson_neyman(fit.raw, LEVEL);

        return {
            fit,
            band: slopesAt(stats, fit, BAND_AGES),
            at: slopesAt(stats, fit, [age])[0],
            // [from, to] pairs of ages where the interval excludes zero.
            region: Array.from({ length: region.length / 2 }, (_, i) => [region[2 * i], region[2 * i + 1]] as const),
        };
    }, [stats, fit, age]);
}

export type SimpleSlopes = NonNullable<ReturnType<typeof useSimpleSlopes>>;

// The two quantities step 5 compares, each estimated in every simulated sample.
export interface Estimates {
    // Samples fitted so far, and the samples asked for.
    count: number;
    target: number;
    // The difference between women and men at the mean age.
    atMean: Summary;
    // The difference at one SD of age above the mean minus the difference one SD below.
    change: Summary;
}

export interface Summary {
    truth: number;
    values: Float64Array;
    sd: number;
    // Share of samples whose confidence interval excludes zero.
    excludesZero: number;
}

const FIT_VALUES = 7;
// Rows simulated per tick, so a large request never blocks the page for long.
const ROWS_PER_TICK = 120_000;

// Fits the model to simulated samples, a batch per tick, until `target` samples are done.
export function useEstimates(
    stats: Stats | undefined,
    model: { b: number[]; sigma: number } | undefined,
    size: number,
    seed: number,
    target: number,
): Estimates | undefined {
    const key = model ? `${model.b.join()}|${model.sigma}|${size}|${seed}` : '';
    const fits = useRef({ key: '', values: new Float64Array(0), count: 0 });
    const [count, setCount] = useState(0);

    if (fits.current.key !== key) fits.current = { key, values: new Float64Array(0), count: 0 };
    const done = Math.min(fits.current.count, target);

    useEffect(() => {
        if (!stats || !model || fits.current.count >= target) return;
        const timer = setTimeout(() => {
            const store = fits.current;
            if (store.key !== key) return;
            const batch = Math.min(target - store.count, Math.max(10, Math.floor(ROWS_PER_TICK / size)));
            const next = stats.interaction_simulate_fits(
                DATA.x,
                DATA.z,
                Float64Array.from(model.b),
                model.sigma,
                size,
                store.count,
                batch,
                seed,
            );
            const values = new Float64Array(store.values.length + next.length);
            values.set(store.values);
            values.set(next, store.values.length);
            fits.current = { key, values, count: store.count + batch };
            setCount(store.count + batch);
        }, 0);

        return () => clearTimeout(timer);
        // `count` restarts the effect after each batch until the target is reached.
    }, [stats, model, key, size, seed, target, count]);

    return useMemo(() => {
        if (!stats || !model) return undefined;
        const { values } = fits.current;
        const critical = stats.interaction_critical_t(size - 4, LEVEL);
        const span = 2 * SD_AGE;
        const atMean = { values: new Float64Array(done), excluded: 0 };
        const change = { values: new Float64Array(done), excluded: 0 };

        for (let i = 0; i < done; i++) {
            const [, b1, , b3, v11, v13, v33] = values.subarray(FIT_VALUES * i, FIT_VALUES * (i + 1));
            atMean.values[i] = b1 + b3 * MEAN_AGE;
            change.values[i] = b3 * span;
            const seAtMean = Math.sqrt(v11 + 2 * MEAN_AGE * v13 + MEAN_AGE ** 2 * v33);
            if (Math.abs(atMean.values[i]) > critical * seAtMean) atMean.excluded++;
            if (Math.abs(b3) > critical * Math.sqrt(v33)) change.excluded++;
        }
        const summary = (part: typeof atMean, truth: number): Summary => ({
            truth,
            values: part.values,
            sd: sd(part.values),
            excludesZero: done ? part.excluded / done : NaN,
        });

        return {
            count: done,
            target,
            atMean: summary(atMean, model.b[1] + model.b[3] * MEAN_AGE),
            change: summary(change, model.b[3] * span),
        };
        // `count` marks each new batch in the ref.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [stats, model, size, done, target, count]);
}

function sd(values: Float64Array): number {
    const finite = values.filter(Number.isFinite);
    if (finite.length < 2) return NaN;
    const mean = finite.reduce((sum, value) => sum + value, 0) / finite.length;

    return Math.sqrt(finite.reduce((sum, value) => sum + (value - mean) ** 2, 0) / (finite.length - 1));
}

// The logistic step: exact probabilities from the reader's log-odds coefficients.
export function useLogistic(stats: Stats | undefined, state: InteractionState) {
    const { g0, g1, g2, g3, age } = state;

    return useMemo(() => {
        if (!stats) return undefined;
        const gamma = Float64Array.of(g0, g1, g2, g3);
        const centered = (ages: ArrayLike<number>) => Float64Array.from(ages, (value) => value - LOGISTIC_CENTER);
        const grid = centered(BAND_AGES);
        const average = (from: number, to: number) => {
            const ages = DATA.z.filter((value) => value >= from && value <= to);

            return stats.interaction_logistic_average_marginal_effects(gamma, centered(ages))[0];
        };
        const [difference, differenceSlope] = stats.interaction_logistic_differences(gamma, centered([age]));
        const at = (x: number) => stats.interaction_logistic_probabilities(gamma, x, centered([age]))[0];

        return {
            ages: BAND_AGES,
            men: Array.from(stats.interaction_logistic_probabilities(gamma, 0, grid)),
            women: Array.from(stats.interaction_logistic_probabilities(gamma, 1, grid)),
            at: { men: at(0), women: at(1), difference, differenceSlope },
            // The average difference in probability over the participants' ages, overall and by age group.
            average: {
                all: average(AGE_MIN, AGE_MAX),
                groups: [
                    [20, 39],
                    [40, 59],
                    [60, 79],
                ].map(([from, to]) => ({ from, to, value: average(from, to) })),
            },
        };
    }, [stats, g0, g1, g2, g3, age]);
}

export type LogisticView = NonNullable<ReturnType<typeof useLogistic>>;
