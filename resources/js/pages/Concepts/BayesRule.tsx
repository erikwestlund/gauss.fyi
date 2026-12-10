import { router } from '@inertiajs/react';
import { useCallback, useEffect, useState } from 'react';

import { Cite } from '@/components/cite/Cite';
import { BayesWalkthrough } from '@/components/concept/BayesWalkthrough';
import { Stage } from '@/components/concept/Stage';
import { ShareButton } from '@/components/controls/ShareButton';
import { SiteLayout } from '@/layouts/SiteLayout';
import { type BayesState, defaultBayesState, parseBayesState, serializeBayesState } from '@/lib/bayes';
import type { ConceptPageProps } from '@/types/concept';

// The page's one simulation, as named in its URL.
const SIMULATION = 'librarian-or-farmer';
const VIDEO = 'https://www.youtube.com/watch?v=HZGCoVF3YvM';

export default function BayesRule({ concept, simulation, exploration }: ConceptPageProps) {
    const [state, setState] = useState<BayesState>(() =>
        exploration ? parseBayesState(exploration.state) : defaultBayesState(),
    );
    const update = useCallback((change: Partial<BayesState>) => setState((current) => ({ ...current, ...change })), []);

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
                <p className="text-[15px] text-ink-2">
                    The grid of people on this page follows the presentation in Grant Sanderson’s 3Blue1Brown video{' '}
                    <a
                        href={VIDEO}
                        target="_blank"
                        rel="noreferrer"
                        className="text-series-1 underline underline-offset-2"
                    >
                        Bayes theorem, the geometry of changing beliefs
                    </a>{' '}
                    <Cite id="sanderson2019" />.
                </p>
            </div>

            <Stage label="Librarian or farmer">
                <BayesWalkthrough
                    state={state}
                    update={update}
                    // The page has no random draws, so the saved seed is unused.
                    actions={<ShareButton conceptSlug={concept.slug} state={serializeBayesState(state)} seed={0} />}
                />
            </Stage>
        </SiteLayout>
    );
}
