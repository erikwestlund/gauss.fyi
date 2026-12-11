import { router } from '@inertiajs/react';
import { useCallback, useEffect, useState } from 'react';

import { AveragesWalkthrough, INTERVAL_STEPS_FROM } from '@/components/concept/AveragesWalkthrough';
import { ConceptHeader } from '@/components/concept/ConceptHeader';
import { Stage } from '@/components/concept/Stage';
import { useSamplingRun } from '@/components/concept/useSamplingRun';
import { ShareButton } from '@/components/controls/ShareButton';
import { usePrefersReducedMotion } from '@/hooks/useMediaQuery';
import { SiteLayout } from '@/layouts/SiteLayout';
import { parseSeed } from '@/lib/examples';
import {
    type SamplingState,
    defaultSamplingState,
    parseSamplingState,
    serializeSamplingState,
} from '@/lib/populations';
import type { ConceptPageProps } from '@/types/concept';

// The page's one simulation, as named in its URL.
const SIMULATION = 'averages';

export default function SamplingDistributions({
    concept,
    simulation,
    exploration,
    content,
    previewingDraft,
}: ConceptPageProps) {
    const reducedMotion = usePrefersReducedMotion();
    const [state, setState] = useState<SamplingState>(() =>
        exploration ? parseSamplingState(exploration.state) : defaultSamplingState(),
    );
    const [seed] = useState(() => parseSeed(exploration?.seed));
    const [speed, setSpeed] = useState(1);

    const run = useSamplingRun(state, seed, speed, state.step >= INTERVAL_STEPS_FROM);
    const update = useCallback(
        (change: Partial<SamplingState>) => setState((current) => ({ ...current, ...change })),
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

            <Stage label="Sample means">
                <AveragesWalkthrough
                    state={state}
                    update={update}
                    run={run}
                    reducedMotion={reducedMotion}
                    speed={speed}
                    setSpeed={setSpeed}
                    actions={
                        <ShareButton conceptSlug={concept.slug} state={serializeSamplingState(state)} seed={seed} />
                    }
                />
            </Stage>
        </SiteLayout>
    );
}
