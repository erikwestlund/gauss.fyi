import { router } from '@inertiajs/react';
import { type ComponentType, useCallback, useEffect, useState } from 'react';

import { ConceptHeader } from '@/components/concept/ConceptHeader';
import { DiffusionWalkthrough } from '@/components/concept/DiffusionWalkthrough';
import { ExampleCard } from '@/components/concept/ExampleCard';
import { GeneticsWalkthrough } from '@/components/concept/GeneticsWalkthrough';
import { MeasurementWalkthrough } from '@/components/concept/MeasurementWalkthrough';
import { Stage } from '@/components/concept/Stage';
import { useExampleRun } from '@/components/concept/useExampleRun';
import type { WalkthroughProps } from '@/components/concept/walkthrough-props';
import { ShareButton } from '@/components/controls/ShareButton';
import { usePrefersReducedMotion } from '@/hooks/useMediaQuery';
import { SiteLayout } from '@/layouts/SiteLayout';
import {
    EXAMPLES,
    type ExampleId,
    type PageState,
    defaultState,
    example as findExample,
    parseSeed,
    parseState,
    serializeState,
} from '@/lib/examples';
import type { ConceptPageProps } from '@/types/concept';

const WALKTHROUGHS: Record<ExampleId, ComponentType<WalkthroughProps>> = {
    measurement: MeasurementWalkthrough,
    genetics: GeneticsWalkthrough,
    diffusion: DiffusionWalkthrough,
};

const isExample = (id: string | null): id is ExampleId => EXAMPLES.some((candidate) => candidate.id === id);

export default function NormalInNature({
    concept,
    simulation,
    exploration,
    content,
    previewingDraft,
}: ConceptPageProps) {
    const reducedMotion = usePrefersReducedMotion();
    const [state, setState] = useState<PageState>(() =>
        exploration ? parseState(exploration.state) : defaultState(isExample(simulation) ? simulation : undefined),
    );
    const [seed] = useState(() => parseSeed(exploration?.seed));
    const [speed, setSpeed] = useState(1);
    const example = findExample(state.example);
    const Walkthrough = WALKTHROUGHS[example.id];

    // Draws start dropping in at each walkthrough's pile step, not on load.
    const run = useExampleRun(example, state, seed, false, speed);
    const update = useCallback((change: Partial<PageState>) => setState((current) => ({ ...current, ...change })), []);

    // Each simulation has its own URL. Switching is a client-side visit, so
    // the browser's history works without a request to the server.
    const urlFor = (id: ExampleId) => `/concepts/${concept.slug}/${id}`;

    const choose = (id: ExampleId) => {
        // A client-side visit skips the server's head, so the title is updated here to match it.
        document.title = `${findExample(id).title}: ${concept.title} · gauss.fyi`;
        router.push({
            url: urlFor(id),
            props: (props) => ({ ...props, simulation: id, exploration: null }),
            preserveState: true,
            preserveScroll: true,
        });
        setState(defaultState(id));
        setSpeed(1);
        run.playback.showAll();
    };

    // The bare concept URL settles on its first simulation's URL.
    useEffect(() => {
        if (simulation || exploration) return;
        router.replace({
            url: urlFor(state.example) + window.location.hash,
            props: (props) => ({ ...props, simulation: state.example }),
            preserveState: true,
            preserveScroll: true,
        });
        // Runs once, on the first render.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    // Back and Forward restore the URL's simulation.
    useEffect(() => {
        if (isExample(simulation) && simulation !== state.example) {
            setState(defaultState(simulation));
            setSpeed(1);
        }
        // Only a change of URL should switch the simulation.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [simulation]);

    const pageContent = content?.[example.id];

    return (
        <SiteLayout>
            <ConceptHeader
                concept={concept}
                simulation={example.id}
                pageContent={pageContent}
                previewingDraft={previewingDraft}
            />

            <div className="grid gap-3 sm:grid-cols-3" role="group" aria-label="Simulations">
                {EXAMPLES.map((option) => (
                    <ExampleCard
                        key={option.id}
                        example={option}
                        active={option.id === example.id}
                        onSelect={() => choose(option.id)}
                    />
                ))}
            </div>

            <Stage label={example.title}>
                <Walkthrough
                    key={example.id}
                    example={example}
                    state={state}
                    update={update}
                    run={run}
                    reducedMotion={reducedMotion}
                    speed={speed}
                    setSpeed={setSpeed}
                    content={pageContent}
                    actions={<ShareButton conceptSlug={concept.slug} state={serializeState(state)} seed={seed} />}
                />
            </Stage>
        </SiteLayout>
    );
}
