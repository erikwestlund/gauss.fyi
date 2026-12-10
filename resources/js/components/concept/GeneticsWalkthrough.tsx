import { useState } from 'react';

import { Cite } from '@/components/cite/Cite';
import { Tex } from '@/components/math/Tex';
import { Bean, GenePairs } from '@/components/viz/GenePairs';
import { PersonFigure } from '@/components/viz/PersonFigure';
import { HEIGHT, formatEffect, perCopyEffect } from '@/lib/examples';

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

// How many of a person's variants to draw as beans; the rest are counted.
const SHOWN_VARIANTS = 60;

// Height as the sum of many small genetic effects plus environment, with
// real numbers: about 12,000 variants, two copies each, and an 80% genetic share.
export function GeneticsWalkthrough(props: WalkthroughProps) {
    const { example, state, update, run, actions } = props;
    const [person, setPerson] = useState(0);
    const go = usePileSteps(run, state, update, { hand: 3, play: 4 });

    const variants = state.k;
    const perCopy = perCopyEffect(variants);
    const parts = run.partsOf(person);
    const environment = parts ? parts[0] : 0;
    const copies = parts ? parts.subarray(1) : new Float64Array(0);
    let taller = 0;
    for (const copy of copies) if (copy > 0) taller++;
    const shorter = copies.length - taller;
    const genetic = (taller - shorter) * perCopy;
    const height = HEIGHT.mean + genetic + environment;

    const cm = (value: number, digits = 1) => `${value.toFixed(digits)} cm`;
    const signedCm = (value: number) => `${value >= 0 ? '+' : '−'}${cm(Math.abs(value))}`;
    const signedEffect = (value: number) =>
        value === 0 ? '0' : `${value > 0 ? '+' : '−'}${formatEffect(Math.abs(value))}`;
    const plural = (n: number, one: string, many: string) => `${n.toLocaleString()} ${n === 1 ? one : many}`;
    const description = `${run.shown} people stacked by height, with the normal curve that has the same mean and standard deviation.`;

    const steps: Step[] = [
        {
            label: 'Genes and height',
            title: 'Height runs partly in families',
            body: (
                <p>
                    Tall parents tend to have tall children, and much of the reason is DNA. In twin studies, genes
                    account for most of the differences in height between people <Cite id="silventoinen2003" />. At many
                    places in the genome, people carry slightly different versions of the DNA, called variants. Some
                    variants are linked to height. One version is associated with being a little taller, and the other
                    with being a little shorter.
                </p>
            ),
            sources: ['silventoinen2003'],
            figure: (
                <div className="flex flex-wrap items-center gap-8 rounded-2xl bg-paper-2 px-6 py-5">
                    <Version taller label="taller version" />
                    <Version taller={false} label="shorter version" />
                </div>
            ),
        },
        {
            label: 'Two copies',
            title: 'Each person carries two copies of each variant',
            body: (
                <>
                    <p>
                        One copy comes from each parent, so at each place a person has zero, one, or two copies of the
                        taller version. A 2022 study of 5.4 million people found 12,111 variants linked to height{' '}
                        <Cite id="yengo2022" />.
                    </p>
                    <p>
                        This simulation uses {variants.toLocaleString()} variants. With the genetic share of height
                        spread evenly across them, each taller copy adds {formatEffect(perCopy)} and each shorter copy
                        subtracts the same amount.
                    </p>
                </>
            ),
            sources: ['yengo2022'],
            figure: (
                <div className="flex flex-wrap gap-6 rounded-2xl bg-paper-2 px-6 py-5">
                    {[0, 1, 2].map((tallerCopies) => (
                        <div key={tallerCopies} className="flex flex-col items-center gap-2">
                            <div className="flex gap-1">
                                <Bean taller={tallerCopies >= 1} size="lg" />
                                <Bean taller={tallerCopies === 2} size="lg" />
                            </div>
                            <span className="font-mono text-xs text-ink-2">
                                {tallerCopies} taller: {signedEffect((2 * tallerCopies - 2) * perCopy)}
                            </span>
                        </div>
                    ))}
                </div>
            ),
        },
        {
            label: 'One person',
            title: "One person's height combines variants and environment",
            body: (
                <>
                    <p>
                        Person {person + 1} carries {plural(taller, 'taller copy', 'taller copies')} and{' '}
                        {plural(shorter, 'shorter copy', 'shorter copies')} across{' '}
                        {plural(variants, 'variant', 'variants')}. The difference of{' '}
                        {Math.abs(taller - shorter).toLocaleString()} copies adds {signedCm(genetic)}. Their
                        environment, such as nutrition and health in childhood, adds {signedCm(environment)}. Together
                        that makes {cm(height, 0)}. Click “Show another person” below to see someone with a different
                        mix of variants.
                    </p>
                    <Tex className="text-[17px] text-ink">{example.formula(variants)}</Tex>
                </>
            ),
            figure: (
                <div className="flex flex-wrap items-end gap-6">
                    <PersonFigure height={height} average={HEIGHT.mean} />
                    <div className="flex max-w-xl min-w-[14rem] flex-1 flex-col gap-2">
                        <h3 className="text-sm font-semibold text-ink-2">
                            {variants > SHOWN_VARIANTS
                                ? `Their first ${SHOWN_VARIANTS} of ${variants.toLocaleString()} variants`
                                : `Their ${plural(variants, 'variant', 'variants')}`}
                        </h3>
                        <GenePairs copies={Array.from(copies.subarray(0, 2 * SHOWN_VARIANTS))} />
                    </div>
                </div>
            ),
            controls: (
                <button type="button" className="btn btn-primary" onClick={() => setPerson((n) => n + 1)}>
                    Show another person
                </button>
            ),
        },
        {
            label: 'Add people',
            title: 'Add people to see the distribution of heights',
            body: (
                <p>
                    Each dot below represents the height of a single person. Click “Add 1” or “Add 5” below to add
                    several at a time. Then use the larger buttons to add more and see how the heights are distributed.
                </p>
            ),
            figure: <PileFigure {...props} total={Math.max(HAND_SIZING, run.shown)} description={description} />,
            controls: <HandControls {...props} />,
        },
        {
            label: 'Watch heights pile up',
            title: `Watch the heights of ${state.n.toLocaleString()} people pile up`,
            body: (
                <p>
                    Click “Play” below to watch the heights pile up into a bell shape. Most people are close to the
                    average height because their taller and shorter copies roughly balance. A very tall or very short
                    person needs far more copies of one kind than the other, and that is rare.
                </p>
            ),
            figure: <PileFigure {...props} description={description} />,
            controls: <PlayControls {...props} />,
        },
        {
            label: 'Fewer variants',
            title: 'Height needs many variants to follow the normal curve',
            body: (
                <p>
                    Real height depends on thousands of variants. Use “Variants” below to give the model fewer. With one
                    variant, people fall into three groups: zero, one, or two taller copies, each blurred a little by
                    the environment. With ten the pile is still lumpy. With hundreds or more it follows the normal
                    curve. The total spread stays the same here, so only the shape changes.
                </p>
            ),
            figure: (
                <div className="flex flex-col gap-4">
                    <PileFigure {...props} description={description} />
                    <MathCard
                        example={example}
                        k={variants}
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
            label: 'Simplifications',
            title: 'This model simplifies real human height',
            body: (
                <>
                    <p>
                        The 12,111 variants found in the 2022 study account for about 40% of the variation in height
                        among people of European ancestry <Cite id="yengo2022" />. Twin studies put the genetic share
                        higher: between 68% and 84% for women across eight countries <Cite id="silventoinen2003" />.
                        This model assumes an 80% genetic share, spread evenly across its variants, and gives every
                        variant the same effect and the same 50% chance of each version. Real variants differ in both.
                    </p>
                    <p>
                        Average height also follows living conditions. Over the century studied, women in South Korea
                        became about 20 cm taller on average, while height changed little in some other countries{' '}
                        <Cite id="ncdrisc2016" />.
                    </p>
                    <p>
                        The model covers one sex. In the twin study, women averaged 163 cm in Italy and 171 cm in the
                        Netherlands, and men averaged 177 cm and 184 cm <Cite id="silventoinen2003" />. A population of
                        men and women together is a blend of two overlapping normal curves. Here the mean is{' '}
                        {HEIGHT.mean} cm, as for women in Italy. The standard deviation of {HEIGHT.sd} cm is a modeling
                        choice.
                    </p>
                </>
            ),
            sources: ['yengo2022', 'silventoinen2003', 'ncdrisc2016'],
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
