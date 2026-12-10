// The pile steps every walkthrough shares: a pile of draws, adding draws by
// hand, and watching thousands accumulate at a chosen speed.
import { useEffect, useRef } from 'react';

import { NumberControl } from '@/components/controls/NumberControl';
import { Stepper } from '@/components/controls/Stepper';
import { DotPile, type Marker } from '@/components/viz/DotPile';
import type { Example, PageState } from '@/lib/examples';

import type { ExampleRun } from './useExampleRun';

// What the pile steps need from a page, so any walkthrough with draws, a count
// of draws (`n`), and one main setting (`k`) can use them.
export type PileExample = Pick<Example, 'center' | 'unit' | 'digits' | 'item' | 'k' | 'n'> & {
    format?: (value: number, places: number) => string;
};
export type PileState = Pick<PageState, 'k' | 'n' | 'step'>;
export type PileRun = Pick<
    ExampleRun,
    'simulation' | 'playback' | 'shown' | 'axis' | 'theory' | 'curve' | 'sample' | 'redrawKey'
>;

// The hand step sizes dots for at least this many draws, then shrinks them as the pile grows.
export const HAND_SIZING = 1000;
const BATCHES = [1, 5, 50, 500, 5_000, 50_000, 500_000];
// Kept in the browser as 8-byte numbers: 10 million draws use 80 MB.
export const MAX_DRAWS = 10_000_000;

// Speed halves or doubles with each press, from ¼× to 16×.
const MIN_SPEED = 0.25;
const MAX_SPEED = 16;
const formatSpeed = (value: number) => (value < 1 ? `1/${1 / value}×` : `${value}×`);

interface PileProps {
    example: PileExample;
    run: PileRun;
    state: PileState;
    // How many draws the dots are sized for; defaults to the run's count.
    total?: number;
    markers?: Marker[];
    plain?: boolean;
    description: string;
}

export function PileFigure({ example, run, state, total, markers, plain, description }: PileProps) {
    if (!run.curve) {
        return <div className="h-[300px] animate-pulse rounded-2xl bg-paper-2" aria-label="Loading the simulation" />;
    }

    return (
        <DotPile
            values={run.simulation.values}
            received={run.simulation.received}
            shown={run.shown}
            total={total ?? state.n}
            center={example.center}
            domain={run.axis.domain}
            curve={run.curve}
            unit={example.unit}
            digits={example.digits}
            format={example.format}
            item={example.item}
            redrawKey={run.redrawKey}
            plain={plain}
            summary={run.theory && { sample: run.sample, curve: run.theory }}
            markers={markers}
            description={description}
        />
    );
}

interface ControlProps {
    example: PileExample;
    run: PileRun;
    state: PileState;
    update: (change: Partial<PileState>) => void;
}

// Add 1, 5, 50, … draws at a time, with no cap short of MAX_DRAWS.
export function HandControls({ example, run, state, update }: ControlProps) {
    const target = useRef(run.playback.revealed);

    useEffect(() => {
        target.current = run.playback.revealed;
    }, [run.playback.revealed]);

    // Quick clicks land before the next render, so the running target lives in a ref.
    const add = (batch: number) => {
        const before = target.current;
        const next = Math.min(MAX_DRAWS, before + batch);
        target.current = next;
        if (next > state.n) update({ n: next });
        run.playback.add(next - before);
    };

    return (
        <div className="flex w-full flex-col gap-2">
            <div className="flex flex-wrap gap-2.5">
                {BATCHES.map((batch, i) => (
                    <button
                        key={batch}
                        type="button"
                        className={i === 0 ? 'btn btn-primary' : 'btn'}
                        onClick={() => add(batch)}
                        disabled={run.playback.revealed >= MAX_DRAWS}
                    >
                        Add {batch.toLocaleString()}
                    </button>
                ))}
                <button type="button" className="btn" onClick={run.playback.reset}>
                    Clear
                </button>
            </div>
            <span className="font-mono text-xs text-ink-3" aria-live="polite">
                {run.shown.toLocaleString()} {run.shown === 1 ? example.item.one : example.item.many}
                {run.playback.revealed > run.shown ? ', computing more…' : ''}
            </span>
        </div>
    );
}

export function CountControl({ example, state, update }: Omit<ControlProps, 'run'>) {
    return (
        <NumberControl
            label={example.n.label}
            value={state.n}
            min={example.n.min}
            max={example.n.max}
            log={example.n.log}
            presets={example.n.presets}
            stepper
            onChange={(n) => update({ n })}
        />
    );
}

export function KControl({ example, state, update }: Omit<ControlProps, 'run'>) {
    return (
        <NumberControl
            label={example.k.label}
            value={state.k}
            min={example.k.min}
            max={example.k.max}
            log={example.k.log}
            presets={example.k.presets}
            onChange={(k) => update({ k })}
        />
    );
}

interface PlayProps extends ControlProps {
    reducedMotion: boolean;
    speed: number;
    setSpeed: (speed: number) => void;
}

// Play, Reset (which also restores the defaults), how many draws, and how fast.
export function PlayControls({ example, run, state, update, reducedMotion, speed, setSpeed }: PlayProps) {
    const reset = () => {
        run.playback.reset();
        update({ k: example.k.default, n: example.n.default });
        setSpeed(1);
    };

    return (
        <div className="flex w-full flex-col gap-3">
            <div className="flex flex-wrap items-center gap-2.5">
                {run.playback.playing ? (
                    <button type="button" className="btn btn-primary" onClick={run.playback.pause}>
                        Pause
                    </button>
                ) : (
                    <button
                        type="button"
                        className="btn btn-primary"
                        onClick={reducedMotion ? run.playback.showAll : run.playback.play}
                        disabled={run.shown >= state.n}
                    >
                        Play
                    </button>
                )}
                <button type="button" className="btn" onClick={reset}>
                    Reset
                </button>
                <span className="font-mono text-xs text-ink-3" aria-live="polite">
                    {run.shown.toLocaleString()} of {state.n.toLocaleString()} {example.item.many}
                </span>
            </div>
            <CountControl example={example} state={state} update={update} />
            <Stepper
                label="Speed"
                value={formatSpeed(speed)}
                onDecrease={() => setSpeed(speed / 2)}
                onIncrease={() => setSpeed(speed * 2)}
                canDecrease={speed > MIN_SPEED}
                canIncrease={speed < MAX_SPEED}
                decreaseLabel="Slower"
                increaseLabel="Faster"
            />
        </div>
    );
}

// Moving between steps: pile steps start empty, and later steps show every draw.
export function usePileSteps(
    example: PileExample,
    run: PileRun,
    state: PileState,
    update: (change: Partial<PileState>) => void,
    { hand, play }: { hand: number; play: number },
) {
    useEffect(() => {
        if (state.step > play) run.playback.showAll();
        // showAll reads the latest count; only a count, step, or setting change should trigger it.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [state.n, state.step, state.k]);

    return (next: number) => {
        update(next === play ? { step: next, n: Math.max(state.n, example.n.default) } : { step: next });
        if (next === hand || next === play) run.playback.reset();
        else if (next > play) run.playback.showAll();
    };
}
