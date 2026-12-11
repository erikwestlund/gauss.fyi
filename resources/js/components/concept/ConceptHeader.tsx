import { Link, usePage } from '@inertiajs/react';
import type { ReactNode } from 'react';

import { formatSlugLabel } from '@/components/site/ConceptCard';
import type { Concept, ResolvedPage } from '@/types/concept';

interface ConceptHeaderProps {
    concept: Concept;
    simulation?: string | null;
    pageContent?: ResolvedPage;
    previewingDraft?: boolean;
    children?: ReactNode;
}

interface SharedProps {
    isEditor?: boolean;
}

export function ConceptHeader({
    concept,
    simulation,
    pageContent,
    previewingDraft = false,
    children,
}: ConceptHeaderProps) {
    const { isEditor = false } = usePage().props as SharedProps;
    const activeSimulation = simulation ?? concept.simulations[0] ?? null;
    const title = pageContent?.title || concept.title;
    const summary = pageContent?.summary || concept.summary;
    const editUrl = activeSimulation ? `/admin/concepts/${concept.slug}/${activeSimulation}` : '/admin';
    const liveUrl = activeSimulation ? `/concepts/${concept.slug}/${activeSimulation}` : `/concepts/${concept.slug}`;

    return (
        <div className="flex max-w-4xl flex-col gap-3">
            {previewingDraft && (
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-series-4/50 bg-series-4/10 px-4 py-2.5 text-sm text-ink">
                    <span className="font-medium">
                        Previewing unpublished draft{pageContent?.has_draft ? '' : ' (matches published)'}
                    </span>
                    <div className="flex items-center gap-3 font-mono text-xs">
                        <Link href={editUrl} className="underline underline-offset-4 hover:text-series-1">
                            Back to editor
                        </Link>
                        <Link href={liveUrl} className="underline underline-offset-4 hover:text-series-1">
                            View published
                        </Link>
                    </div>
                </div>
            )}
            <div className="flex flex-wrap items-start justify-between gap-3">
                <h1 className="text-4xl leading-[1.05] font-bold tracking-tight text-ink sm:text-5xl">{title}</h1>
                {isEditor && !previewingDraft && (
                    <Link
                        href={editUrl}
                        className="mt-1 rounded-full border border-rule px-3 py-1 font-mono text-xs text-ink-2 hover:border-ink hover:text-ink"
                    >
                        Edit page
                    </Link>
                )}
            </div>
            <p className="text-lg text-ink-2">{summary}</p>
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
