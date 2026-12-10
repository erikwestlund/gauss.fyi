import { useEffect, useMemo, useRef, useState } from 'react';

import { usePrefersDark } from '@/hooks/useMediaQuery';
import { usePlayback } from '@/hooks/usePlayback';
import { type Simulation, useDraws } from '@/hooks/useSimulation';
import { useStats } from '@/hooks/useStats';
import {
    type Population,
    RunningShape,
    type SamplingState,
    type Shape,
    heightsOf,
    population as findPopulation,
} from '@/lib/populations';
import { DistKind, type Stats } from '@/lib/stats';

import type { PileRun } from './pile';

const CURVE_POINTS = 241;
// A drag changes the population many times a second. The averages are rerun
// once it has been still this long.
const SETTLE_MS = 150;

export interface SamplingRun extends PileRun {
    stats: Stats | undefined;
    population: Population;
    // Bar heights of the population the averages are drawn from.
    heights: number[];
    // μ, σ, skewness γ, and excess kurtosis κ of that population.
    populationMoments: Shape | undefined;
    // Expected moments of x̄: μ, σ/√n, γ/√n, and κ/n.
    theory: Shape | undefined;
    // Moments of the averages shown.
    sample: Shape | undefined;
    // The values of one sample of `size`, in the order drawn.
    sampleOf: (index: number, size?: number) => Float64Array | undefined;
    // The sample size the intervals use: a standard deviation needs two values.
    intervalSize: number;
    // x̄ and s of samples `start .. start + count` of `intervalSize`.
    sampleStats: (start: number, count: number) => { means: Float64Array; sds: Float64Array } | undefined;
    // Each sample's t statistic, (x̄ − μ)/(s/√n), streamed only while `intervals` is set.
    tStatistics: Simulation;
}

// Everything the averages walkthrough needs to run: the streamed sample
// averages, playback, their expected moments, the normal curve with the
// expected mean and SD, and the moments of the averages shown. With
// `intervals`, a second stream carries each sample's t statistic.
export function useSamplingRun(state: SamplingState, seed: number, speed = 1, intervals = false): SamplingRun {
    const stats = useStats();
    const dark = usePrefersDark();
    const chosen = findPopulation(state.population);
    const drawn = heightsOf(state);
    // The population and its heights settle together, so a run never pairs one population's axis with another's bins.
    const { population, heights } = useSettled(
        useMemo(() => ({ population: chosen, heights: drawn }), [chosen, drawn]),
        SETTLE_MS,
    );
    const { lo, hi } = population;
    const intervalSize = Math.max(2, state.k);

    const populationMoments = useMemo(() => momentsOf(stats, population, heights), [stats, population, heights]);
    const center = populationMoments?.mean ?? 0;
    // Nothing to draw from until the population's mean is known.
    const ready = populationMoments !== undefined;

    const simulation = useDraws(
        { kind: 'sample-means', lo, hi, weights: heights, sampleSize: state.k, center },
        ready ? state.n : 0,
        seed,
    );
    const tStatistics = useDraws(
        { kind: 'sample-t', lo, hi, weights: heights, sampleSize: intervalSize, center },
        ready && intervals ? state.n : 0,
        seed,
    );
    const playback = usePlayback(simulation.received, state.n, false, speed);
    const shown = Math.min(playback.revealed, simulation.received);

    const theory = useMemo(() => {
        if (!populationMoments) return undefined;
        const root = Math.sqrt(state.k);
        return {
            mean: center,
            sd: populationMoments.sd / root,
            skewness: populationMoments.skewness / root,
            kurtosis: populationMoments.kurtosis / state.k,
        };
    }, [populationMoments, center, state.k]);

    const curve = useMemo(() => {
        if (!stats || !theory) return undefined;
        const xs = Float64Array.from({ length: CURVE_POINTS }, (_, i) => lo + ((hi - lo) * i) / (CURVE_POINTS - 1));
        return { xs, density: stats.pdf_grid(DistKind.Normal, [theory.mean, theory.sd], xs), ...theory };
    }, [stats, theory, lo, hi]);

    const running = useRef(new RunningShape());
    const sample = useMemo(() => {
        const moments = running.current.of(simulation.values, shown);
        return moments && { ...moments, mean: moments.mean + center };
    }, [simulation, shown, center]);

    const sampleOf = (index: number, size = state.k) =>
        stats ? stats.draw_sample(lo, hi, Float64Array.from(heights), size, index, seed) : undefined;

    const sampleStats = (start: number, count: number) => {
        if (!stats) return undefined;
        const both = stats.simulate_sample_stats(lo, hi, Float64Array.from(heights), intervalSize, start, count, seed);
        return { means: both.subarray(0, count), sds: both.subarray(count) };
    };

    return {
        stats,
        population,
        heights,
        populationMoments,
        simulation,
        playback,
        shown,
        axis: { domain: [lo, hi] },
        theory,
        curve,
        sample,
        sampleOf,
        intervalSize,
        sampleStats,
        tStatistics,
        redrawKey: `${population.id}:${state.k}:${state.n}:${seed}:${dark}`,
    };
}

// μ, σ, skewness, and excess kurtosis of a population with these bar heights, from the engine.
export function momentsOf(stats: Stats | undefined, population: Population, heights: number[]): Shape | undefined {
    if (!stats) return undefined;
    const [mean, sd, skewness, kurtosis] = stats.population_moments(
        population.lo,
        population.hi,
        Float64Array.from(heights),
    );

    return { mean, sd, skewness, kurtosis };
}

// The latest value once it has stopped changing for `delay` milliseconds.
function useSettled<T>(value: T, delay: number): T {
    const [settled, setSettled] = useState(value);

    useEffect(() => {
        const timer = setTimeout(() => setSettled(value), delay);
        return () => clearTimeout(timer);
    }, [value, delay]);

    return settled;
}
