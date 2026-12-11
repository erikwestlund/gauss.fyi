import { router } from '@inertiajs/react';
import { useCallback, useEffect, useState } from 'react';

import { ConceptHeader } from '@/components/concept/ConceptHeader';
import { SpreadWalkthrough } from '@/components/concept/SpreadWalkthrough';
import { Stage } from '@/components/concept/Stage';
import { ShareButton } from '@/components/controls/ShareButton';
import { SiteLayout } from '@/layouts/SiteLayout';
import { type SpreadState, defaultSpreadState, parseSpreadState, serializeSpreadState } from '@/lib/spread';
import type { ConceptPageProps } from '@/types/concept';

// The page's one simulation, as named in its URL.
const SIMULATION = 'spread';

export default function StandardDeviation({
    concept,
    simulation,
    exploration,
    content,
    previewingDraft,
}: ConceptPageProps) {
    const [state, setState] = useState<SpreadState>(() =>
        exploration ? parseSpreadState(exploration.state) : defaultSpreadState(),
    );
    const update = useCallback(
        (change: Partial<SpreadState>) => setState((current) => ({ ...current, ...change })),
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
            />

            <Stage label="A small data set and its spread">
                <SpreadWalkthrough
                    state={state}
                    update={update}
                    actions={<ShareButton conceptSlug={concept.slug} state={serializeSpreadState(state)} seed={0} />}
                />
            </Stage>
        </SiteLayout>
    );
}
