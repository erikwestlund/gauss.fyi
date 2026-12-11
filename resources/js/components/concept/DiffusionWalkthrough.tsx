import { useEffect, useState } from 'react';

import { Cite } from '@/components/cite/Cite';
import { Tex } from '@/components/math/Tex';
import { InkTank } from '@/components/viz/InkTank';
import { WalkTrace } from '@/components/viz/WalkTrace';

import { CountControl, HAND_SIZING, HandControls, KControl, PileFigure, PlayControls, usePileSteps } from './pile';
import { type Step, Walkthrough } from './Walkthrough';
import type { WalkthroughProps } from './walkthrough-props';

const BUMP_STEP = 1;
const TIME_TICK_MS = 80;

// Ink spreading in still water: one drop, one bump, one particle's random
// walk, many particles, time passing, the square-root law, and the history
// of Brownian motion.
export function DiffusionWalkthrough(props: WalkthroughProps) {
    const { example, state, update, run, actions, reducedMotion, content } = props;
    const [particle, setParticle] = useState(0);
    const [bumps, setBumps] = useState(0);
    const [timePlaying, setTimePlaying] = useState(false);
    const go = usePileSteps(example, run, state, update, { hand: 3, play: 4 });

    const parts = run.partsOf(particle);
    const moves = parts ? Array.from(parts.subarray(1)) : [];
    const position = (upTo: number) => moves.slice(0, upTo).reduce((sum, move) => sum + move, 0);
    const signedMm = (value: number) => `${value >= 0 ? '+' : '−'}${run.format(Math.abs(value))}`;
    const description = `${run.shown} ink particles stacked by position, with the normal curve that has the same mean and standard deviation.`;

    // Time advances a few steps per tick. Each particle keeps its own path,
    // so the cloud spreads instead of starting over.
    useEffect(() => {
        if (!timePlaying) return;
        if (state.k >= example.k.max) {
            setTimePlaying(false);
            return;
        }
        const timer = setTimeout(
            () => update({ k: Math.min(example.k.max, state.k + Math.max(1, Math.round(state.k * 0.04))) }),
            TIME_TICK_MS,
        );
        return () => clearTimeout(timer);
    }, [timePlaying, state.k, example.k.max, update]);

    const playTime = () => {
        if (reducedMotion) {
            update({ k: example.k.max });
            return;
        }
        if (state.k >= example.k.max) update({ k: 1 });
        setTimePlaying(true);
    };

    const steps: Step[] = [
        {
            label: 'A drop of ink',
            title: 'A drop of ink spreads by itself',
            body: (
                <p>
                    A drop of ink in still water spreads without being stirred. Water molecules are always moving. When
                    they run into ink particles, they push them in random directions.
                </p>
            ),
            figure: <InkTank positions={STARTING_DROP} />,
        },
        {
            label: 'One bump',
            title: 'Each bump moves a particle a little',
            slots: {
                bumpCount: `${bumps} ${bumps === 1 ? 'bump' : 'bumps'}`,
                particlePosition: signedMm(position(bumps)),
            },
            body: (
                <p>
                    When water molecules bump into an ink particle, the ink particle moves a short distance. In this
                    simulation each bump moves an ink particle up to 1 mm left or right, with each distance in that
                    range being equally likely. Bumps come from every direction, so ink particles do not steadily go in
                    one direction. Instead, they go back and forth. After {bumps} {bumps === 1 ? 'bump' : 'bumps'} this
                    particle is {signedMm(position(bumps))} from where it started. Click “Bump once” below to move it
                    one bump at a time.
                </p>
            ),
            figure: <WalkTrace steps={moves} upTo={bumps} format={signedMm} />,
            controls: (
                <>
                    <button
                        type="button"
                        className="btn btn-primary"
                        onClick={() => setBumps((b) => Math.min(moves.length, b + BUMP_STEP))}
                        disabled={bumps >= moves.length}
                    >
                        Bump once
                    </button>
                    <button
                        type="button"
                        className="btn"
                        onClick={() => setBumps((b) => Math.min(moves.length, b + 10))}
                        disabled={bumps >= moves.length}
                    >
                        Bump 10 times
                    </button>
                    <button type="button" className="btn" onClick={() => setBumps(0)}>
                        Start over
                    </button>
                </>
            ),
        },
        {
            label: "One particle's path",
            title: "One particle's position is the sum of many random moves",
            slots: {
                totalBumps: state.k,
                particleNumber: particle + 1,
                finalPosition: signedMm(position(moves.length)),
                formula: <Tex className="text-[17px] text-ink">{example.formula(state.k)}</Tex>,
            },
            body: (
                <>
                    <p>
                        After {state.k} bumps, particle {particle + 1} is {signedMm(position(moves.length))} from where
                        it started. Its final position is the sum of many small random bumps from water molecules. A
                        path of random moves like this is called a random walk. Click “Follow another particle” below to
                        see a different path.
                    </p>
                    <Tex className="text-[17px] text-ink">{example.formula(state.k)}</Tex>
                </>
            ),
            figure: <WalkTrace steps={moves} format={signedMm} />,
            controls: (
                <button type="button" className="btn btn-primary" onClick={() => setParticle((p) => p + 1)}>
                    Follow another particle
                </button>
            ),
        },
        {
            label: 'Add particles',
            title: 'Add particles to see the distribution of distances',
            slots: {
                totalBumps: state.k,
            },
            body: (
                <p>
                    Each dot below represents how far a single particle is from where the drop started after {state.k}{' '}
                    bumps. Click “Add 1” or “Add 5” below to add several at a time. Then use the larger buttons to add
                    more and see how the distances are distributed.
                </p>
            ),
            figure: <PileFigure {...props} total={Math.max(HAND_SIZING, run.shown)} description={description} />,
            controls: <HandControls {...props} />,
        },
        {
            label: 'Watch particles spread',
            title: `Watch ${state.n.toLocaleString()} particles spread`,
            slots: {
                particleCount: state.n.toLocaleString(),
            },
            body: (
                <p>
                    Click “Play” below to watch particles spread. Most particles stay near where the drop started
                    because their left and right moves roughly cancel. A particle far from the start needs most of its
                    moves to go the same way, which is rare.
                </p>
            ),
            figure: <PileFigure {...props} description={description} />,
            controls: <PlayControls {...props} />,
        },
        {
            label: 'Let time pass',
            title: 'The cloud spreads as time passes',
            body: (
                <p>
                    Every particle has its own path. The cloud keeps spreading from where it was at one point in time,
                    rather than starting over. The cloud maintains its normal shape as it grows wider. Click “Let time
                    pass” below to watch it spread.
                </p>
            ),
            figure: <PileFigure {...props} description={description} />,
            controls: (
                <div className="flex w-full flex-col gap-2">
                    <div className="flex flex-wrap items-center gap-2.5">
                        {timePlaying ? (
                            <button type="button" className="btn btn-primary" onClick={() => setTimePlaying(false)}>
                                Pause time
                            </button>
                        ) : (
                            <button type="button" className="btn btn-primary" onClick={playTime}>
                                Let time pass
                            </button>
                        )}
                        <button
                            type="button"
                            className="btn"
                            onClick={() => {
                                setTimePlaying(false);
                                update({ k: example.k.default, n: example.n.default });
                            }}
                        >
                            Reset
                        </button>
                    </div>
                    <KControl {...props} />
                    <CountControl {...props} />
                </div>
            ),
        },
        {
            label: 'Rate of spread',
            title: "The cloud's standard deviation increases with the square root of time",
            body: (
                <p>
                    Each fourfold increase in time doubles the cloud's width, which we can measure in standard deviation
                    units. For example, after 25 steps the standard deviation (SD) is about 2.9 mm, after 100 steps
                    about 5.8 mm, and after 400 steps about 11.5 mm. Click the 25, 100, and 400 presets under “Time
                    steps” below and compare the SD in the corner of the chart.
                </p>
            ),
            figure: <PileFigure {...props} description={description} />,
            controls: <KControl {...props} />,
        },
        {
            label: 'Brownian motion',
            title: 'Einstein and Perrin linked Brownian motion to water molecules',
            body: (
                <>
                    <p>
                        In 1827 the botanist Robert Brown watched tiny particles from pollen grains jiggle in water
                        under a microscope. Nothing seemed to push them and the motion never stopped{' '}
                        <Cite id="brown1828" />.
                    </p>
                    <p>
                        In 1905 Albert Einstein explained the jiggling as the result of countless collisions with water
                        molecules. He predicted that the spread would grow with the square root of time{' '}
                        <Cite id="einstein1905" />. In 1908 Jean Perrin confirmed Einstein's explanation in experiments{' '}
                        <Cite id="perrinNobel" />.
                    </p>
                </>
            ),
            sources: ['brown1828', 'einstein1905', 'perrinNobel'],
            figure: <PileFigure {...props} plain description={description} />,
        },
    ];

    // Leaving the time step stops the clock.
    const change = (next: number) => {
        setTimePlaying(false);
        go(next);
    };

    return <Walkthrough steps={steps} current={state.step} onChange={change} actions={actions} content={content} />;
}

// A tight cluster where the drop went in, in mm.
const STARTING_DROP = Array.from({ length: 90 }, (_, i) => {
    const u = (seed: number) => {
        const v = Math.sin(seed) * 43758.5453;
        return v - Math.floor(v) - 0.5;
    };
    return (u(i * 1.7) + u(i * 3.1) + u(i * 5.3)) * 1.6;
});
