import { useState } from 'react';

import { Cite } from '@/components/cite/Cite';
import { Tex } from '@/components/math/Tex';
import { SkyRuler } from '@/components/viz/SkyRuler';
import { ERROR_SOURCES } from '@/lib/examples';

import { MathCard } from './MathCard';
import { CountControl, HAND_SIZING, HandControls, KControl, PileFigure, PlayControls, usePileSteps } from './pile';
import { type Step, Walkthrough } from './Walkthrough';
import type { WalkthroughProps } from './walkthrough-props';

// Gauss's example, one idea per step: a true position, one sighting that
// misses, the miss as a sum of small errors (Hagen), sightings added by hand,
// thousands of sightings, more sources of error, and the history that gave the
// curve its name.
export function MeasurementWalkthrough(props: WalkthroughProps) {
    const { example, state, update, run, actions, content } = props;
    const [sighting, setSighting] = useState(0);
    const go = usePileSteps(example, run, state, update, { hand: 3, play: 4 });

    const parts = run.partsOf(sighting);
    const errors = parts ? Array.from(parts.subarray(1)) : [];
    const miss = errors.reduce((sum, error) => sum + error, 0);
    const current = { number: sighting + 1, errors };
    const signed = (value: number) => `${value >= 0 ? '+' : '−'}${run.format(Math.abs(value))}`;
    const description = `${run.shown} sightings stacked by measurement error, with the normal curve that has the same mean and standard deviation.`;

    const nextSighting = (
        <button type="button" className="btn btn-primary" onClick={() => setSighting((n) => n + 1)}>
            Take another sighting
        </button>
    );

    const steps: Step[] = [
        {
            label: 'True position',
            title: 'A star has one true position',
            body: (
                <p>
                    Each star has one true east–west position in the sky. Below, we denote that position at 0, meaning a
                    sighting there has no measurement error. Distances from it are measured in arcseconds (″). One
                    arcsecond is 1/3600 of a degree.
                </p>
            ),
            figure: <SkyRuler />,
        },
        {
            label: 'One sighting',
            title: 'Each sighting misses a little',
            slots: {
                sightingNumber: sighting + 1,
                miss: signed(miss),
            },
            body: (
                <p>
                    No measurement of a star's position is exact. Below, sighting #{sighting + 1} is {signed(miss)} from
                    the true position. Click “Take another sighting” below to simulate how a sighting misses by a
                    slightly different amount for each attempt at measurement.
                </p>
            ),
            figure: <SkyRuler sighting={current} />,
            controls: nextSighting,
        },
        {
            label: 'Many small errors',
            title: 'A measurement error is many small errors added together',
            slots: {
                errorSources: state.k,
                formula: <Tex className="text-[17px] text-ink">{example.formula(state.k)}</Tex>,
            },
            body: (
                <>
                    <p>
                        In 1837 the engineer Gotthilf Hagen proposed that every measurement error is the sum of numerous
                        small, independent errors <Cite id="hald1998" />. Here {state.k} sources of measurement error
                        each push the sighting by up to 0.5″ in either direction. Each source's contribution to the
                        error is equally likely to be any amount in that range (i.e., it is drawn from a uniform
                        distribution). Because some sources of error push right and others push left, the sources of
                        error partially cancel out and measurements closer to 0 error are more common than those with
                        more error. Click “Take another sighting” below to see a different mix of errors.
                    </p>
                    <Tex className="text-[17px] text-ink">{example.formula(state.k)}</Tex>
                </>
            ),
            sources: ['hald1998'],
            figure: <SkyRuler sighting={current} sources={ERROR_SOURCES} breakdown />,
            controls: nextSighting,
        },
        {
            label: 'Add sightings',
            title: 'Add sightings to see the distribution of errors',
            body: (
                <p>
                    Each dot below represents the measurement error in a single sighting. Click “Add 1” or “Add 5” below
                    to add several at a time. Then use the larger buttons to add more and see how the errors accumulate.
                </p>
            ),
            figure: <PileFigure {...props} total={Math.max(HAND_SIZING, run.shown)} description={description} />,
            controls: <HandControls {...props} />,
        },
        {
            label: 'Watch errors accumulate',
            title: `Watch the errors of ${state.n.toLocaleString()} sightings accumulate`,
            slots: {
                sightingCount: state.n.toLocaleString(),
            },
            body: (
                <p>
                    Click “Play” below to watch how errors in each sighting accumulate into a bell shape. Most sightings
                    are close to the star's true position, but some miss by a great deal. A large total error needs most
                    of the errors to push in the same direction, which is rare. Use “Sightings” and “Speed” below to set
                    how many to add and how fast to show them.
                </p>
            ),
            figure: <PileFigure {...props} description={description} />,
            controls: <PlayControls {...props} />,
        },
        {
            label: 'More sources of error',
            title: 'As sources of error increase, the total error converges to a normal distribution',
            body: (
                <p>
                    With one source of measurement error, every value between −0.5″ and +0.5″ is equally likely. The
                    errors follow a uniform distribution. With two the errors follow a triangular distribution. By six
                    the distribution closely follows the normal curve. More sources make the match closer still. Use
                    “Sources of error” below to change the number of sources.
                </p>
            ),
            figure: (
                <div className="flex flex-col gap-4">
                    <PileFigure {...props} description={description} />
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
                    <KControl {...props} />
                    <CountControl {...props} />
                    <div>
                        <button
                            type="button"
                            className="btn"
                            onClick={() => update({ k: example.k.default, n: example.n.default })}
                        >
                            Reset
                        </button>
                    </div>
                </div>
            ),
        },
        {
            label: 'Gauss and Ceres',
            title: 'The Gaussian curve',
            slots: {
                averageSummary:
                    run.sample && run.theory ? (
                        <p>
                            Here the average of {run.shown.toLocaleString()} sightings is {signed(run.sample.mean)} from
                            the true position. A typical single sighting misses by about {run.format(run.theory.sd)}.
                        </p>
                    ) : null,
            },
            body: (
                <>
                    <p>
                        In 1801 Giuseppe Piazzi found the dwarf planet Ceres and then lost it behind the Sun. Carl
                        Friedrich Gauss was 24 years old at the time. He used Piazzi's few imperfect sightings to
                        compute its orbit. Astronomers found Ceres again close to where he predicted{' '}
                        <Cite id="teets1999" />.
                    </p>
                    <p>
                        In 1809 Gauss published the method, which connected the normal curve to measurement error. The
                        normal curve is the error curve under which the average of many sightings is the most likely
                        true position. That is why the normal distribution is also called the Gaussian distribution.
                        Abraham de Moivre found the same curve in 1733 as an approximation to the number of heads in
                        many coin flips <Cite id="hald1998" />.
                    </p>
                    {run.sample && run.theory && (
                        <p>
                            Here the average of {run.shown.toLocaleString()} sightings is {signed(run.sample.mean)} from
                            the true position. A typical single sighting misses by about {run.format(run.theory.sd)}.
                        </p>
                    )}
                </>
            ),
            sources: ['teets1999', 'hald1998'],
            figure: (
                <PileFigure
                    {...props}
                    plain
                    markers={
                        run.sample
                            ? [
                                  { value: 0, label: 'true position', tone: 'gold' },
                                  { value: run.sample.mean, label: `average: ${signed(run.sample.mean)}`, tone: 'ink' },
                              ]
                            : undefined
                    }
                    description={description}
                />
            ),
        },
    ];

    return <Walkthrough steps={steps} current={state.step} onChange={go} actions={actions} content={content} />;
}
