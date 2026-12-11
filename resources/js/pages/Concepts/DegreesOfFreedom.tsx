import { router } from '@inertiajs/react';
import { useCallback, useEffect, useState } from 'react';

import { ConceptHeader } from '@/components/concept/ConceptHeader';
import { FreedomWalkthrough } from '@/components/concept/FreedomWalkthrough';
import { Stage } from '@/components/concept/Stage';
import { ShareButton } from '@/components/controls/ShareButton';
import { SiteLayout } from '@/layouts/SiteLayout';
import { type FreedomState, defaultFreedomState, parseFreedomState, serializeFreedomState } from '@/lib/freedom';
import type { ConceptPageProps } from '@/types/concept';

// The page's one simulation, as named in its URL.
const SIMULATION = 'free-values';

export default function DegreesOfFreedom({
    concept,
    simulation,
    exploration,
    content,
    previewingDraft,
}: ConceptPageProps) {
    const [state, setState] = useState<FreedomState>(() =>
        exploration ? parseFreedomState(exploration.state) : defaultFreedomState(),
    );
    const update = useCallback(
        (change: Partial<FreedomState>) => setState((current) => ({ ...current, ...change })),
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
            <ConceptHeader
                concept={concept}
                simulation={SIMULATION}
                pageContent={content?.[SIMULATION]}
                previewingDraft={previewingDraft}
                actions={
                    <ShareButton conceptSlug={concept.slug} state={serializeFreedomState(state)} seed={state.seed} />
                }
            />

            <Stage label="Values free to vary around a fixed mean">
                <FreedomWalkthrough state={state} update={update} />
            </Stage>
        </SiteLayout>
    );
}
