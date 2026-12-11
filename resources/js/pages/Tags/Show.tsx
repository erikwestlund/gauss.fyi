import { Link } from '@inertiajs/react';

import { ConceptCard } from '@/components/site/ConceptCard';
import { SiteLayout } from '@/layouts/SiteLayout';
import type { Concept, TagSummary } from '@/types/concept';

interface Props {
    tag: {
        slug: string;
        label: string;
    };
    concepts: Concept[];
    tags: TagSummary[];
}

export default function Show({ tag, concepts, tags }: Props) {
    return (
        <SiteLayout>
            <div className="flex flex-col gap-4">
                <div className="flex max-w-4xl flex-col gap-2">
                    <nav aria-label="Breadcrumb" className="flex items-center gap-2 text-sm text-ink-2">
                        <Link href="/" className="hover:text-ink hover:underline">
                            Questions
                        </Link>
                        <span aria-hidden="true">/</span>
                        <Link href="/tags" className="hover:text-ink hover:underline">
                            Tags
                        </Link>
                    </nav>
                    <h1 className="text-4xl leading-[1.05] font-bold tracking-tight text-ink sm:text-5xl">
                        {tag.label}
                    </h1>
                    <p className="text-lg text-ink-2">
                        {concepts.length} {concepts.length === 1 ? 'question' : 'questions'} tagged{' '}
                        {tag.label.toLowerCase()}.
                    </p>
                </div>

                {tags.length > 1 && (
                    <nav aria-label="All tags" className="flex flex-wrap items-center gap-2">
                        {tags.map((item) => {
                            const active = item.slug === tag.slug;
                            return (
                                <Link
                                    key={item.slug}
                                    href={`/tags/${item.slug}`}
                                    aria-current={active ? 'page' : undefined}
                                    className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-sm ${
                                        active
                                            ? 'border-ink bg-ink font-semibold text-card'
                                            : 'border-rule bg-card text-ink-2 hover:border-ink hover:text-ink'
                                    }`}
                                >
                                    <span>{item.label}</span>
                                    <span className={`font-mono text-xs ${active ? 'text-card/80' : 'text-ink-3'}`}>
                                        {item.count}
                                    </span>
                                </Link>
                            );
                        })}
                    </nav>
                )}
            </div>

            <ol className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
                {concepts.map((concept) => (
                    <ConceptCard key={concept.slug} concept={concept} activeTag={tag.slug} />
                ))}
            </ol>
        </SiteLayout>
    );
}
