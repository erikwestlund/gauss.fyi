import { useState } from 'react';

import { Tex } from '@/components/math/Tex';
import { Bean, GenePairs } from '@/components/viz/GenePairs';
import { PersonFigure } from '@/components/viz/PersonFigure';
import { HEIGHT } from '@/lib/examples';

import { MathCard } from './MathCard';
import {
    CountControl,
    HAND_SIZING,
    HandControls,
    KControl,
    PLAY_DEFAULT,
    PileFigure,
    PlayControls,
    usePileSteps,
} from './pile';
import { type Step, Walkthrough } from './Walkthrough';
import type { WalkthroughProps } from './walkthrough-props';

// Height as a sum of gene effects: variants linked to height, two copies of
// each gene, one person built gene by gene, many people, more genes, and what
// the model leaves out.
export function GeneticsWalkthrough(props: WalkthroughProps) {
    const { example, state, update, run, actions } = props;
    const [person, setPerson] = useState(0);
    const go = usePileSteps(run, state, update, { hand: 3, play: 4 });

    const perCopy = example.scale(state.k);
    const parts = run.partsOf(person);
    const environment = parts ? parts[0] : 0;
    const copies = parts ? Array.from(parts.subarray(1)) : [];
    const taller = copies.filter((copy) => copy > 0).length;
    const height = HEIGHT.mean + environment + copies.reduce((sum, copy) => sum + copy, 0);
    const cm = (value: number, digits = 1) => `${value.toFixed(digits)} cm`;
    const signedCm = (value: number) => `${value >= 0 ? '+' : '−'}${cm(Math.abs(value))}`;
    const description = `${run.shown} people stacked by height, with the normal curve that has the same mean and standard deviation.`;

    const steps: Step[] = [
        {
            label: 'Genes and height',
            title: 'Height runs partly in families',
            body: (
                <p>
                    Tall parents tend to have tall children, and part of the reason is DNA. At many places in the
                    genome, people carry slightly different versions of the DNA, called variants. At some of these
                    places, one version is linked to being a little taller and the other to being a little shorter.
                </p>
            ),
            figure: (
                <div className="flex flex-wrap items-center gap-8 rounded-2xl bg-paper-2 px-6 py-5">
                    <Version taller label="taller version" />
                    <Version taller={false} label="shorter version" />
                </div>
            ),
        },
        {
            label: 'Two copies',
            title: 'You carry two copies of each gene',
            body: (
                <>
                    <p>
                        One copy comes from each parent, so at each place you have zero, one, or two copies of the
                        taller version. In this simulation each taller copy adds {cm(perCopy, 2)} and each shorter copy
                        subtracts the same amount.
                    </p>
                    <p>
                        Real variants usually shift height by a millimeter or less, and thousands of them matter. The
                        simulation uses fewer, larger effects so that each one is visible.
                    </p>
                </>
            ),
            figure: (
                <div className="flex flex-wrap gap-4 rounded-2xl bg-paper-2 px-6 py-5">
                    {[0, 1, 2].map((tallerCopies) => (
                        <div key={tallerCopies} className="flex flex-col items-center gap-2">
                            <div className="flex gap-1">
                                <Bean taller={tallerCopies >= 1} size="lg" />
                                <Bean taller={tallerCopies === 2} size="lg" />
                            </div>
                            <span className="font-mono text-xs text-ink-2">
                                {tallerCopies} taller: {signedCm((2 * tallerCopies - 2) * perCopy)}
                            </span>
                        </div>
                    ))}
                </div>
            ),
        },
        {
            label: 'One person',
            title: 'One person, gene by gene',
            body: (
                <>
                    <p>
                        Person {person + 1} carries {taller} taller and {copies.length - taller} shorter copies across{' '}
                        {state.k} {state.k === 1 ? 'gene' : 'genes'}. Their environment, such as nutrition and health in
                        childhood, adds {signedCm(environment)}. Together that makes {cm(height, 0)}.
                    </p>
                    <Tex className="text-[17px] text-ink">{example.formula(state.k)}</Tex>
                </>
            ),
            figure: (
                <div className="flex flex-wrap items-end gap-6">
                    <PersonFigure height={height} average={HEIGHT.mean} />
                    <div className="flex max-w-md min-w-[14rem] flex-1 flex-col gap-2">
                        <h3 className="text-sm font-semibold text-ink-2">
                            Their {state.k} {state.k === 1 ? 'gene' : 'genes'}
                        </h3>
                        <GenePairs copies={copies} />
                    </div>
                </div>
            ),
            controls: (
                <button type="button" className="btn btn-primary" onClick={() => setPerson((n) => n + 1)}>
                    Meet another person
                </button>
            ),
        },
        {
            label: 'Add people',
            title: 'Add people and see where they land',
            body: (
                <p>
                    Each dot is one person, placed at their height. Add a few at a time, then add more, and watch where
                    they collect.
                </p>
            ),
            figure: <PileFigure {...props} total={Math.max(HAND_SIZING, run.shown)} description={description} />,
            controls: <HandControls {...props} />,
        },
        {
            label: 'Watch them arrive',
            title: `Watch ${state.n.toLocaleString()} people arrive`,
            body: (
                <p>
                    Press Play. Most people end up near the average, because their taller and shorter copies roughly
                    balance. Very tall or very short people need most of their copies to point the same way, and that is
                    rare.
                </p>
            ),
            figure: <PileFigure {...props} description={description} />,
            controls: <PlayControls {...props} />,
        },
        {
            label: 'More genes',
            title: 'More genes bring the pile closer to the normal curve',
            body: (
                <p>
                    With one gene, people fall into three groups: zero, one, or two taller copies. The environment blurs
                    each group a little. With a few genes the pile is lumpy. With twenty or more it closely follows the
                    normal curve. The total spread stays the same here, so only the shape changes.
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
                            onClick={() => update({ k: example.k.default, n: PLAY_DEFAULT })}
                        >
                            Reset
                        </button>
                    </div>
                </div>
            ),
        },
        {
            label: 'What this simplifies',
            title: 'What this model leaves out',
            body: (
                <>
                    <p>
                        Real height involves thousands of variants. A 2022 study of more than five million people found
                        about 12,000 that together account for roughly 40% of the variation in height among people of
                        European ancestry.
                    </p>
                    <p>
                        Twin studies put the heritability of height at about 80% in well-fed populations. The rest comes
                        from the environment, especially nutrition and health in childhood. Average heights in many
                        countries rose by several centimeters during the 20th century as diets improved.
                    </p>
                    <p>
                        The model gives every variant the same effect and assumes effects simply add up. Real effects
                        differ in size, but adding them up is a reasonable approximation for height. The model also
                        covers one sex. Men are on average about 13 cm taller than women, so a mixed population is a
                        blend of two overlapping bell curves. The numbers here (a mean of {HEIGHT.mean} cm and a
                        standard deviation of {HEIGHT.sd} cm, as for adult women in some populations) are illustrative.
                    </p>
                </>
            ),
            figure: <PileFigure {...props} plain description={description} />,
        },
    ];

    return <Walkthrough steps={steps} current={state.step} onChange={go} actions={actions} />;
}

function Version({ taller, label }: { taller: boolean; label: string }) {
    return (
        <div className="flex items-center gap-3">
            <Bean taller={taller} size="lg" />
            <span className="font-mono text-sm text-ink-2">{label}</span>
        </div>
    );
}
