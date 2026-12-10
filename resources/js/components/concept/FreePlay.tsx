import type { ReactNode } from 'react';

import { NumberControl } from '@/components/controls/NumberControl';
import { DotPile } from '@/components/viz/DotPile';
import { DrawParts } from '@/components/viz/DrawParts';
import { type Example, type PageState, SEED_MAX } from '@/lib/examples';

import { MathCard } from './MathCard';
import { PlaybackButtons } from './PlaybackButtons';
import type { ExampleRun } from './useExampleRun';

interface Props {
    example: Example;
    state: PageState;
    seed: number;
    update: (change: Partial<PageState>) => void;
    setSeed: (seed: number) => void;
    run: ExampleRun;
    reducedMotion: boolean;
    actions?: ReactNode;
}

// All the controls at once: sliders, playback, the pile, and the latest draw's parts.
export function FreePlay({ example, state, seed, update, setSeed, run, reducedMotion, actions }: Props) {
    const latest = run.shown > 0 ? run.shown - 1 : undefined;

    return (
        <>
            <div className="flex flex-wrap items-baseline justify-between gap-2">
                <h2 className="text-2xl font-bold tracking-tight text-ink">{example.heading(state.n, state.k)}</h2>
                <div className="flex items-center gap-3">
                    <span className="rounded-full bg-paper-2 px-3 py-1 text-xs font-semibold text-ink-2">
                        seed <span className="font-mono text-ink">{seed}</span>
                    </span>
                    {actions}
                </div>
            </div>

            <div className="flex flex-col gap-2">
                <NumberControl
                    label={example.k.label}
                    value={state.k}
                    min={example.k.min}
                    max={example.k.max}
                    presets={example.k.presets}
                    onChange={(k) => update({ k })}
                />
                <NumberControl
                    label={example.n.label}
                    value={state.n}
                    min={example.n.min}
                    max={example.n.max}
                    step={example.n.step}
                    log={example.n.log}
                    presets={example.n.presets}
                    onChange={(n) => update({ n })}
                />
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
                <PlaybackButtons
                    playback={run.playback}
                    shown={run.shown}
                    total={state.n}
                    item={example.item.one}
                    reducedMotion={reducedMotion}
                    onReset={() => update({ k: example.k.default, n: example.n.default })}
                />
                <button
                    type="button"
                    className="btn"
                    onClick={() => setSeed(Math.floor(Math.random() * (SEED_MAX + 1)))}
                >
                    New seed
                </button>
            </div>

            <p className="font-mono text-xs text-ink-3" aria-live="polite">
                {run.simulation.error
                    ? `The simulation failed: ${run.simulation.error}`
                    : `${run.shown.toLocaleString()} of ${state.n.toLocaleString()} ${example.item.many} shown`}
            </p>

            {run.curve ? (
                <DotPile
                    values={run.simulation.values}
                    received={run.simulation.received}
                    shown={run.shown}
                    total={state.n}
                    center={example.center}
                    domain={run.axis.domain}
                    curve={run.curve}
                    unit={example.unit}
                    digits={example.digits}
                    item={example.item}
                    redrawKey={run.redrawKey}
                    summary={run.theory && { sample: run.sample, curve: run.theory }}
                    description={`${run.shown} ${example.item.many} stacked by value, with the normal curve that has the same mean and standard deviation.`}
                />
            ) : (
                <div className="h-[300px] animate-pulse rounded-2xl bg-paper-2" aria-label="Loading the simulation" />
            )}

            <div className="grid gap-4 md:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)]">
                <DrawParts
                    example={example}
                    parts={latest === undefined ? undefined : run.partsOf(latest)}
                    format={(value) => run.format(value)}
                />
                <MathCard
                    example={example}
                    k={state.k}
                    theory={run.theory}
                    sample={run.sample}
                    format={(value) => run.format(value, example.digits + 1)}
                />
            </div>
        </>
    );
}
