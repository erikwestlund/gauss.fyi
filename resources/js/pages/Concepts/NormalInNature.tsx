import { useState } from 'react';

import { ExampleCard } from '@/components/concept/ExampleCard';
import { FreePlay } from '@/components/concept/FreePlay';
import { MeasurementWalkthrough } from '@/components/concept/MeasurementWalkthrough';
import { Stage } from '@/components/concept/Stage';
import { useExampleRun } from '@/components/concept/useExampleRun';
import { ShareButton } from '@/components/controls/ShareButton';
import { usePrefersReducedMotion } from '@/hooks/useMediaQuery';
import { SiteLayout } from '@/layouts/SiteLayout';
import {
    EXAMPLES,
    type ExampleId,
    type PageState,
    defaultState,
    example as findExample,
    parseSeed,
    parseState,
    serializeState,
} from '@/lib/examples';
import type { ConceptPageProps } from '@/types/concept';

export default function NormalInNature({ concept, exploration }: ConceptPageProps) {
    const reducedMotion = usePrefersReducedMotion();
    const [state, setState] = useState<PageState>(() => parseState(exploration?.state));
    const [seed, setSeed] = useState(() => parseSeed(exploration?.seed));
    const [speed, setSpeed] = useState(1);
    const example = findExample(state.example);
    const walkthrough = example.id === 'measurement';

    // Free play starts with draws dropping in; a walkthrough starts them at its pile step.
    const run = useExampleRun(example, state, seed, !exploration && !reducedMotion && !walkthrough, speed);
    const update = (change: Partial<PageState>) => setState((current) => ({ ...current, ...change }));

    const share = <ShareButton conceptSlug={concept.slug} state={serializeState(state)} seed={seed} />;

    const choose = (id: ExampleId) => {
        setState(defaultState(id));
        run.playback.reset();
        if (id === 'measurement' || reducedMotion) run.playback.showAll();
        else run.playback.play();
    };

    return (
        <SiteLayout title={concept.title}>
            <div className="flex max-w-2xl flex-col gap-3">
                <h1 className="text-4xl leading-[1.05] font-bold tracking-tight text-ink sm:text-5xl">
                    {concept.title}
                </h1>
                <p className="text-lg text-ink-2">{concept.summary}</p>
            </div>

            <div className="grid gap-3 sm:grid-cols-3" role="group" aria-label="Simulations">
                {EXAMPLES.map((option, i) => (
                    <ExampleCard
                        key={option.id}
                        example={option}
                        number={i + 1}
                        active={option.id === example.id}
                        onSelect={() => choose(option.id)}
                    />
                ))}
            </div>

            <Stage label={example.title}>
                {walkthrough ? (
                    <MeasurementWalkthrough
                        example={example}
                        state={state}
                        update={update}
                        run={run}
                        reducedMotion={reducedMotion}
                        actions={share}
                        speed={speed}
                        setSpeed={setSpeed}
                    />
                ) : (
                    <FreePlay
                        example={example}
                        state={state}
                        seed={seed}
                        update={update}
                        setSeed={setSeed}
                        run={run}
                        reducedMotion={reducedMotion}
                        actions={share}
                    />
                )}
            </Stage>

            {!walkthrough && (
                <article className="flex max-w-2xl flex-col gap-3 text-[17px] leading-relaxed text-ink-2">
                    {example.prose.map((paragraph) => (
                        <p key={paragraph}>{paragraph}</p>
                    ))}
                </article>
            )}
        </SiteLayout>
    );
}
