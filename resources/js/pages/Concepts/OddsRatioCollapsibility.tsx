import { router } from '@inertiajs/react';
import { useCallback, useEffect, useState } from 'react';

import { CollapsibilityWalkthrough } from '@/components/concept/CollapsibilityWalkthrough';
import { Stage } from '@/components/concept/Stage';
import { useCollapsibilityRun } from '@/components/concept/useCollapsibilityRun';
import { ShareButton } from '@/components/controls/ShareButton';
import { SiteLayout } from '@/layouts/SiteLayout';
import {
    type CollapsibilityState,
    defaultCollapsibilityState,
    parseCollapsibilityState,
    serializeCollapsibilityState,
} from '@/lib/collapsibility';
import { SEED_MAX, parseSeed } from '@/lib/examples';
import type { ConceptPageProps } from '@/types/concept';

// The page's one simulation, as named in its URL.
const SIMULATION = 'trial';

export default function OddsRatioCollapsibility({ concept, simulation, exploration }: ConceptPageProps) {
    const [state, setState] = useState<CollapsibilityState>(() =>
        exploration ? parseCollapsibilityState(exploration.state) : defaultCollapsibilityState(),
    );
    const [seed, setSeed] = useState(() => parseSeed(exploration?.seed));

    const run = useCollapsibilityRun(state, seed);
    const update = useCallback(
        (change: Partial<CollapsibilityState>) => setState((current) => ({ ...current, ...change })),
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
            <div className="flex max-w-4xl flex-col gap-3">
                <h1 className="text-4xl leading-[1.05] font-bold tracking-tight text-ink sm:text-5xl">
                    {concept.title}
                </h1>
                <p className="text-lg text-ink-2">{concept.summary}</p>
            </div>

            <Stage label="Conditional and marginal odds ratios in a trial">
                <CollapsibilityWalkthrough
                    state={state}
                    update={update}
                    run={run}
                    onNewTrials={() => setSeed(Math.floor(Math.random() * SEED_MAX))}
                    actions={
                        <ShareButton
                            conceptSlug={concept.slug}
                            state={serializeCollapsibilityState(state)}
                            seed={seed}
                        />
                    }
                />
            </Stage>
        </SiteLayout>
    );
}
