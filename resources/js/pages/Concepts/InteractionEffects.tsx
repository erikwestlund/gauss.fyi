import { router } from '@inertiajs/react';
import { useCallback, useEffect, useState } from 'react';

import { InteractionWalkthrough } from '@/components/concept/InteractionWalkthrough';
import { Stage } from '@/components/concept/Stage';
import { useInteractionModel } from '@/components/concept/useInteractionModel';
import { ShareButton } from '@/components/controls/ShareButton';
import { SiteLayout } from '@/layouts/SiteLayout';
import { parseSeed } from '@/lib/examples';
import {
    type InteractionState,
    defaultInteractionState,
    parseInteractionState,
    serializeInteractionState,
} from '@/lib/interaction';
import type { ConceptPageProps } from '@/types/concept';

// The page's one simulation, as named in its URL.
const SIMULATION = 'blood-pressure';

export default function InteractionEffects({ concept, simulation, exploration }: ConceptPageProps) {
    const [state, setState] = useState<InteractionState>(() =>
        exploration ? parseInteractionState(exploration.state) : defaultInteractionState(),
    );
    const [seed] = useState(() => parseSeed(exploration?.seed));

    const model = useInteractionModel(state);
    const update = useCallback(
        (change: Partial<InteractionState>) => setState((current) => ({ ...current, ...change })),
        [],
    );

    // The bare concept URL settles on its simulation's URL.
    useEffect(() => {
        if (simulation || exploration) return;
        router.replace({
            url: `/concepts/${concept.slug}/${SIMULATION}${window.location.hash}`,
            props: (props) => ({ ...props, simulation: SIMULATION }),
            preserveState: true,
            preserveScroll: true,
        });
        // Runs once, on the first render.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    return (
        <SiteLayout>
            <div className="flex max-w-2xl flex-col gap-3">
                <h1 className="text-4xl leading-[1.05] font-bold tracking-tight text-ink sm:text-5xl">
                    {concept.title}
                </h1>
                <p className="text-lg text-ink-2">{concept.summary}</p>
            </div>

            <Stage label="Blood pressure by age and sex">
                <InteractionWalkthrough
                    state={state}
                    update={update}
                    model={model}
                    seed={seed}
                    actions={
                        <ShareButton conceptSlug={concept.slug} state={serializeInteractionState(state)} seed={seed} />
                    }
                />
            </Stage>
        </SiteLayout>
    );
}
