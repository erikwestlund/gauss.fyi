import { type ReactNode, useState } from 'react';

import { Slider } from '@/components/controls/Slider';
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
}

// The step where sightings are added by hand, then the step where they play in.
const HAND_STEP = 3;
const PLAY_STEP = 4;
// Room for sightings added by hand; dots are sized so this many fit.
const HAND_CAPACITY = 1000;
const BATCHES = [1, 5, 50, 500];

// Gauss's example, one idea per step: a true position, one sighting that
// misses, the miss as a sum of small errors (Hagen), sightings added by hand,
// thousands of sightings, more error sources, and the history that gave the
// curve its name.
export function MeasurementWalkthrough({ example, state, update, run, reducedMotion, actions }: Props) {
    const [sighting, setSighting] = useState(0);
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

    const steps: Step[] = [
        {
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
            title: 'Each sighting misses a little',
            body: (
                <p>
                    No measurement is exact. Sighting {sighting + 1} lands {signed(miss)} from the true position. Take a
                    few more sightings, and each one misses by a different amount.
                </p>
            ),
            figure: <SkyRuler sighting={current} />,
            controls: nextSighting,
        },
        {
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
            title: 'Add sightings and see where they land',
            body: (
                <p>
                    Each dot is one sighting, placed at its total miss. Add a few at a time, then add more, and watch
                    where they collect.
                </p>
            ),
            figure: pile({ total: HAND_CAPACITY }),
            controls: (
                <>
                    {BATCHES.map((batch, i) => (
                        <button
                            key={batch}
                            type="button"
                            className={i === 0 ? 'btn btn-primary' : 'btn'}
                            onClick={() => run.playback.add(Math.min(batch, HAND_CAPACITY - run.shown))}
                            disabled={run.shown >= HAND_CAPACITY}
                        >
                            Add {batch}
                        </button>
                    ))}
                    <button type="button" className="btn" onClick={run.playback.reset}>
                        Clear
                    </button>
                    <span className="font-mono text-xs text-ink-3" aria-live="polite">
                        {run.shown.toLocaleString()} {run.shown === 1 ? 'sighting' : 'sightings'}
                    </span>
                </>
            ),
        },
        {
            title: `Watch ${state.n.toLocaleString()} sightings arrive`,
            body: (
                <p>
                    Press Play. Most sightings land near the true position. A large miss needs most of the errors to
                    push the same way, and that is rare.
                </p>
            ),
            figure: pile(),
            controls: (
                <>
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
                    <button type="button" className="btn" onClick={run.playback.reset}>
                        Reset
                    </button>
                    <span className="font-mono text-xs text-ink-3" aria-live="polite">
                        {run.shown.toLocaleString()} of {state.n.toLocaleString()} sightings
                    </span>
                </>
            ),
        },
        {
            title: 'More error sources, closer to the normal curve',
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
                <Slider
                    label={example.k.label}
                    value={state.k}
                    min={example.k.min}
                    max={example.k.max}
                    onChange={(k) => update({ k })}
                />
            ),
        },
        {
            title: 'Why the curve is named after Gauss',
            body: (
                <>
                    <p>
                        In 1801 Giuseppe Piazzi found the dwarf planet Ceres, then lost it behind the Sun. Carl
                        Friedrich Gauss, then 24, used Piazzi's few imperfect sightings to compute its orbit.
                        Astronomers found Ceres again close to where he predicted.
                    </p>
                    <p>
                        In 1809 Gauss published the method. He tied the normal curve to measurement error: it is the
                        error curve under which the average of many sightings is the most likely true position. That is
                        why the normal distribution is also called the Gaussian distribution. Abraham de Moivre had
                        found the same curve in 1733, from counts of coin flips.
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

    // Both pile steps start empty; later steps show every sighting.
    const go = (next: number) => {
        update({ step: next });
        if (next === HAND_STEP || next === PLAY_STEP) run.playback.reset();
        else if (next > PLAY_STEP) run.playback.showAll();
    };

    return <Walkthrough steps={steps} current={state.step} onChange={go} actions={actions} />;
}
