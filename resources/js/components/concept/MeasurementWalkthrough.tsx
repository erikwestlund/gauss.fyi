import { type ReactNode, useEffect, useRef, useState } from 'react';

import { NumberControl } from '@/components/controls/NumberControl';
import { Stepper } from '@/components/controls/Stepper';
import { Tex } from '@/components/math/Tex';
import { DotPile } from '@/components/viz/DotPile';
import { SkyRuler } from '@/components/viz/SkyRuler';
import { ERROR_SOURCES, type Example, type PageState } from '@/lib/examples';

import { MathCard } from './MathCard';
import type { ExampleRun } from './useExampleRun';
import { type Step, Walkthrough } from './Walkthrough';

interface Props {
    example: Example;
    state: PageState;
    update: (change: Partial<PageState>) => void;
    run: ExampleRun;
    reducedMotion: boolean;
    actions?: ReactNode;
    speed: number;
    setSpeed: (speed: number) => void;
}

// The step where sightings are added by hand, then the step where they play in.
const HAND_STEP = 3;
const PLAY_STEP = 4;
// The hand step sizes dots for at least this many sightings, then shrinks them as the pile grows.
const HAND_SIZING = 1000;
const BATCHES = [1, 5, 50, 500, 5_000, 50_000, 500_000];
// Kept in the browser as 8-byte numbers: 10 million sightings use 80 MB.
const MAX_SIGHTINGS = 10_000_000;
const PLAY_DEFAULT = 5_000;

// Speed halves or doubles with each press, from ¼× to 16×.
const MIN_SPEED = 0.25;
const MAX_SPEED = 16;
const formatSpeed = (value: number) => (value < 1 ? `1/${1 / value}×` : `${value}×`);

// Gauss's example, one idea per step: a true position, one sighting that
// misses, the miss as a sum of small errors (Hagen), sightings added by hand,
// thousands of sightings, more error sources, and the history that gave the
// curve its name.
export function MeasurementWalkthrough({
    example,
    state,
    update,
    run,
    reducedMotion,
    actions,
    speed,
    setSpeed,
}: Props) {
    const [sighting, setSighting] = useState(0);
    const handTarget = useRef(run.playback.revealed);

    useEffect(() => {
        handTarget.current = run.playback.revealed;
    }, [run.playback.revealed]);
    const parts = run.partsOf(sighting);
    const errors = parts ? Array.from(parts.subarray(1)) : [];
    const miss = errors.reduce((sum, error) => sum + error, 0);
    const current = { number: sighting + 1, errors };

    const signed = (value: number) => `${value >= 0 ? '+' : '−'}${run.format(Math.abs(value))}`;
    const nextSighting = (
        <button type="button" className="btn btn-primary" onClick={() => setSighting((n) => n + 1)}>
            Take another sighting
        </button>
    );

    const pile = (options: { markers?: boolean; plain?: boolean; total?: number } = {}) =>
        run.curve ? (
            <DotPile
                values={run.simulation.values}
                received={run.simulation.received}
                shown={run.shown}
                total={options.total ?? state.n}
                center={example.center}
                domain={run.axis.domain}
                curve={run.curve}
                unit={example.unit}
                digits={example.digits}
                item={example.item}
                redrawKey={run.redrawKey}
                plain={options.plain}
                summary={run.theory && { sample: run.sample, curve: run.theory }}
                markers={
                    options.markers && run.sample
                        ? [
                              { value: 0, label: 'true position', tone: 'gold' },
                              { value: run.sample.mean, label: `average: ${signed(run.sample.mean)}`, tone: 'ink' },
                          ]
                        : undefined
                }
                description={`${run.shown} sightings stacked by how far they missed, with the normal curve that has the same mean and standard deviation.`}
            />
        ) : (
            <div className="h-[300px] animate-pulse rounded-2xl bg-paper-2" aria-label="Loading the simulation" />
        );

    // Reset clears the pile and restores the step's settings: count, error sources, and speed.
    const resetPlay = () => {
        run.playback.reset();
        update({ k: example.k.default, n: PLAY_DEFAULT });
        setSpeed(1);
    };

    const countControl = (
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

    const steps: Step[] = [
        {
            label: 'True position',
            title: 'A star has one true position',
            body: (
                <p>
                    Astronomers record where a star sits in the sky. This star has one true east–west position, marked
                    at 0. Distances are in arcseconds (″), each 1/3600 of a degree.
                </p>
            ),
            figure: <SkyRuler />,
        },
        {
            label: 'One sighting',
            title: 'Each sighting misses a little',
            body: (
                <p>
                    No measurement is exact. Sighting {sighting + 1} lands {signed(miss)} from the true position. Take a
                    few more sightings. Each one misses by a different amount.
                </p>
            ),
            figure: <SkyRuler sighting={current} />,
            controls: nextSighting,
        },
        {
            label: 'Many small errors',
            title: 'A miss is many small errors added together',
            body: (
                <>
                    <p>
                        In 1837 the engineer Gotthilf Hagen proposed that every measurement error is the sum of many
                        small, independent errors. Here, {state.k} sources each push the sighting by up to 0.5″ in
                        either direction, with every amount equally likely. Some push right and some push left, so they
                        partly cancel.
                    </p>
                    <Tex className="text-[17px] text-ink">{example.formula(state.k)}</Tex>
                </>
            ),
            figure: <SkyRuler sighting={current} sources={ERROR_SOURCES} breakdown />,
            controls: nextSighting,
        },
        {
            label: 'Add sightings',
            title: 'Add sightings and see where they land',
            body: (
                <p>
                    Each dot is one sighting, placed at its total miss. Add a few at a time, then add more, and watch
                    where they collect.
                </p>
            ),
            figure: pile({ total: Math.max(HAND_SIZING, run.shown) }),
            controls: (
                <div className="flex w-full flex-col gap-2">
                    <div className="flex flex-wrap gap-2.5">
                        {BATCHES.map((batch, i) => (
                            <button
                                key={batch}
                                type="button"
                                className={i === 0 ? 'btn btn-primary' : 'btn'}
                                onClick={() => addByHand(batch)}
                                disabled={run.playback.revealed >= MAX_SIGHTINGS}
                            >
                                Add {batch.toLocaleString()}
                            </button>
                        ))}
                        <button type="button" className="btn" onClick={run.playback.reset}>
                            Clear
                        </button>
                    </div>
                    <span className="font-mono text-xs text-ink-3" aria-live="polite">
                        {run.shown.toLocaleString()} {run.shown === 1 ? 'sighting' : 'sightings'}
                        {run.playback.revealed > run.shown ? ', computing more…' : ''}
                    </span>
                </div>
            ),
        },
        {
            label: 'Watch them arrive',
            title: `Watch ${state.n.toLocaleString()} sightings arrive`,
            body: (
                <p>
                    Press Play. Most sightings land near the true position. A large miss needs most of the errors to
                    push the same way, and that is rare. Set how many sightings to collect and how fast they arrive.
                </p>
            ),
            figure: pile(),
            controls: (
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
                        <button type="button" className="btn" onClick={resetPlay}>
                            Reset
                        </button>
                        <span className="font-mono text-xs text-ink-3" aria-live="polite">
                            {run.shown.toLocaleString()} of {state.n.toLocaleString()} sightings
                        </span>
                    </div>
                    {countControl}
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
            ),
        },
        {
            label: 'More error sources',
            title: 'More error sources bring the pile closer to the normal curve',
            body: (
                <p>
                    With one error source, every miss between −0.5″ and +0.5″ is equally likely, so the pile is flat.
                    With two, it forms a triangle. By six it closely follows the normal curve, and more sources make the
                    match closer still.
                </p>
            ),
            figure: (
                <div className="flex flex-col gap-4">
                    {pile()}
                    <MathCard
                        example={example}
                        k={state.k}
                        theory={run.theory}
                        sample={run.sample}
                        format={(value) => run.format(value, example.digits + 1)}
                    />
                </div>
            ),
            controls: (
                <div className="flex w-full flex-col gap-2">
                    <NumberControl
                        label={example.k.label}
                        value={state.k}
                        min={example.k.min}
                        max={example.k.max}
                        presets={example.k.presets}
                        onChange={(k) => update({ k })}
                    />
                    {countControl}
                    <div>
                        <button
                            type="button"
                            className="btn"
                            onClick={() => update({ k: example.k.default, n: PLAY_DEFAULT })}
                        >
                            Reset
                        </button>
                    </div>
                </div>
            ),
        },
        {
            label: 'Gauss and Ceres',
            title: 'The curve is named after Gauss',
            body: (
                <>
                    <p>
                        In 1801 Giuseppe Piazzi found the dwarf planet Ceres and then lost it behind the Sun. Carl
                        Friedrich Gauss, then 24, used Piazzi's few imperfect sightings to compute its orbit.
                        Astronomers found Ceres again close to where he predicted.
                    </p>
                    <p>
                        In 1809 Gauss published the method. He tied the normal curve to measurement error. The normal
                        curve is the error curve under which the average of many sightings is the most likely true
                        position. That is why the normal distribution is also called the Gaussian distribution. Abraham
                        de Moivre had found the same curve in 1733 from counts of coin flips.
                    </p>
                    {run.sample && run.theory && (
                        <p>
                            Here, the average of {run.shown.toLocaleString()} sightings is {signed(run.sample.mean)}{' '}
                            from the true position. A typical single sighting misses by about{' '}
                            {run.format(run.theory.sd)}.
                        </p>
                    )}
                </>
            ),
            figure: pile({ markers: true, plain: true }),
        },
    ];

    // Quick clicks land before the next render, so the running target lives in a ref.
    const addByHand = (batch: number) => {
        const before = handTarget.current;
        const target = Math.min(MAX_SIGHTINGS, before + batch);
        handTarget.current = target;
        if (target > state.n) update({ n: target });
        run.playback.add(target - before);
    };

    // Past the play step every sighting is shown, so a new count shows all of them too.
    useEffect(() => {
        if (state.step > PLAY_STEP) run.playback.showAll();
        // showAll reads the latest count; only a count or step change should trigger it.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [state.n, state.step]);

    // Both pile steps start empty; the play step collects at least 5,000. Later steps show every sighting.
    const go = (next: number) => {
        update(next === PLAY_STEP ? { step: next, n: Math.max(state.n, PLAY_DEFAULT) } : { step: next });
        if (next === HAND_STEP || next === PLAY_STEP) run.playback.reset();
        else if (next > PLAY_STEP) run.playback.showAll();
    };

    return <Walkthrough steps={steps} current={state.step} onChange={go} actions={actions} />;
}
