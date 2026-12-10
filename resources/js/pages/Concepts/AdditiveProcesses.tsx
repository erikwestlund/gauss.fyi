import { useEffect, useMemo, useRef, useState } from 'react';

import { PlaybackControls } from '@/components/controls/PlaybackControls';
import { SeedInput } from '@/components/controls/SeedInput';
import { SegmentedControl } from '@/components/controls/SegmentedControl';
import { ShareButton } from '@/components/controls/ShareButton';
import { Slider } from '@/components/controls/Slider';
import { Tex } from '@/components/math/Tex';
import { HistogramWithDensity } from '@/components/viz/HistogramWithDensity';
import { ShockStrip } from '@/components/viz/ShockStrip';
import { usePrefersDark, usePrefersReducedMotion } from '@/hooks/useMediaQuery';
import { useSimulation } from '@/hooks/useSimulation';
import { useStats } from '@/hooks/useStats';
import { ConceptLayout } from '@/layouts/ConceptLayout';
import {
    type AdditiveState,
    Histogram,
    LIMITS,
    type Moments,
    SHOCKS,
    parseSeed,
    parseState,
    plotRange,
    sampleMoments,
    serializeState,
} from '@/lib/additive';
import { toShockKind } from '@/lib/shock-kind';
import { DistKind } from '@/lib/stats';
import type { ConceptPageProps } from '@/types/concept';

const CURVE_POINTS = 241;

export default function AdditiveProcesses({ concept, exploration }: ConceptPageProps) {
    const reducedMotion = usePrefersReducedMotion();
    const dark = usePrefersDark();
    const stats = useStats();

    const [state, setState] = useState<AdditiveState>(() => parseState(exploration?.state));
    const [seed, setSeed] = useState(() => parseSeed(exploration?.seed));
    const update = (change: Partial<AdditiveState>) => setState((current) => ({ ...current, ...change }));

    const simulation = useSimulation({ ...state, seed });
    const playback = usePlayback(simulation.received, state.reps, !exploration && !reducedMotion);

    const kind = toShockKind(state.shock);
    const shockMoments = useMemo(() => stats && toMoments(stats.shock_moments(kind)), [stats, kind]);
    const sumMoments = useMemo(() => stats && toMoments(stats.sum_moments(kind, state.k)), [stats, kind, state.k]);
    const range = useMemo(
        () => (sumMoments ? plotRange(state.shock, sumMoments, state.k) : undefined),
        [state.shock, sumMoments, state.k],
    );

    // Bins of every computed draw fix the y range up front; bins of the revealed draws are drawn.
    const allDraws = useMemo(() => {
        if (!range) return undefined;
        const histogram = new Histogram(range[0], range[1]);
        histogram.add(simulation.sums, 0, simulation.received);
        return histogram;
    }, [simulation, range]);
    const shown = Math.min(playback.revealed, simulation.received);
    const revealedDraws = useMemo(() => {
        if (!range) return undefined;
        const histogram = new Histogram(range[0], range[1]);
        histogram.add(simulation.sums, 0, shown);
        return histogram;
    }, [simulation, shown, range]);

    const curve = useMemo(() => {
        if (!stats || !range || !sumMoments) return undefined;
        const xs = Float64Array.from(
            { length: CURVE_POINTS },
            (_, i) => range[0] + ((range[1] - range[0]) * i) / (CURVE_POINTS - 1),
        );
        return { xs, ys: stats.pdf_grid(DistKind.Normal, [sumMoments.mean, sumMoments.sd], xs) };
    }, [stats, sumMoments, range]);

    const currentDraw = shown > 0 ? shown - 1 : undefined;
    const shocks = useMemo(
        () => (stats && currentDraw !== undefined ? stats.draw_shocks(kind, state.k, currentDraw, seed) : undefined),
        [stats, kind, state.k, currentDraw, seed],
    );
    const sample = sampleMoments(simulation.sums, shown);

    const yMax = curve && allDraws ? Math.max(Math.max(...curve.ys), allDraws.maxDensity()) * 1.08 : 1;
    const format = useMemo(() => formatter(range), [range]);

    return (
        <ConceptLayout title={concept.title} summary={concept.summary}>
            <div className="grid gap-8 lg:grid-cols-[18rem_1fr]">
                <aside className="flex flex-col gap-6" aria-label="Controls">
                    <SegmentedControl
                        legend="Shock"
                        options={SHOCKS}
                        value={state.shock}
                        onChange={(shock) => update({ shock })}
                    />
                    <Slider
                        label="Shocks per draw (k)"
                        value={state.k}
                        min={LIMITS.k.min}
                        max={LIMITS.k.max}
                        onChange={(k) => update({ k })}
                        help="Each draw adds up this many independent shocks."
                    />
                    <Slider
                        label="Draws"
                        value={state.reps}
                        min={LIMITS.reps.min}
                        max={LIMITS.reps.max}
                        step={LIMITS.reps.step}
                        onChange={(reps) => update({ reps })}
                        format={(value) => value.toLocaleString()}
                    />
                    <SeedInput value={seed} max={LIMITS.seed.max} onChange={setSeed} />
                    <PlaybackControls
                        playing={playback.playing}
                        finished={shown >= state.reps}
                        onPlay={() => playback.play(reducedMotion)}
                        onPause={playback.pause}
                        onStep={playback.step}
                        onReset={playback.reset}
                    />
                    <ShareButton conceptSlug={concept.slug} state={serializeState(state)} seed={seed} />
                </aside>

                <section className="flex min-w-0 flex-col gap-6" aria-label="Simulation">
                    <p className="text-sm text-ink-2 tabular-nums" aria-live="polite">
                        {simulation.error
                            ? `The simulation failed: ${simulation.error}`
                            : `${shown.toLocaleString()} of ${state.reps.toLocaleString()} draws shown.`}
                    </p>
                    {revealedDraws && curve ? (
                        <HistogramWithDensity
                            histogram={revealedDraws}
                            yMax={yMax}
                            curve={curve}
                            labels={{
                                bars: `Sums of ${state.k} ${state.k === 1 ? 'shock' : 'shocks'}`,
                                curve: 'Normal with the same mean and SD',
                                x: 'Sum',
                            }}
                            marker={shown > 0 ? simulation.sums[shown - 1] : undefined}
                            format={format}
                            redrawKey={`${state.shock}:${state.k}:${seed}:${dark}`}
                            description={`Histogram of ${shown} simulated sums of ${state.k} ${state.shock} shocks, with the normal density that has the same mean and standard deviation.`}
                        />
                    ) : (
                        <div
                            className="h-[372px] animate-pulse rounded-lg bg-grid"
                            aria-label="Loading the simulation"
                        />
                    )}

                    <div className="grid gap-6 md:grid-cols-2">
                        <div className="flex flex-col gap-2">
                            <h2 className="text-sm font-medium text-ink">
                                {currentDraw === undefined
                                    ? 'One draw'
                                    : `Draw ${(currentDraw + 1).toLocaleString()}, shock by shock`}
                            </h2>
                            <ShockStrip shocks={shocks} drawNumber={(currentDraw ?? 0) + 1} format={format} />
                            <p className="text-xs text-ink-3">
                                Each bar is one shock, starting where the running total stood. The dark line is the sum,
                                marked on the histogram with a dashed line.
                            </p>
                        </div>
                        <div className="flex flex-col gap-3">
                            <h2 className="text-sm font-medium text-ink">The sum of k shocks</h2>
                            {shockMoments && sumMoments && (
                                <SumMath k={state.k} shock={shockMoments} sum={sumMoments} />
                            )}
                            {sumMoments && <MomentsTable theory={sumMoments} sample={sample} />}
                        </div>
                    </div>
                </section>
            </div>

            <Explanation />
        </ConceptLayout>
    );
}

interface Playback {
    revealed: number;
    playing: boolean;
    play: (instant: boolean) => void;
    pause: () => void;
    step: () => void;
    reset: () => void;
}

// Playback only decides how many computed draws are shown. The worker computes
// ahead, so Play never waits on it, and changing a control keeps the count shown.
function usePlayback(available: number, total: number, autoplay: boolean): Playback {
    const [revealed, setRevealed] = useState(autoplay ? 0 : total);
    const [playing, setPlaying] = useState(autoplay);
    const availableRef = useRef(available);

    useEffect(() => {
        availableRef.current = available;
    }, [available]);

    useEffect(() => setRevealed((current) => Math.min(current, total)), [total]);

    useEffect(() => {
        if (playing && revealed >= total) setPlaying(false);
    }, [playing, revealed, total]);

    useEffect(() => {
        if (!playing) return;

        let frame = requestAnimationFrame(function tick() {
            // Slow at first so single draws are visible, then about 4% more per frame.
            setRevealed((current) =>
                Math.min(total, availableRef.current, current + Math.max(1, Math.ceil(current * 0.04))),
            );
            frame = requestAnimationFrame(tick);
        });

        return () => cancelAnimationFrame(frame);
    }, [playing, total]);

    return {
        revealed,
        playing,
        play: (instant) => {
            if (instant) setRevealed(total);
            else setPlaying(true);
        },
        pause: () => setPlaying(false),
        step: () => {
            setPlaying(false);
            setRevealed((current) => Math.min(total, current + 1));
        },
        reset: () => {
            setPlaying(false);
            setRevealed(0);
        },
    };
}

function SumMath({ k, shock, sum }: { k: number; shock: Moments; sum: Moments }) {
    const n = (value: number) => value.toFixed(3);
    const terms = k === 1 ? 'X_1' : k === 2 ? 'X_1 + X_2' : String.raw`X_1 + X_2 + \cdots + X_{${k}}`;

    return (
        <Tex display className="overflow-x-auto text-ink">
            {String.raw`\begin{aligned}
S_k &= ${terms} \\
\mathbb{E}[S_k] &= k\mu = ${k} \times ${n(shock.mean)} = ${n(sum.mean)} \\
\operatorname{SD}(S_k) &= \sigma\sqrt{k} = ${n(shock.sd)} \times \sqrt{${k}} = ${n(sum.sd)} \\
\operatorname{skew}(S_k) &= \gamma / \sqrt{k} = ${n(shock.skewness)} / \sqrt{${k}} = ${n(sum.skewness)}
\end{aligned}`}
        </Tex>
    );
}

function MomentsTable({ theory, sample }: { theory: Moments; sample: Moments | undefined }) {
    const rows: [string, keyof Moments][] = [
        ['Mean', 'mean'],
        ['SD', 'sd'],
        ['Skewness', 'skewness'],
    ];

    return (
        <table className="w-full text-sm tabular-nums">
            <caption className="sr-only">Theoretical and sample moments of the sum</caption>
            <thead>
                <tr className="border-b border-rule text-left text-ink-3">
                    <th scope="col" className="py-1 font-normal">
                        Sum
                    </th>
                    <th scope="col" className="py-1 text-right font-normal">
                        Theory
                    </th>
                    <th scope="col" className="py-1 text-right font-normal">
                        Draws shown
                    </th>
                </tr>
            </thead>
            <tbody>
                {rows.map(([label, key]) => (
                    <tr key={key} className="border-b border-grid">
                        <th scope="row" className="py-1 text-left font-normal text-ink-2">
                            {label}
                        </th>
                        <td className="py-1 text-right text-ink">{theory[key].toFixed(3)}</td>
                        <td className="py-1 text-right text-ink">{sample ? sample[key].toFixed(3) : '–'}</td>
                    </tr>
                ))}
            </tbody>
        </table>
    );
}

function Explanation() {
    return (
        <article className="flex max-w-3xl flex-col gap-4 text-ink-2 [&_h2]:mt-4 [&_h2]:font-serif [&_h2]:text-2xl [&_h2]:text-ink">
            <h2>What the figure shows</h2>
            <p>
                Each draw adds up k independent shocks from the same distribution. The bars are a histogram of many such
                sums, scaled as a density. The curve is the normal distribution with the same mean and standard
                deviation as the sum. The figure does not fit that curve to the bars. It follows from the shock's mean
                and standard deviation alone.
            </p>
            <h2>Why the sum becomes normal</h2>
            <p>
                Adding independent shocks adds their means and their variances, so the sum has mean kμ and standard
                deviation σ√k. Those two numbers pin down the curve. The central limit theorem says more: as k grows,
                the whole shape of the sum approaches that normal curve, whatever the shocks look like, as long as their
                variance is finite.
            </p>
            <p>
                The speed depends on the shock. Skewness, the lopsidedness of a distribution, shrinks as γ/√k.
                Exponential shocks start with skewness 2, so the sum of 4 still has skewness 1 and the sum of 100 still
                has 0.2. Uniform and bimodal shocks are symmetric, so their sums lose their odd shapes within a handful
                of shocks.
            </p>
            <h2>Things to try</h2>
            <ul className="list-disc pl-5">
                <li>Set k to 1 to see the shock itself, then raise k one step at a time.</li>
                <li>With skewed shocks, find the k where the bars stop leaning right of the curve.</li>
                <li>With bimodal shocks, watch the two humps become three at k = 2 before they blend together.</li>
                <li>Change the seed. The details of the histogram move, and the shape it settles into does not.</li>
            </ul>
        </article>
    );
}

function toMoments([mean, sd, skewness]: Float64Array): Moments {
    return { mean, sd, skewness };
}

function formatter(range: [number, number] | undefined): (value: number) => string {
    const span = range ? range[1] - range[0] : 1;
    const digits = span < 2 ? 2 : span < 20 ? 1 : 0;

    return (value) => value.toFixed(digits);
}
