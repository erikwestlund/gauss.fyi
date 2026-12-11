import { Link, router, usePage } from '@inertiajs/react';
import { type CSSProperties, useEffect, useRef, useState } from 'react';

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
    // Null for a site page, such as About, which belongs to no series.
    concept: Concept | null;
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
    label: string;
    title: string;
    body: string;
    slots: string[];
    saved_label: string;
    saved_title: string;
    saved_body: string;
    published_label: string;
    published_title: string;
    published_body: string;
}

type ViewMode = 'write' | 'split' | 'preview';
type Pending = 'draft' | 'publish' | 'discard' | 'series' | 'restore' | 'visibility' | null;

const ACTION_LABELS: Record<string, string> = {
    save_draft: 'Draft saved',
    publish: 'Published',
    discard_draft: 'Draft discarded',
    restore: 'Restored',
};

const estimateRows = (text: string, charsPerLine = 54) =>
    Math.max(
        8,
        text.split('\n').reduce((total, line) => total + Math.max(1, Math.ceil(line.length / charsPerLine)), 0) + 2,
    );

const AUTO_GROW_STYLE = { fieldSizing: 'content' } as CSSProperties;

// A page override's draft of "" means the draft clears the published override.
const overrideText = (draft: string | null, published: string | null) => draft ?? published ?? '';

const toEditableBlocks = (records: ContentBlockRecord[]): EditableBlock[] =>
    records.map((block) => {
        const label = block.draft_label ?? block.label;
        const title = block.draft_title ?? block.title;
        const body = block.draft_body ?? block.body;
        return {
            block_key: block.block_key,
            label,
            title,
            body,
            slots: block.slots,
            saved_label: label,
            saved_title: title,
            saved_body: body,
            published_label: block.label,
            published_title: block.title,
            published_body: block.body,
        };
    });

const isUnsaved = (block: EditableBlock) =>
    block.label !== block.saved_label || block.title !== block.saved_title || block.body !== block.saved_body;

const differsFromPublished = (block: EditableBlock) =>
    block.label !== block.published_label ||
    block.title !== block.published_title ||
    block.body !== block.published_body;

export default function AdminEditPage({ concept, visibleInProduction, page, blocks: initialBlocks, revisions }: Props) {
    const { status, error } = usePage().props as FlashProps;

    const [viewMode, setViewMode] = useState<ViewMode>('split');
    const [showMetadata, setShowMetadata] = useState(false);
    const [showRevisions, setShowRevisions] = useState(false);
    const [expandedRevision, setExpandedRevision] = useState<number | null>(null);
    const [pending, setPending] = useState<Pending>(null);
    const [requestError, setRequestError] = useState<string | null>(null);

    const seriesTitleSaved = concept?.title ?? '';
    const seriesSummarySaved = concept?.summary ?? '';
    const seriesTagsSaved = concept?.tags.join(', ') ?? '';
    const [seriesTitle, setSeriesTitle] = useState(seriesTitleSaved);
    const [seriesSummary, setSeriesSummary] = useState(seriesSummarySaved);
    const [seriesTags, setSeriesTags] = useState(seriesTagsSaved);
    // Where this page is edited and previewed.
    const base = concept ? `/admin/concepts/${concept.slug}/${page.slug}` : `/admin/concepts/site/${page.slug}`;
    const previewUrl = concept ? `/concepts/${concept.slug}/${page.slug}?draft=1` : `/${page.slug}?draft=1`;

    const savedPageTitle = overrideText(page.draft_title, page.title);
    const savedPageSummary = overrideText(page.draft_summary, page.summary);
    const [pageTitle, setPageTitle] = useState(savedPageTitle);
    const [pageSummary, setPageSummary] = useState(savedPageSummary);
    const [note, setNote] = useState('');
    const [blocks, setBlocks] = useState<EditableBlock[]>(() => toEditableBlocks(initialBlocks));

    // Inertia keeps this component mounted across saves, discards, and restores, so the
    // form is reset whenever the server sends different content rather than only on mount.
    const pageSnapshot = JSON.stringify([
        page.id,
        page.title,
        page.summary,
        page.draft_title,
        page.draft_summary,
        initialBlocks,
    ]);
    const [syncedPage, setSyncedPage] = useState(pageSnapshot);
    if (syncedPage !== pageSnapshot) {
        setSyncedPage(pageSnapshot);
        setBlocks(toEditableBlocks(initialBlocks));
        setPageTitle(savedPageTitle);
        setPageSummary(savedPageSummary);
    }

    const seriesSnapshot = JSON.stringify([seriesTitleSaved, seriesSummarySaved, seriesTagsSaved]);
    const [syncedSeries, setSyncedSeries] = useState(seriesSnapshot);
    if (syncedSeries !== seriesSnapshot) {
        setSyncedSeries(seriesSnapshot);
        setSeriesTitle(seriesTitleSaved);
        setSeriesSummary(seriesSummarySaved);
        setSeriesTags(seriesTagsSaved);
    }

    const textareaRefs = useRef<Record<string, HTMLTextAreaElement | null>>({});

    const pageDirty = pageTitle !== savedPageTitle || pageSummary !== savedPageSummary || blocks.some(isUnsaved);
    const seriesDirty =
        seriesTitle !== seriesTitleSaved || seriesSummary !== seriesSummarySaved || seriesTags !== seriesTagsSaved;
    const dirty = pageDirty || seriesDirty;
    const busy = pending !== null;

    useEffect(() => {
        if (!dirty) return;

        const warnBeforeUnload = (event: BeforeUnloadEvent) => event.preventDefault();
        window.addEventListener('beforeunload', warnBeforeUnload);
        const stopGuard = router.on('before', (event) => {
            if (event.detail.visit.method !== 'get') return;
            return window.confirm('You have unsaved edits. Leave this page and lose them?');
        });

        return () => {
            window.removeEventListener('beforeunload', warnBeforeUnload);
            stopGuard();
        };
    }, [dirty]);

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

    // Shared by every save: shows validation errors here, since a failed request
    // otherwise leaves the form looking as though nothing happened.
    const visit = (action: Exclude<Pending, null>) => {
        setPending(action);
        setRequestError(null);
        return {
            preserveScroll: true,
            onError: (errors: Record<string, string>) =>
                setRequestError(Object.values(errors).join(' ') || 'The server rejected the change.'),
            onFinish: () => setPending(null),
        };
    };

    const submitPage = (publish: boolean) => {
        router.put(
            base,
            {
                page_title: pageTitle,
                page_summary: pageSummary,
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
            { ...visit(publish ? 'publish' : 'draft'), onSuccess: () => setNote('') },
        );
    };

    const discardDraft = () => {
        if (!page.has_draft) {
            if (!window.confirm('Discard your unsaved edits on this page?')) return;
            setBlocks(toEditableBlocks(initialBlocks));
            setPageTitle(savedPageTitle);
            setPageSummary(savedPageSummary);
            return;
        }

        if (!window.confirm('Discard the saved draft and any unsaved edits on this page?')) return;
        router.post(`${base}/discard`, { note: note || null }, { ...visit('discard'), onSuccess: () => setNote('') });
    };

    const saveSeriesMetadata = () => {
        if (!concept) return;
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
            visit('series'),
        );
    };

    const restoreRevision = (revisionId: number) => {
        if (pageDirty && !window.confirm('Restoring replaces your unsaved edits on this page. Continue?')) return;
        router.post(`${base}/revisions/${revisionId}/restore`, { publish: false, note: null }, visit('restore'));
    };

    const toggleVisibility = () => {
        if (!concept) return;
        router.post(
            `/admin/concepts/${concept.slug}/visibility`,
            { visible: !visibleInProduction },
            visit('visibility'),
        );
    };

    const anyDraftOrUnsaved = page.has_draft || pageDirty;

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
                        <h1 className="text-sm font-semibold text-ink">{concept?.title ?? 'Site pages'}</h1>
                        <span className="text-ink-3">/</span>
                        <span className="font-mono text-xs text-ink-2">{page.label}</span>
                        {pageDirty ? (
                            <span className="rounded-full bg-series-3/15 px-2.5 py-0.5 font-mono text-[11px] text-ink">
                                Unsaved edits
                            </span>
                        ) : page.has_draft ? (
                            <span className="rounded-full bg-series-4/20 px-2.5 py-0.5 font-mono text-[11px] text-ink">
                                Unpublished draft
                            </span>
                        ) : (
                            <span className="rounded-full bg-series-2/15 px-2.5 py-0.5 font-mono text-[11px] text-series-2">
                                Published
                            </span>
                        )}
                        {!visibleInProduction && (
                            <span className="rounded-full bg-paper-2 px-2.5 py-0.5 font-mono text-[11px] text-ink-3">
                                Series hidden
                            </span>
                        )}
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                        <div
                            role="group"
                            aria-label="Editor layout"
                            className="flex rounded-xl border border-rule bg-paper-2 p-0.5 font-mono text-xs"
                        >
                            {(['write', 'split', 'preview'] as ViewMode[]).map((mode) => (
                                <button
                                    key={mode}
                                    type="button"
                                    aria-pressed={viewMode === mode}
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
                            href={previewUrl}
                            target="_blank"
                            rel="noreferrer"
                            title={
                                pageDirty ? 'Opens the last saved draft. Save to include your latest edits.' : undefined
                            }
                            className="btn text-xs"
                        >
                            Preview draft
                        </a>

                        <button
                            type="button"
                            aria-expanded={showRevisions}
                            onClick={() => setShowRevisions((open) => !open)}
                            className="btn text-xs"
                        >
                            Revisions ({revisions.length})
                        </button>

                        {anyDraftOrUnsaved && (
                            <button type="button" onClick={discardDraft} disabled={busy} className="btn text-xs">
                                {pending === 'discard'
                                    ? 'Discarding…'
                                    : page.has_draft
                                      ? 'Discard draft'
                                      : 'Discard edits'}
                            </button>
                        )}

                        <button type="button" onClick={() => submitPage(false)} disabled={busy} className="btn text-xs">
                            {pending === 'draft' ? 'Saving…' : 'Save draft'}
                        </button>

                        <button
                            type="button"
                            onClick={() => submitPage(true)}
                            disabled={busy}
                            className="btn btn-primary text-xs"
                        >
                            {pending === 'publish' ? 'Publishing…' : 'Publish'}
                        </button>
                    </div>
                </div>

                {status && (
                    <p
                        role="status"
                        className="rounded-2xl border border-series-2/40 bg-series-2/10 px-4 py-2.5 text-sm text-ink"
                    >
                        {status}
                    </p>
                )}

                {requestError && (
                    <p
                        role="alert"
                        className="rounded-2xl border border-series-3/50 bg-series-3/10 px-4 py-2.5 text-sm text-ink"
                    >
                        {requestError}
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
                    {concept && (
                        <button
                            type="button"
                            aria-expanded={showMetadata}
                            aria-controls="series-settings"
                            onClick={() => setShowMetadata((open) => !open)}
                            className="btn text-xs"
                        >
                            {showMetadata ? 'Close series & page settings' : 'Series & page settings'}
                        </button>
                    )}
                </div>

                {/* Collapsible Series + Page Metadata */}
                {concept && showMetadata && (
                    <section
                        id="series-settings"
                        className="grid gap-6 rounded-3xl border border-rule bg-card p-6 lg:grid-cols-2"
                    >
                        <div className="flex flex-col gap-4">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                                <h2 className="text-base font-bold text-ink">Series metadata</h2>
                                <div className="flex items-center gap-2">
                                    <span
                                        className={`rounded-full px-2.5 py-0.5 font-mono text-[11px] ${
                                            visibleInProduction
                                                ? 'bg-series-2/15 text-series-2'
                                                : 'bg-paper-2 text-ink-3'
                                        }`}
                                    >
                                        {visibleInProduction ? 'Visible' : 'Hidden'}
                                    </span>
                                    <button
                                        type="button"
                                        onClick={toggleVisibility}
                                        disabled={busy}
                                        className="btn text-xs"
                                    >
                                        {pending === 'visibility'
                                            ? 'Updating…'
                                            : visibleInProduction
                                              ? 'Hide series'
                                              : 'Show series'}
                                    </button>
                                </div>
                            </div>
                            <p className="-mt-2 text-xs text-ink-3">
                                Hidden series return 404 to readers and drop out of the menu, home page, tags, and
                                sitemap. Editors can still preview them.
                            </p>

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
                                Series summary (question cards and search descriptions)
                                <textarea
                                    rows={3}
                                    style={AUTO_GROW_STYLE}
                                    value={seriesSummary}
                                    onChange={(e) => setSeriesSummary(e.target.value)}
                                    className="min-h-20 rounded-xl border border-rule bg-paper-2 px-3 py-2 text-sm text-ink outline-none focus:border-ink"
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

                            <div className="flex flex-wrap items-center gap-3">
                                <button
                                    type="button"
                                    onClick={saveSeriesMetadata}
                                    disabled={busy || !seriesDirty}
                                    className="btn text-xs"
                                >
                                    {pending === 'series' ? 'Saving…' : 'Save series metadata'}
                                </button>
                                <span className="text-xs text-ink-3">
                                    {seriesDirty ? 'Unsaved series edits.' : 'Series metadata goes live on save.'}
                                </span>
                            </div>
                        </div>

                        <div className="flex flex-col gap-4">
                            <div className="flex flex-col gap-0.5">
                                <h2 className="text-base font-bold text-ink">Sub-page overrides</h2>
                                <p className="text-xs text-ink-3">
                                    Optional heading or intro for /concepts/{concept.slug}/{page.slug}, also used for
                                    its search and sharing title and description. Leave blank to use the series title
                                    and summary. Saved with Save draft and Publish above.
                                </p>
                            </div>

                            <label className="flex flex-col gap-1 text-xs font-medium text-ink-2">
                                Page heading override
                                <input
                                    type="text"
                                    value={pageTitle}
                                    onChange={(e) => setPageTitle(e.target.value)}
                                    placeholder={concept?.title}
                                    className="rounded-xl border border-rule bg-paper-2 px-3 py-2 text-sm text-ink outline-none focus:border-ink"
                                />
                            </label>

                            <label className="flex flex-col gap-1 text-xs font-medium text-ink-2">
                                Page description override (search and sharing)
                                <textarea
                                    rows={3}
                                    style={AUTO_GROW_STYLE}
                                    value={pageSummary}
                                    onChange={(e) => setPageSummary(e.target.value)}
                                    placeholder={concept?.summary}
                                    className="min-h-20 rounded-xl border border-rule bg-paper-2 px-3 py-2 text-sm text-ink outline-none focus:border-ink"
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
                                No revisions yet. Saving a draft or publishing records a snapshot automatically.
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
                                                        {ACTION_LABELS[rev.action] ?? rev.action}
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
                                                        aria-expanded={open}
                                                        onClick={() => setExpandedRevision(open ? null : rev.id)}
                                                        className="text-xs text-ink-2 underline underline-offset-4 hover:text-ink"
                                                    >
                                                        {open ? 'Hide snapshot' : 'Inspect'}
                                                    </button>
                                                    <button
                                                        type="button"
                                                        disabled={busy}
                                                        onClick={() => restoreRevision(rev.id)}
                                                        className="btn text-xs"
                                                    >
                                                        Restore to draft
                                                    </button>
                                                </div>
                                            </div>

                                            {open && (
                                                <div className="mt-1 flex flex-col gap-2 border-t border-rule pt-2 text-xs text-ink-2">
                                                    {(rev.snapshot.page_title || rev.snapshot.page_summary) && (
                                                        <div className="rounded-xl bg-card p-2.5">
                                                            <div className="font-mono text-[11px] text-ink-3">
                                                                Page overrides
                                                            </div>
                                                            {rev.snapshot.page_title && (
                                                                <div className="font-semibold text-ink">
                                                                    {rev.snapshot.page_title}
                                                                </div>
                                                            )}
                                                            {rev.snapshot.page_summary && (
                                                                <p className="mt-1 text-ink-2">
                                                                    {rev.snapshot.page_summary}
                                                                </p>
                                                            )}
                                                        </div>
                                                    )}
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
                    <span>
                        <code className="text-ink">- item</code> bulleted list
                    </span>
                </div>

                {/* All text blocks on this page */}
                <div className="flex flex-col gap-5">
                    {blocks.length === 0 && (
                        <div className="rounded-3xl border border-dashed border-rule bg-card p-8 text-center">
                            <p className="text-sm text-ink-2">
                                This sub-page has no editable text blocks yet. Its steps use the text written in code.
                            </p>
                        </div>
                    )}

                    {blocks.map((block, index) => {
                        const unsaved = isUnsaved(block);
                        const draft = !unsaved && differsFromPublished(block);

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
                                        {unsaved && (
                                            <span className="rounded-full bg-series-3/15 px-2 py-0.5 font-mono text-[11px] text-ink">
                                                Unsaved
                                            </span>
                                        )}
                                        {draft && (
                                            <span className="rounded-full bg-series-4/20 px-2 py-0.5 font-mono text-[11px] text-ink">
                                                Draft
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
                <div className="flex flex-wrap items-center justify-end gap-3 rounded-2xl border border-rule bg-card px-4 py-3">
                    <span className="font-mono text-xs text-ink-3">
                        {pageDirty
                            ? 'Unsaved edits on this page.'
                            : page.has_draft
                              ? 'Saved draft not yet published.'
                              : 'Everything on this page is published.'}
                    </span>
                    <button type="button" onClick={() => submitPage(false)} disabled={busy} className="btn text-xs">
                        {pending === 'draft' ? 'Saving…' : 'Save draft'}
                    </button>
                    <button
                        type="button"
                        onClick={() => submitPage(true)}
                        disabled={busy}
                        className="btn btn-primary text-xs"
                    >
                        {pending === 'publish' ? 'Publishing…' : 'Publish all'}
                    </button>
                </div>
            </div>
        </SiteLayout>
    );
}
