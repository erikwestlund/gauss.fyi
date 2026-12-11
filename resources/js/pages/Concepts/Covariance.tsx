import { router } from '@inertiajs/react';
import { useCallback, useEffect, useState } from 'react';

import { ConceptHeader } from '@/components/concept/ConceptHeader';
import { CovarianceWalkthrough } from '@/components/concept/CovarianceWalkthrough';
import { Stage } from '@/components/concept/Stage';
import { ShareButton } from '@/components/controls/ShareButton';
import { SiteLayout } from '@/layouts/SiteLayout';
import {
    type CovarianceState,
    defaultCovarianceState,
    parseCovarianceState,
    serializeCovarianceState,
} from '@/lib/covariance';
import type { ConceptPageProps } from '@/types/concept';

// The page's one simulation, as named in its URL.
const SIMULATION = 'paired-data';

export default function Covariance({ concept, simulation, exploration, content, previewingDraft }: ConceptPageProps) {
    const [state, setState] = useState<CovarianceState>(() =>
        exploration ? parseCovarianceState(exploration.state) : defaultCovarianceState(),
    );
    const update = useCallback(
        (change: Partial<CovarianceState>) => setState((current) => ({ ...current, ...change })),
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
                    <ShareButton conceptSlug={concept.slug} state={serializeCovarianceState(state)} seed={state.seed} />
                }
            />

            <Stage label="Pairs of measures and their covariance">
                <CovarianceWalkthrough state={state} update={update} />
            </Stage>
        </SiteLayout>
    );
}
