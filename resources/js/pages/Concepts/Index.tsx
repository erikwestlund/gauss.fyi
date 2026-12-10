import { Link } from '@inertiajs/react';

import { ConceptIllustration } from '@/components/viz/ConceptIllustration';
import { SiteLayout } from '@/layouts/SiteLayout';
import type { Concept } from '@/types/concept';

interface Props {
    concepts: Concept[];
}

const capitalize = (slug: string) => slug.charAt(0).toUpperCase() + slug.slice(1).replace(/-/g, ' ');

export default function Index({ concepts }: Props) {
    return (
        <SiteLayout>
            <h1 className="text-4xl leading-[1.05] font-bold tracking-tight text-ink sm:text-5xl">Topics</h1>
            <ol className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
                {concepts.map((concept) => (
                    <li
                        key={concept.slug}
                        className="group relative flex flex-col rounded-3xl bg-card shadow-[0_10px_30px_-18px_rgba(43,33,24,0.5)] transition-transform focus-within:-translate-y-0.5 hover:-translate-y-0.5 motion-reduce:transition-none"
                    >
                        <div className="rounded-t-3xl bg-paper-2 px-6 pt-5 pb-3">
                            <ConceptIllustration slug={concept.slug} />
                        </div>
                        <div className="flex flex-1 flex-col gap-2 px-6 pt-5 pb-6">
                            <h2 className="text-xl leading-snug font-bold tracking-tight text-ink">
                                <Link
                                    href={`/concepts/${concept.slug}${concept.simulations.length === 1 ? `/${concept.simulations[0]}` : ''}`}
                                    className="after:absolute after:inset-0 after:rounded-3xl"
                                >
                                    {concept.title}
                                </Link>
                            </h2>
                            <p className="text-[15px] leading-relaxed text-ink-2">{concept.summary}</p>
                            {concept.simulations.length > 1 && (
                                <ul className="relative mt-auto flex flex-wrap gap-2 pt-3" aria-label="Simulations">
                                    {concept.simulations.map((simulation) => (
                                        <li key={simulation}>
                                            <Link
                                                href={`/concepts/${concept.slug}/${simulation}`}
                                                className="inline-block rounded-full border border-rule px-3 py-1 font-mono text-xs text-ink-2 hover:border-ink hover:text-ink"
                                            >
                                                {capitalize(simulation)}
                                            </Link>
                                        </li>
                                    ))}
                                </ul>
                            )}
                        </div>
                    </li>
                ))}
            </ol>
        </SiteLayout>
    );
}
