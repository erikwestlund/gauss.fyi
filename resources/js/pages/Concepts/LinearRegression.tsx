import { router } from '@inertiajs/react';
import { useCallback, useEffect, useState } from 'react';

import { ConceptHeader } from '@/components/concept/ConceptHeader';
import { RegressionWalkthrough } from '@/components/concept/RegressionWalkthrough';
import { Stage } from '@/components/concept/Stage';
import { useRegressionRun } from '@/components/concept/useRegressionRun';
import { ShareButton } from '@/components/controls/ShareButton';
import { SiteLayout } from '@/layouts/SiteLayout';
import { parseSeed } from '@/lib/examples';
import {
    type RegressionState,
    defaultRegressionState,
    parseRegressionState,
    serializeRegressionState,
} from '@/lib/regression';
import type { ConceptPageProps } from '@/types/concept';

// The page's one simulation, as named in its URL.
const SIMULATION = 'heights';

export default function LinearRegression({
    concept,
    simulation,
    exploration,
    content,
    previewingDraft,
}: ConceptPageProps) {
    const [state, setState] = useState<RegressionState>(() =>
        exploration ? parseRegressionState(exploration.state) : defaultRegressionState(),
    );
    const [seed] = useState(() => parseSeed(exploration?.seed));

    const run = useRegressionRun(state, seed);
    const update = useCallback(
        (change: Partial<RegressionState>) => setState((current) => ({ ...current, ...change })),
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

            <Stage label="Heights and weights of adults">
                <RegressionWalkthrough
                    state={state}
                    update={update}
                    run={run}
                    actions={
                        <ShareButton conceptSlug={concept.slug} state={serializeRegressionState(state)} seed={seed} />
                    }
                />
            </Stage>
        </SiteLayout>
    );
}
