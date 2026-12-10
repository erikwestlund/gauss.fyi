import { useEffect, useMemo, useRef, useState } from 'react';

import { usePrefersDark } from '@/hooks/useMediaQuery';
import { usePlayback } from '@/hooks/usePlayback';
import { useDraws } from '@/hooks/useSimulation';
import { useStats } from '@/hooks/useStats';
import { type Moments, RunningMoments } from '@/lib/examples';
import { type Population, type SamplingState, heightsOf, population as findPopulation } from '@/lib/populations';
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
    // Mean, SD, and skewness of that population.
    populationMoments: Moments | undefined;
    // The values of one sample, in the order drawn.
    sampleOf: (index: number) => Float64Array | undefined;
}

// Everything the averages walkthrough needs to run: the streamed sample
// averages, playback, their expected mean and SD (μ and σ/√n), the normal curve
// with those moments, and the moments of the averages shown.
export function useSamplingRun(state: SamplingState, seed: number, speed = 1): SamplingRun {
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

    const populationMoments = useMemo(() => momentsOf(stats, population, heights), [stats, population, heights]);
    const center = populationMoments?.mean ?? 0;

    const simulation = useDraws(
        { kind: 'sample-means', lo, hi, weights: heights, sampleSize: state.k, center },
        // Nothing to draw from until the population's mean is known.
        populationMoments ? state.n : 0,
        seed,
    );
    const playback = usePlayback(simulation.received, state.n, false, speed);
    const shown = Math.min(playback.revealed, simulation.received);

    const theory = useMemo(() => {
        if (!populationMoments) return undefined;
        const root = Math.sqrt(state.k);
        return { mean: center, sd: populationMoments.sd / root, skewness: populationMoments.skewness / root };
    }, [populationMoments, center, state.k]);

    const curve = useMemo(() => {
        if (!stats || !theory) return undefined;
        const xs = Float64Array.from({ length: CURVE_POINTS }, (_, i) => lo + ((hi - lo) * i) / (CURVE_POINTS - 1));
        return { xs, density: stats.pdf_grid(DistKind.Normal, [theory.mean, theory.sd], xs), ...theory };
    }, [stats, theory, lo, hi]);

    const running = useRef(new RunningMoments());
    const sample = useMemo(() => {
        const moments = running.current.of(simulation.values, shown);
        return moments && { ...moments, mean: moments.mean + center };
    }, [simulation, shown, center]);

    const sampleOf = (index: number) =>
        stats ? stats.draw_sample(lo, hi, Float64Array.from(heights), state.k, index, seed) : undefined;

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
        redrawKey: `${population.id}:${state.k}:${state.n}:${seed}:${dark}`,
    };
}

// Mean, SD, and skewness of a population with these bar heights, from the engine.
export function momentsOf(stats: Stats | undefined, population: Population, heights: number[]): Moments | undefined {
    if (!stats) return undefined;
    const [mean, sd, skewness] = stats.population_moments(population.lo, population.hi, Float64Array.from(heights));

    return { mean, sd, skewness };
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
