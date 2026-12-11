import { router } from '@inertiajs/react';
import { useCallback, useEffect, useState } from 'react';

import { ConceptHeader } from '@/components/concept/ConceptHeader';
import { MarginalizationWalkthrough, UNCERTAINTY_STEP } from '@/components/concept/MarginalizationWalkthrough';
import { Stage } from '@/components/concept/Stage';
import { useMarginalStudy, useReplicates } from '@/components/concept/useMarginalStudy';
import { ShareButton } from '@/components/controls/ShareButton';
import { SiteLayout } from '@/layouts/SiteLayout';
import { SEED_MAX, parseSeed } from '@/lib/examples';
import { type MarginalState, defaultMarginalState, parseMarginalState, serializeMarginalState } from '@/lib/marginal';
import type { ConceptPageProps } from '@/types/concept';

// The page's one simulation, as named in its URL.
const SIMULATION = 'treatment-study';

export default function Marginalization({
    concept,
    simulation,
    exploration,
    content,
    previewingDraft,
}: ConceptPageProps) {
    const [state, setState] = useState<MarginalState>(() =>
        exploration ? parseMarginalState(exploration.state) : defaultMarginalState(),
    );
    const [seed, setSeed] = useState(() => parseSeed(exploration?.seed));

    const run = useMarginalStudy(state, seed);
    // Replicates are only computed while the step that shows them is open.
    const replicates = useReplicates(run, state.truth, state.mode, seed, state.step === UNCERTAINTY_STEP);

    const update = useCallback(
        (change: Partial<MarginalState>) => setState((current) => ({ ...current, ...change })),
        [],
    );
    const newData = useCallback(() => setSeed((current) => (current + 1) % (SEED_MAX + 1)), []);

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

            <Stage label="A simulated treatment study">
                <MarginalizationWalkthrough
                    state={state}
                    update={update}
                    run={run}
                    replicates={replicates}
                    newData={newData}
                    actions={
                        <ShareButton conceptSlug={concept.slug} state={serializeMarginalState(state)} seed={seed} />
                    }
                />
            </Stage>
        </SiteLayout>
    );
}
