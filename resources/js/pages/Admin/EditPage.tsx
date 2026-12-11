import { Link, router, usePage } from '@inertiajs/react';
import { type CSSProperties, useRef, useState } from 'react';

import { InlineProse, Prose } from '@/components/concept/Prose';
import { SiteLayout } from '@/layouts/SiteLayout';
import type { Concept } from '@/types/concept';

interface ConceptPageRecord {
    id: number;
    concept_id: number;
    slug: string;
    position: number;
    label: string;
    title: string | null;
    summary: string | null;
    draft_title: string | null;
    draft_summary: string | null;
    has_draft: boolean;
    published_at: string | null;
    updated_at: string;
}

interface ContentBlockRecord {
    id: number;
    concept_page_id: number;
    block_key: string;
    position: number;
    label: string;
    title: string;
    body: string;
    draft_label: string | null;
    draft_title: string | null;
    draft_body: string | null;
    slots: string[];
    has_draft: boolean;
    updated_at: string;
}

interface RevisionBlock {
    block_key: string;
    position: number;
    label: string;
    title: string;
    body: string;
}

interface RevisionRecord {
    id: number;
    action: string;
    source: string;
    note: string | null;
    created_at: string;
    snapshot: {
        concept_title: string;
        concept_summary: string;
        concept_tags: string[];
        page_title: string | null;
        page_summary: string | null;
        blocks: RevisionBlock[];
    };
}

interface Props {
    concept: Concept;
    visibleInProduction: boolean;
    page: ConceptPageRecord;
    blocks: ContentBlockRecord[];
    revisions: RevisionRecord[];
}

interface FlashProps {
    status?: string | null;
    error?: string | null;
}

interface EditableBlock {
    block_key: string;
    position: number;
    label: string;
    title: string;
    body: string;
    slots: string[];
    has_draft: boolean;
    published_label: string;
    published_title: string;
    published_body: string;
}

type ViewMode = 'write' | 'split' | 'preview';

const estimateRows = (text: string, charsPerLine = 54) =>
    Math.max(
        8,
        text.split('\n').reduce((total, line) => total + Math.max(1, Math.ceil(line.length / charsPerLine)), 0) + 2,
    );

const AUTO_GROW_STYLE = { fieldSizing: 'content' } as CSSProperties;

export default function AdminEditPage({ concept, visibleInProduction, page, blocks: initialBlocks, revisions }: Props) {
    const { status, error } = usePage().props as FlashProps;

    const [viewMode, setViewMode] = useState<ViewMode>('split');
    const [showMetadata, setShowMetadata] = useState(false);
    const [showRevisions, setShowRevisions] = useState(false);
    const [expandedRevision, setExpandedRevision] = useState<number | null>(null);
    const [saving, setSaving] = useState(false);

    // Series-level metadata state.
    const [seriesTitle, setSeriesTitle] = useState(concept.title);
    const [seriesSummary, setSeriesSummary] = useState(concept.summary);
    const [seriesTags, setSeriesTags] = useState(concept.tags.join(', '));

    // Page-level overrides & blocks state (initialized from draft when present, otherwise published).
    const [pageTitle, setPageTitle] = useState(page.draft_title ?? page.title ?? '');
    const [pageSummary, setPageSummary] = useState(page.draft_summary ?? page.summary ?? '');
    const [note, setNote] = useState('');
    const [blocks, setBlocks] = useState<EditableBlock[]>(() =>
        initialBlocks.map((block) => ({
            block_key: block.block_key,
            position: block.position,
            label: block.draft_label ?? block.label,
            title: block.draft_title ?? block.title,
            body: block.draft_body ?? block.body,
            slots: block.slots,
            has_draft: block.has_draft,
            published_label: block.label,
            published_title: block.title,
            published_body: block.body,
        })),
    );

    const textareaRefs = useRef<Record<string, HTMLTextAreaElement | null>>({});

    const updateBlock = (key: string, patch: Partial<EditableBlock>) => {
        setBlocks((current) => current.map((item) => (item.block_key === key ? { ...item, ...patch } : item)));
    };

    const insertAtCursor = (blockKey: string, token: string) => {
        const element = textareaRefs.current[blockKey];
        const target = blocks.find((b) => b.block_key === blockKey);
        if (!target) return;

        if (!element) {
            updateBlock(blockKey, { body: `${target.body}${token}` });
            return;
        }

        const start = element.selectionStart ?? target.body.length;
        const end = element.selectionEnd ?? target.body.length;
        const next = `${target.body.slice(0, start)}${token}${target.body.slice(end)}`;
        updateBlock(blockKey, { body: next });

        requestAnimationFrame(() => {
            element.focus();
            const caret = start + token.length;
            element.setSelectionRange(caret, caret);
        });
    };

    const addBlock = () => {
        const nextIndex = blocks.length + 1;
        const blockKey = `step-${nextIndex}`;
        setBlocks((current) => [
            ...current,
            {
                block_key: blockKey,
                position: current.length,
                label: `Step ${nextIndex}`,
                title: `Step ${nextIndex} heading`,
                body: '',
                slots: [],
                has_draft: true,
                published_label: '',
                published_title: '',
                published_body: '',
            },
        ]);
    };

    const submitPage = (publish: boolean) => {
        setSaving(true);
        router.put(
            `/admin/concepts/${concept.slug}/${page.slug}`,
            {
                page_title: pageTitle || null,
                page_summary: pageSummary || null,
                note: note || null,
                publish,
                blocks: blocks.map((block, index) => ({
                    block_key: block.block_key,
                    position: index,
                    label: block.label,
                    title: block.title,
                    body: block.body,
                    slots: block.slots,
                })),
            },
            {
                preserveScroll: true,
                onFinish: () => {
                    setSaving(false);
                    setNote('');
                },
            },
        );
    };

    const discardDraft = () => {
        if (!window.confirm('Discard all unpublished draft edits on this page?')) return;
        setSaving(true);
        router.post(
            `/admin/concepts/${concept.slug}/${page.slug}/discard`,
            { note: note || null },
            {
                preserveScroll: true,
                onFinish: () => setSaving(false),
            },
        );
    };

    const saveSeriesMetadata = () => {
        setSaving(true);
        router.put(
            `/admin/concepts/${concept.slug}`,
            {
                title: seriesTitle,
                summary: seriesSummary,
                tags: seriesTags
                    .split(',')
                    .map((tag) => tag.trim())
                    .filter(Boolean),
            },
            {
                preserveScroll: true,
                onFinish: () => setSaving(false),
            },
        );
    };

    const restoreRevision = (revisionId: number, publish: boolean) => {
        setSaving(true);
        router.post(
            `/admin/concepts/${concept.slug}/${page.slug}/revisions/${revisionId}/restore`,
            { publish, note: null },
            {
                preserveScroll: true,
                onFinish: () => setSaving(false),
            },
        );
    };

    const toggleVisibility = () => {
        router.post(
            `/admin/concepts/${concept.slug}/visibility`,
            { visible: !visibleInProduction },
            { preserveScroll: true },
        );
    };

    const anyUnsavedChanges = blocks.some(
        (b) => b.label !== b.published_label || b.title !== b.published_title || b.body !== b.published_body,
    );

    return (
        <SiteLayout>
            <div className="flex flex-col gap-6">
                {/* Sticky top toolbar */}
                <div className="sticky top-2 z-20 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-rule bg-card/95 px-4 py-3 shadow-sm backdrop-blur">
                    <div className="flex flex-wrap items-center gap-2 text-sm">
                        <Link href="/admin" className="font-mono text-xs text-ink-3 hover:text-ink">
                            Admin
                        </Link>
                        <span className="text-ink-3">/</span>
                        <span className="font-semibold text-ink">{concept.title}</span>
                        <span className="text-ink-3">/</span>
                        <span className="font-mono text-xs text-ink-2">{page.label}</span>
                        {page.has_draft ? (
                            <span className="rounded-full bg-series-4/20 px-2.5 py-0.5 font-mono text-[11px] text-ink">
                                Unpublished draft
                            </span>
                        ) : (
                            <span className="rounded-full bg-series-2/15 px-2.5 py-0.5 font-mono text-[11px] text-series-2">
                                Published
                            </span>
                        )}
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                        <div className="flex rounded-xl border border-rule bg-paper-2 p-0.5 font-mono text-xs">
                            {(['write', 'split', 'preview'] as ViewMode[]).map((mode) => (
                                <button
                                    key={mode}
                                    type="button"
                                    onClick={() => setViewMode(mode)}
                                    className={`rounded-lg px-2.5 py-1 capitalize ${
                                        viewMode === mode
                                            ? 'bg-card font-semibold text-ink shadow-xs'
                                            : 'text-ink-3 hover:text-ink'
                                    }`}
                                >
                                    {mode}
                                </button>
                            ))}
                        </div>

                        <a
                            href={`/concepts/${concept.slug}/${page.slug}?draft=1`}
                            target="_blank"
                            rel="noreferrer"
                            className="btn text-xs"
                        >
                            Preview draft
                        </a>

                        <button type="button" onClick={() => setShowRevisions((open) => !open)} className="btn text-xs">
                            Revisions ({revisions.length})
                        </button>

                        {page.has_draft && (
                            <button type="button" onClick={discardDraft} disabled={saving} className="btn text-xs">
                                Discard draft
                            </button>
                        )}

                        <button
                            type="button"
                            onClick={() => submitPage(false)}
                            disabled={saving}
                            className="btn text-xs"
                        >
                            {saving ? 'Saving…' : 'Save draft'}
                        </button>

                        <button
                            type="button"
                            onClick={() => submitPage(true)}
                            disabled={saving}
                            className="btn btn-primary text-xs"
                        >
                            {saving ? 'Publishing…' : 'Publish'}
                        </button>
                    </div>
                </div>

                {status && (
                    <p className="rounded-2xl border border-series-2/40 bg-series-2/10 px-4 py-2.5 text-sm text-ink">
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

                {/* Revision note + Series metadata toggle */}
                <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-rule bg-card px-4 py-3">
                    <label className="flex min-w-[16rem] flex-1 items-center gap-2 text-xs text-ink-3">
                        <span className="shrink-0 font-mono">Revision note</span>
                        <input
                            type="text"
                            value={note}
                            onChange={(e) => setNote(e.target.value)}
                            placeholder="Optional note for history (e.g. tighten intro, replace jargon)"
                            className="w-full rounded-lg border border-rule bg-paper-2 px-3 py-1.5 text-sm text-ink outline-none focus:border-ink"
                        />
                    </label>
                    <button type="button" onClick={() => setShowMetadata((open) => !open)} className="btn text-xs">
                        {showMetadata ? 'Hide series & page settings' : 'Series & page settings'}
                    </button>
                </div>

                {/* Collapsible Series + Page Metadata */}
                {showMetadata && (
                    <section className="grid gap-6 rounded-3xl border border-rule bg-card p-6 lg:grid-cols-2">
                        <div className="flex flex-col gap-4">
                            <div className="flex items-center justify-between gap-2">
                                <h2 className="text-base font-bold text-ink">Series metadata</h2>
                                <button type="button" onClick={toggleVisibility} className="btn text-xs">
                                    {visibleInProduction ? 'Visible (click to hide)' : 'Hidden (click to show)'}
                                </button>
                            </div>

                            <label className="flex flex-col gap-1 text-xs font-medium text-ink-2">
                                Series title
                                <input
                                    type="text"
                                    value={seriesTitle}
                                    onChange={(e) => setSeriesTitle(e.target.value)}
                                    className="rounded-xl border border-rule bg-paper-2 px-3 py-2 text-sm text-ink outline-none focus:border-ink"
                                />
                            </label>

                            <label className="flex flex-col gap-1 text-xs font-medium text-ink-2">
                                Series summary
                                <textarea
                                    rows={3}
                                    value={seriesSummary}
                                    onChange={(e) => setSeriesSummary(e.target.value)}
                                    className="rounded-xl border border-rule bg-paper-2 px-3 py-2 text-sm text-ink outline-none focus:border-ink"
                                />
                            </label>

                            <label className="flex flex-col gap-1 text-xs font-medium text-ink-2">
                                Tags (comma-separated slugs)
                                <input
                                    type="text"
                                    value={seriesTags}
                                    onChange={(e) => setSeriesTags(e.target.value)}
                                    className="rounded-xl border border-rule bg-paper-2 px-3 py-2 font-mono text-xs text-ink outline-none focus:border-ink"
                                />
                            </label>

                            <div>
                                <button
                                    type="button"
                                    onClick={saveSeriesMetadata}
                                    disabled={saving}
                                    className="btn text-xs"
                                >
                                    Save series metadata
                                </button>
                            </div>
                        </div>

                        <div className="flex flex-col gap-4">
                            <div className="flex flex-col gap-0.5">
                                <h2 className="text-base font-bold text-ink">Sub-page overrides</h2>
                                <p className="text-xs text-ink-3">
                                    Optional heading or intro specific to /{concept.slug}/{page.slug}. Leave blank to
                                    use the series title and summary. Saved with draft/publish above.
                                </p>
                            </div>

                            <label className="flex flex-col gap-1 text-xs font-medium text-ink-2">
                                Page heading override
                                <input
                                    type="text"
                                    value={pageTitle}
                                    onChange={(e) => setPageTitle(e.target.value)}
                                    placeholder={concept.title}
                                    className="rounded-xl border border-rule bg-paper-2 px-3 py-2 text-sm text-ink outline-none focus:border-ink"
                                />
                            </label>

                            <label className="flex flex-col gap-1 text-xs font-medium text-ink-2">
                                Page intro override
                                <textarea
                                    rows={3}
                                    value={pageSummary}
                                    onChange={(e) => setPageSummary(e.target.value)}
                                    placeholder={concept.summary}
                                    className="rounded-xl border border-rule bg-paper-2 px-3 py-2 text-sm text-ink outline-none focus:border-ink"
                                />
                            </label>
                        </div>
                    </section>
                )}

                {/* Revisions panel */}
                {showRevisions && (
                    <section className="flex flex-col gap-3 rounded-3xl border border-rule bg-card p-6">
                        <div className="flex items-center justify-between">
                            <h2 className="text-base font-bold text-ink">Revision history</h2>
                            <button
                                type="button"
                                onClick={() => setShowRevisions(false)}
                                className="text-xs text-ink-3 hover:text-ink"
                            >
                                Close
                            </button>
                        </div>

                        {revisions.length === 0 ? (
                            <p className="text-sm text-ink-3">
                                No revisions recorded yet. Saving a draft or publishing creates a snapshot
                                automatically.
                            </p>
                        ) : (
                            <ol className="flex flex-col gap-2">
                                {revisions.map((rev) => {
                                    const open = expandedRevision === rev.id;
                                    return (
                                        <li
                                            key={rev.id}
                                            className="flex flex-col gap-2 rounded-2xl border border-rule bg-paper-2/50 p-3.5"
                                        >
                                            <div className="flex flex-wrap items-center justify-between gap-2">
                                                <div className="flex flex-wrap items-center gap-2 text-xs">
                                                    <span className="font-mono font-semibold text-ink">#{rev.id}</span>
                                                    <span className="rounded-full bg-card px-2 py-0.5 font-mono text-[11px] text-ink-2">
                                                        {rev.action}
                                                    </span>
                                                    <span className="rounded-full border border-rule px-2 py-0.5 font-mono text-[11px] text-ink-3">
                                                        {rev.source}
                                                    </span>
                                                    <span className="text-ink-3">
                                                        {new Date(rev.created_at).toLocaleString()}
                                                    </span>
                                                    {rev.note && <span className="text-ink">“{rev.note}”</span>}
                                                </div>

                                                <div className="flex items-center gap-2">
                                                    <button
                                                        type="button"
                                                        onClick={() => setExpandedRevision(open ? null : rev.id)}
                                                        className="text-xs text-ink-2 underline underline-offset-4 hover:text-ink"
                                                    >
                                                        {open ? 'Hide snapshot' : 'Inspect'}
                                                    </button>
                                                    <button
                                                        type="button"
                                                        disabled={saving}
                                                        onClick={() => restoreRevision(rev.id, false)}
                                                        className="btn text-xs"
                                                    >
                                                        Restore to draft
                                                    </button>
                                                </div>
                                            </div>

                                            {open && (
                                                <div className="mt-1 flex flex-col gap-2 border-t border-rule pt-2 text-xs text-ink-2">
                                                    {rev.snapshot.blocks.map((block) => (
                                                        <div key={block.block_key} className="rounded-xl bg-card p-2.5">
                                                            <div className="font-mono text-[11px] text-ink-3">
                                                                {block.block_key} · {block.label}
                                                            </div>
                                                            <div className="font-semibold text-ink">{block.title}</div>
                                                            <p className="mt-1 whitespace-pre-wrap text-ink-2">
                                                                {block.body}
                                                            </p>
                                                        </div>
                                                    ))}
                                                </div>
                                            )}
                                        </li>
                                    );
                                })}
                            </ol>
                        )}
                    </section>
                )}

                {/* Syntax cheat sheet */}
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 px-1 font-mono text-xs text-ink-3">
                    <span>Markdown syntax:</span>
                    <span>
                        <code className="text-ink">$x + y$</code> inline math
                    </span>
                    <span>
                        <code className="text-ink">$$...$$</code> display math
                    </span>
                    <span>
                        <code className="text-ink">[@refId]</code> citation
                    </span>
                    <span>
                        <code className="text-ink">{'{{slot}}'}</code> live quantity
                    </span>
                    <span>
                        <code className="text-ink">[text](/path)</code> link
                    </span>
                </div>

                {/* All text blocks on this page */}
                <div className="flex flex-col gap-5">
                    {blocks.length === 0 && (
                        <div className="rounded-3xl border border-dashed border-rule bg-card p-8 text-center">
                            <p className="text-sm text-ink-2">
                                No database text blocks are seeded for this sub-page yet. Add blocks below (using keys
                                like <code className="font-mono text-xs text-ink">step-1</code>,{' '}
                                <code className="font-mono text-xs text-ink">step-2</code>) to override the page's copy
                                live from Postgres.
                            </p>
                        </div>
                    )}

                    {blocks.map((block, index) => {
                        const modified =
                            block.label !== block.published_label ||
                            block.title !== block.published_title ||
                            block.body !== block.published_body;

                        return (
                            <article
                                key={block.block_key}
                                className="flex flex-col gap-4 rounded-3xl border border-rule bg-card p-5 sm:p-6"
                            >
                                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-rule pb-3">
                                    <div className="flex items-center gap-2.5">
                                        <span className="grid size-6 place-items-center rounded-full bg-ink font-mono text-xs text-card">
                                            {index + 1}
                                        </span>
                                        <code className="font-mono text-xs text-ink-3">{block.block_key}</code>
                                        {modified && (
                                            <span className="rounded-full bg-series-4/20 px-2 py-0.5 font-mono text-[11px] text-ink">
                                                Modified
                                            </span>
                                        )}
                                    </div>

                                    {block.slots.length > 0 && (
                                        <div className="flex flex-wrap items-center gap-1.5">
                                            <span className="font-mono text-[11px] text-ink-3">Insert slot:</span>
                                            {block.slots.map((slot) => (
                                                <button
                                                    key={slot}
                                                    type="button"
                                                    onClick={() => insertAtCursor(block.block_key, `{{${slot}}}`)}
                                                    className="rounded-md border border-dashed border-series-1/50 bg-series-1/10 px-2 py-0.5 font-mono text-[11px] text-series-1 hover:bg-series-1/20"
                                                >
                                                    {`{{${slot}}}`}
                                                </button>
                                            ))}
                                        </div>
                                    )}
                                </div>

                                <div className="grid gap-3 sm:grid-cols-[14rem_minmax(0,1fr)]">
                                    <label className="flex flex-col gap-1 text-xs font-medium text-ink-2">
                                        Sidebar label
                                        <input
                                            type="text"
                                            value={block.label}
                                            onChange={(e) => updateBlock(block.block_key, { label: e.target.value })}
                                            className="rounded-xl border border-rule bg-paper-2 px-3 py-2 text-sm text-ink outline-none focus:border-ink"
                                        />
                                    </label>

                                    <label className="flex flex-col gap-1 text-xs font-medium text-ink-2">
                                        Step heading
                                        <input
                                            type="text"
                                            value={block.title}
                                            onChange={(e) => updateBlock(block.block_key, { title: e.target.value })}
                                            className="rounded-xl border border-rule bg-paper-2 px-3 py-2 text-sm font-medium text-ink outline-none focus:border-ink"
                                        />
                                    </label>
                                </div>

                                <div
                                    className={
                                        viewMode === 'split' ? 'grid gap-4 lg:grid-cols-2' : 'flex flex-col gap-4'
                                    }
                                >
                                    {viewMode !== 'preview' && (
                                        <label className="flex h-full flex-col gap-1 text-xs font-medium text-ink-2">
                                            Markdown body
                                            <textarea
                                                ref={(el) => {
                                                    textareaRefs.current[block.block_key] = el;
                                                }}
                                                rows={estimateRows(block.body, viewMode === 'split' ? 54 : 96)}
                                                style={AUTO_GROW_STYLE}
                                                value={block.body}
                                                onChange={(e) => updateBlock(block.block_key, { body: e.target.value })}
                                                className="min-h-48 w-full flex-1 resize-y rounded-xl border border-rule bg-paper-2 px-3.5 py-2.5 font-mono text-[13px] leading-relaxed text-ink outline-none focus:border-ink"
                                            />
                                        </label>
                                    )}

                                    {viewMode !== 'write' && (
                                        <div className="flex flex-col gap-2 rounded-2xl border border-rule bg-paper-2/40 p-4">
                                            <span className="font-mono text-[11px] tracking-wider text-ink-3 uppercase">
                                                Rendered preview
                                            </span>
                                            <h3 className="text-xl font-bold tracking-tight text-ink">
                                                <InlineProse text={block.title} previewSlots />
                                            </h3>
                                            <div className="flex flex-col gap-3 text-[15px] leading-relaxed text-ink-2">
                                                <Prose text={block.body} previewSlots />
                                            </div>
                                        </div>
                                    )}
                                </div>
                            </article>
                        );
                    })}
                </div>

                {/* Bottom action bar */}
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-rule bg-card px-4 py-3">
                    <button type="button" onClick={addBlock} className="btn text-xs">
                        + Add text block
                    </button>

                    <div className="flex items-center gap-2">
                        {anyUnsavedChanges && (
                            <span className="font-mono text-xs text-ink-3">Unsaved or draft edits present</span>
                        )}
                        <button
                            type="button"
                            onClick={() => submitPage(false)}
                            disabled={saving}
                            className="btn text-xs"
                        >
                            Save draft
                        </button>
                        <button
                            type="button"
                            onClick={() => submitPage(true)}
                            disabled={saving}
                            className="btn btn-primary text-xs"
                        >
                            Publish all
                        </button>
                    </div>
                </div>
            </div>
        </SiteLayout>
    );
}
