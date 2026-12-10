import { Link } from '@inertiajs/react';

import { ConceptIllustration } from '@/components/viz/ConceptIllustration';
import type { Concept } from '@/types/concept';

export function formatSlugLabel(slug: string): string {
    return slug.charAt(0).toUpperCase() + slug.slice(1).replace(/-/g, ' ');
}

interface ConceptCardProps {
    concept: Concept;
    activeTag?: string;
}

export function ConceptCard({ concept, activeTag }: ConceptCardProps) {
    const href = `/concepts/${concept.slug}${concept.simulations.length === 1 ? `/${concept.simulations[0]}` : ''}`;

    return (
        <li className="group relative flex flex-col rounded-3xl bg-card shadow-[0_10px_30px_-18px_rgba(43,33,24,0.5)] transition-transform focus-within:-translate-y-0.5 hover:-translate-y-0.5 motion-reduce:transition-none">
            <div className="rounded-t-3xl bg-paper-2 px-6 pt-5 pb-3">
                <ConceptIllustration slug={concept.slug} />
            </div>
            <div className="flex flex-1 flex-col gap-2 px-6 pt-5 pb-6">
                <h2 className="text-xl leading-snug font-bold tracking-tight text-ink">
                    <Link href={href} className="after:absolute after:inset-0 after:rounded-3xl">
                        {concept.title}
                    </Link>
                </h2>
                <p className="text-[15px] leading-relaxed text-ink-2">{concept.summary}</p>
                {(concept.simulations.length > 1 || concept.tags.length > 0) && (
                    <div className="relative z-10 mt-auto flex flex-col gap-2 pt-3">
                        {concept.simulations.length > 1 && (
                            <ul className="flex flex-wrap gap-2" aria-label="Simulations">
                                {concept.simulations.map((simulation) => (
                                    <li key={simulation}>
                                        <Link
                                            href={`/concepts/${concept.slug}/${simulation}`}
                                            className="inline-block rounded-full border border-rule px-3 py-1 font-mono text-xs text-ink-2 hover:border-ink hover:text-ink"
                                        >
                                            {formatSlugLabel(simulation)}
                                        </Link>
                                    </li>
                                ))}
                            </ul>
                        )}
                        {concept.tags.length > 0 && (
                            <ul className="flex flex-wrap gap-x-3 gap-y-1" aria-label="Tags">
                                {concept.tags.map((tag) => (
                                    <li key={tag}>
                                        <Link
                                            href={`/tags/${tag}`}
                                            className={`font-mono text-xs transition-colors ${
                                                activeTag === tag
                                                    ? 'font-semibold text-ink underline underline-offset-4'
                                                    : 'text-ink-3 hover:text-ink hover:underline hover:underline-offset-4'
                                            }`}
                                        >
                                            #{tag}
                                        </Link>
                                    </li>
                                ))}
                            </ul>
                        )}
                    </div>
                )}
            </div>
        </li>
    );
}
