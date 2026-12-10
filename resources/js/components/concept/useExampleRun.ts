import { useMemo, useRef } from 'react';

import { usePrefersDark } from '@/hooks/useMediaQuery';
import { type Playback, usePlayback } from '@/hooks/usePlayback';
import { type Simulation, useSimulation } from '@/hooks/useSimulation';
import { useStats } from '@/hooks/useStats';
import { type Axis, type Example, type Moments, type PageState, RunningMoments } from '@/lib/examples';
import { toShockKind } from '@/lib/shock-kind';
import { DistKind, type Stats } from '@/lib/stats';

const CURVE_POINTS = 241;

export interface ExampleRun {
    stats: Stats | undefined;
    simulation: Simulation;
    playback: Playback;
    shown: number;
    axis: Axis;
    theory: Moments | undefined;
    curve: { xs: Float64Array; density: Float64Array; mean: number; sd: number } | undefined;
    sample: Moments | undefined;
    // The parts of any draw: [noise, part₁, …, part_k], without the center.
    partsOf: (draw: number) => Float64Array | undefined;
    format: (value: number, digits?: number) => string;
    redrawKey: string;
}

// Everything one example needs to run: the streamed draws, playback, the
// normal curve with matching mean and SD, and the moments to compare them.
export function useExampleRun(
    example: Example,
    state: PageState,
    seed: number,
    autoplay: boolean,
    speed = 1,
): ExampleRun {
    const stats = useStats();
    const dark = usePrefersDark();
    const scale = example.scale(state.k);
    const shocks = example.shocks(state.k);
    const kind = toShockKind(example.shock);
    const axis = useMemo(() => example.axis(state.k), [example, state.k]);

    const simulation = useSimulation({
        shock: example.shock,
        // The engine's k counts shocks: two per gene in the genetics example.
        k: shocks,
        scale,
        noiseSd: example.noiseSd,
        n: state.n,
        seed,
    });
    const playback = usePlayback(simulation.received, state.n, autoplay, speed);
    const shown = Math.min(playback.revealed, simulation.received);

    const theory = useMemo(() => {
        if (!stats) return undefined;
        const [, sd, skewness] = stats.process_moments(kind, shocks, scale, example.noiseSd);
        return { mean: example.center, sd, skewness };
    }, [stats, kind, shocks, scale, example]);

    const curve = useMemo(() => {
        if (!stats || !theory) return undefined;
        const [lo, hi] = axis.domain;
        const xs = Float64Array.from({ length: CURVE_POINTS }, (_, i) => lo + ((hi - lo) * i) / (CURVE_POINTS - 1));
        return { xs, density: stats.pdf_grid(DistKind.Normal, [theory.mean, theory.sd], xs), ...theory };
    }, [stats, theory, axis]);

    const running = useRef(new RunningMoments());
    const sample = useMemo(() => {
        const moments = running.current.of(simulation.values, shown);
        return moments && { ...moments, mean: moments.mean + example.center };
    }, [simulation, shown, example]);

    const partsOf = (draw: number) =>
        stats ? stats.draw_parts(kind, shocks, scale, example.noiseSd, draw, seed) : undefined;

    const format = (value: number, digits = example.digits) =>
        example.unit === '″' ? `${value.toFixed(digits)}″` : `${value.toFixed(digits)} ${example.unit}`;

    return {
        stats,
        simulation,
        playback,
        shown,
        axis,
        theory,
        curve,
        sample,
        partsOf,
        format,
        redrawKey: `${example.id}:${state.k}:${state.n}:${seed}:${dark}`,
    };
}
