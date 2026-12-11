import { Link } from '@inertiajs/react';

import { ConceptCard } from '@/components/site/ConceptCard';
import { SiteLayout } from '@/layouts/SiteLayout';
import type { SectionGroup, TagSummary } from '@/types/concept';

interface Props {
    sections: SectionGroup[];
    tags: TagSummary[];
}

export default function Index({ sections, tags }: Props) {
    return (
        <SiteLayout>
            <div className="flex flex-col gap-4">
                <h1 className="text-4xl leading-[1.05] font-bold tracking-tight text-ink sm:text-5xl">Questions</h1>
                {tags.length > 0 && (
                    <nav aria-label="Browse by tag" className="flex flex-wrap items-center gap-2">
                        {tags.map((tag) => (
                            <Link
                                key={tag.slug}
                                href={`/tags/${tag.slug}`}
                                className="inline-flex items-center gap-1.5 rounded-full border border-rule bg-card px-3 py-1 text-sm text-ink-2 hover:border-ink hover:text-ink"
                            >
                                <span>{tag.label}</span>
                                <span className="font-mono text-xs text-ink-3">{tag.count}</span>
                            </Link>
                        ))}
                    </nav>
                )}
            </div>
            {sections.map((section) => (
                <section key={section.slug} aria-labelledby={`section-${section.slug}`} className="flex flex-col gap-5">
                    <h2 id={`section-${section.slug}`} className="text-2xl font-bold tracking-tight text-ink">
                        {section.title}
                    </h2>
                    <ol className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
                        {section.concepts.map((concept) => (
                            <ConceptCard key={concept.slug} concept={concept} />
                        ))}
                    </ol>
                </section>
            ))}
        </SiteLayout>
    );
}
