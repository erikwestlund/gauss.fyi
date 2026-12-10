import { ConceptIllustration } from '@/components/viz/ConceptIllustration';
import { ExampleIllustration } from '@/components/viz/ExampleIllustration';
import { Sketch, sketch } from '@/components/viz/rough';
import { EXAMPLES } from '@/lib/examples';
import type { Concept } from '@/types/concept';

// A 1200×630 sharing image. `npm run og:images` screenshots this page for
// every simulation in the sitemap, plus the site's own card.
interface Props {
    concept: Concept | null;
    simulation: string | null;
}

const BELL = Array.from({ length: 21 }, (_, i) => {
    const x = i * 1.5;
    return [x, 16 - 13 * Math.exp(-((x - 15) ** 2) / 30)] as [number, number];
});

export default function Card({ concept, simulation }: Props) {
    const example = EXAMPLES.find((candidate) => candidate.id === simulation);
    const title = concept?.title ?? 'Statistics simulations that run in the browser';
    const subtitle = example
        ? example.scenario
        : (concept?.summary ?? 'Interactive walkthroughs built on real data, with every claim cited.');

    return (
        <div className="flex h-[630px] w-[1200px] items-center gap-16 overflow-hidden bg-paper px-20">
            <div className="flex w-[620px] flex-col gap-7">
                <div className="flex items-center gap-3 text-[34px] font-bold tracking-tight text-ink">
                    <svg width="56" height="34" viewBox="0 0 30 18" aria-hidden="true">
                        <Sketch drawable={sketch.curve(BELL, { strokeWidth: 2.4, roughness: 0.6 })} stroke="series-1" />
                    </svg>
                    gauss.fyi
                </div>
                {example && <div className="font-mono text-[26px] text-series-1">{example.title}</div>}
                <h1 className="text-[58px] leading-[1.05] font-bold tracking-tight text-ink">{title}</h1>
                <p className="text-[26px] leading-snug text-ink-2">{subtitle}</p>
            </div>
            <div className="flex w-[420px] flex-col gap-8 rounded-[36px] bg-card px-8 py-10 shadow-[0_20px_50px_-24px_rgba(43,33,24,0.45)] [&_svg]:h-auto">
                {example && <ExampleIllustration id={example.id} />}
                <ConceptIllustration slug={concept?.slug} />
            </div>
        </div>
    );
}
