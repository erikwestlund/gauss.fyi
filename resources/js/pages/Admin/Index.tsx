import { Link, router, usePage } from '@inertiajs/react';
import { useState } from 'react';

import { formatSlugLabel } from '@/components/site/ConceptCard';
import { SiteLayout } from '@/layouts/SiteLayout';
import type { Concept } from '@/types/concept';

interface PageOverview {
    id: number;
    slug: string;
    label: string;
    position: number;
    has_draft: boolean;
    block_count: number;
    published_at: string | null;
    updated_at: string;
}

interface SeriesOverview {
    concept: Concept;
    visible_in_production: boolean;
    pages: PageOverview[];
}

interface Props {
    series: SeriesOverview[];
    sitePages: PageOverview[];
}

interface FlashProps {
    status?: string | null;
    error?: string | null;
}

export default function AdminIndex({ series, sitePages }: Props) {
    const { status, error } = usePage().props as FlashProps;

    const [pendingSlug, setPendingSlug] = useState<string | null>(null);

    const toggleVisibility = (slug: string, visible: boolean) => {
        setPendingSlug(slug);
        router.post(
            `/admin/concepts/${slug}/visibility`,
            { visible },
            { preserveScroll: true, onFinish: () => setPendingSlug(null) },
        );
    };

    const signOut = () => {
        router.post('/admin/logout');
    };

    return (
        <SiteLayout>
            <div className="flex flex-col gap-6">
                <div className="flex flex-wrap items-start justify-between gap-4">
                    <div className="flex flex-col gap-1.5">
                        <p className="font-mono text-xs tracking-wider text-ink-3 uppercase">gauss.fyi CMS</p>
                        <h1 className="text-3xl font-bold tracking-tight text-ink sm:text-4xl">Series & pages</h1>
                        <p className="max-w-2xl text-sm text-ink-2">
                            Edit Markdown text blocks, preview drafts live, restore revisions, or toggle which series
                            are visible. Agents can connect to{' '}
                            <code className="font-mono text-xs text-ink">POST /mcp</code> with your Bearer token.
                        </p>
                    </div>
                    <button type="button" onClick={signOut} className="btn">
                        Sign out
                    </button>
                </div>

                {status && (
                    <p
                        role="status"
                        className="rounded-2xl border border-series-2/40 bg-series-2/10 px-4 py-2.5 text-sm text-ink"
                    >
                        {status}
                    </p>
                )}

                {error && (
                    <p
                        role="alert"
                        className="rounded-2xl border border-series-3/50 bg-series-3/10 px-4 py-2.5 text-sm text-ink"
                    >
                        {error}
                    </p>
                )}

                <div className="flex flex-col gap-5">
                    {sitePages.length > 0 && (
                        <section className="flex flex-col gap-4 rounded-3xl border border-rule bg-card p-5 sm:p-6">
                            <h2 className="text-xl font-bold tracking-tight text-ink">Site pages</h2>
                            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                                {sitePages.map((page) => (
                                    <PageCard
                                        key={page.id}
                                        page={page}
                                        path={`/${page.slug}`}
                                        editUrl={`/admin/concepts/site/${page.slug}`}
                                        previewUrl={`/${page.slug}?draft=1`}
                                    />
                                ))}
                            </div>
                        </section>
                    )}
                    {series.map(({ concept, visible_in_production, pages }) => (
                        <section
                            key={concept.slug}
                            className="flex flex-col gap-4 rounded-3xl border border-rule bg-card p-5 sm:p-6"
                        >
                            <div className="flex flex-wrap items-start justify-between gap-3">
                                <div className="flex max-w-3xl flex-col gap-1.5">
                                    <div className="flex flex-wrap items-center gap-2">
                                        <span className="font-mono text-xs text-ink-3">#{concept.position}</span>
                                        <h2 className="text-xl font-bold tracking-tight text-ink">{concept.title}</h2>
                                        <span
                                            className={`rounded-full px-2.5 py-0.5 font-mono text-[11px] ${
                                                visible_in_production
                                                    ? 'bg-series-2/15 text-series-2'
                                                    : 'bg-paper-2 text-ink-3'
                                            }`}
                                        >
                                            {visible_in_production ? 'Visible' : 'Hidden'}
                                        </span>
                                    </div>
                                    <p className="text-sm text-ink-2">{concept.summary}</p>
                                    {concept.tags.length > 0 && (
                                        <div className="flex flex-wrap gap-1.5 pt-1">
                                            {concept.tags.map((tag) => (
                                                <span
                                                    key={tag}
                                                    className="rounded-full border border-rule px-2.5 py-0.5 font-mono text-[11px] text-ink-3"
                                                >
                                                    {formatSlugLabel(tag)}
                                                </span>
                                            ))}
                                        </div>
                                    )}
                                </div>

                                <button
                                    type="button"
                                    onClick={() => toggleVisibility(concept.slug, !visible_in_production)}
                                    disabled={pendingSlug !== null}
                                    className="btn text-xs"
                                >
                                    {pendingSlug === concept.slug
                                        ? 'Updating…'
                                        : visible_in_production
                                          ? 'Hide series'
                                          : 'Show series'}
                                </button>
                            </div>

                            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                                {pages.map((page) => (
                                    <PageCard
                                        key={page.id}
                                        page={page}
                                        path={`/${concept.slug}/${page.slug}`}
                                        editUrl={`/admin/concepts/${concept.slug}/${page.slug}`}
                                        previewUrl={`/concepts/${concept.slug}/${page.slug}?draft=1`}
                                    />
                                ))}
                            </div>
                        </section>
                    ))}
                </div>
            </div>
        </SiteLayout>
    );
}

interface PageCardProps {
    page: PageOverview;
    path: string;
    editUrl: string;
    previewUrl: string;
}

// One editable page: its label, path, block count, and links to edit and preview it.
function PageCard({ page, path, editUrl, previewUrl }: PageCardProps) {
    return (
        <div className="flex flex-col justify-between gap-3 rounded-2xl border border-rule bg-paper-2/60 p-4">
            <div className="flex flex-col gap-1">
                <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-ink">{page.label}</span>
                    {page.has_draft && (
                        <span className="rounded-full bg-series-4/20 px-2 py-0.5 font-mono text-[11px] text-ink">
                            Draft
                        </span>
                    )}
                </div>
                <p className="font-mono text-xs text-ink-3">
                    {path} · {page.block_count} {page.block_count === 1 ? 'block' : 'blocks'}
                </p>
            </div>

            <div className="flex flex-wrap items-center gap-2 pt-1">
                <Link href={editUrl} className="btn btn-primary text-xs">
                    Edit page
                </Link>
                <a href={previewUrl} target="_blank" rel="noreferrer" className="btn text-xs">
                    Preview
                </a>
            </div>
        </div>
    );
}
