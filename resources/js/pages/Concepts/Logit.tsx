import { router } from '@inertiajs/react';
import { useCallback, useEffect, useState } from 'react';

import { LogitWalkthrough } from '@/components/concept/LogitWalkthrough';
import { Stage } from '@/components/concept/Stage';
import { ShareButton } from '@/components/controls/ShareButton';
import { useStats } from '@/hooks/useStats';
import { SiteLayout } from '@/layouts/SiteLayout';
import { parseSeed } from '@/lib/examples';
import { type LogitState, defaultLogitState, parseLogitState, serializeLogitState } from '@/lib/logit';
import type { ConceptPageProps } from '@/types/concept';

// The page's one simulation, as named in its URL.
const SIMULATION = 'log-odds';

export default function Logit({ concept, simulation, exploration }: ConceptPageProps) {
    const stats = useStats();
    const [state, setState] = useState<LogitState>(() =>
        exploration ? parseLogitState(exploration.state) : defaultLogitState(),
    );
    const [seed, setSeed] = useState(() => parseSeed(exploration?.seed));
    const update = useCallback((change: Partial<LogitState>) => setState((current) => ({ ...current, ...change })), []);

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

            <Stage label="Probability, odds, and log-odds">
                <LogitWalkthrough
                    state={state}
                    update={update}
                    stats={stats}
                    seed={seed}
                    newSeed={() => setSeed((current) => (current + 1) % 4_294_967_296)}
                    actions={<ShareButton conceptSlug={concept.slug} state={serializeLogitState(state)} seed={seed} />}
                />
            </Stage>
        </SiteLayout>
    );
}
