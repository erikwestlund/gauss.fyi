import { Link } from '@inertiajs/react';
import type { ReactNode } from 'react';

import { formatSlugLabel } from '@/components/site/ConceptCard';
import type { Concept } from '@/types/concept';

interface ConceptHeaderProps {
    concept: Concept;
    children?: ReactNode;
}

export function ConceptHeader({ concept, children }: ConceptHeaderProps) {
    return (
        <div className="flex max-w-4xl flex-col gap-3">
            <h1 className="text-4xl leading-[1.05] font-bold tracking-tight text-ink sm:text-5xl">{concept.title}</h1>
            <p className="text-lg text-ink-2">{concept.summary}</p>
            {children}
            {concept.tags.length > 0 && (
                <ul className="flex flex-wrap gap-2 pt-1" aria-label="Tags">
                    {concept.tags.map((tag) => (
                        <li key={tag}>
                            <Link
                                href={`/tags/${tag}`}
                                className="inline-block rounded-full border border-rule px-3 py-0.5 font-mono text-xs text-ink-2 hover:border-ink hover:text-ink"
                            >
                                {formatSlugLabel(tag)}
                            </Link>
                        </li>
                    ))}
                </ul>
            )}
        </div>
    );
}
