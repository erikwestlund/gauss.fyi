import { Link, usePage } from '@inertiajs/react';
import { useEffect, useRef, useState } from 'react';

// Shared by the server on every page (HandleInertiaRequests).
interface Topic {
    slug: string;
    title: string;
    simulations: { slug: string; label: string }[];
}

const ITEM = 'block rounded-lg px-2 py-1.5 text-[15px] leading-snug font-semibold';

// A "Topics" button aligned in the page header that fixes to the top-left corner
// once the header scrolls out of view, opening a drawer listing every topic.
export function TopicsMenu() {
    const { props, url } = usePage<{ topics?: Topic[] }>();
    const topics = props.topics ?? [];
    const [open, setOpen] = useState(false);
    const [scrolled, setScrolled] = useState(false);
    const anchor = useRef<HTMLSpanElement>(null);
    const inlineTrigger = useRef<HTMLButtonElement>(null);
    const fixedTrigger = useRef<HTMLButtonElement>(null);
    const scrolledRef = useRef(false);
    const close = useRef<HTMLButtonElement>(null);
    const path = url.split(/[?#]/)[0];

    useEffect(() => {
        const node = anchor.current;
        if (!node || typeof IntersectionObserver === 'undefined') return;
        const observer = new IntersectionObserver(
            ([entry]) => {
                const pastHeader = !entry.isIntersecting && entry.boundingClientRect.bottom <= 0;
                scrolledRef.current = pastHeader;
                setScrolled(pastHeader);
            },
            { threshold: 0 },
        );
        observer.observe(node);
        return () => observer.disconnect();
    }, []);

    useEffect(() => {
        if (!open) return;
        close.current?.focus();
        const onKey = (event: KeyboardEvent) => {
            if (event.key === 'Escape') setOpen(false);
        };
        document.addEventListener('keydown', onKey);
        return () => {
            document.removeEventListener('keydown', onKey);
            (scrolledRef.current ? fixedTrigger.current : inlineTrigger.current)?.focus();
        };
    }, [open]);

    // Following a link closes the drawer.
    useEffect(() => setOpen(false), [path]);

    const icon = (
        <svg width="16" height="12" viewBox="0 0 16 12" aria-hidden="true" className="stroke-current">
            <path d="M1 1h14M1 6h14M1 11h14" strokeWidth="1.8" strokeLinecap="round" />
        </svg>
    );

    return (
        <>
            <span ref={anchor} className="inline-flex">
                <button
                    ref={inlineTrigger}
                    type="button"
                    onClick={() => setOpen(true)}
                    aria-expanded={open}
                    aria-controls="topics-menu"
                    aria-hidden={scrolled || undefined}
                    tabIndex={scrolled ? -1 : 0}
                    className="-ml-2 flex items-center gap-2 rounded-lg px-2 py-1.5 text-sm font-semibold text-ink-2 hover:text-ink"
                >
                    {icon}
                    <span>Topics</span>
                </button>
            </span>

            {scrolled && (
                <button
                    ref={fixedTrigger}
                    type="button"
                    onClick={() => setOpen(true)}
                    aria-expanded={open}
                    aria-controls="topics-menu"
                    className="fixed top-3 left-3 z-40 flex items-center gap-2 rounded-full border border-rule bg-card/95 px-3 py-1.5 text-sm font-semibold text-ink-2 shadow-sm backdrop-blur-sm hover:text-ink"
                >
                    {icon}
                    <span>Topics</span>
                </button>
            )}

            {open && (
                <div className="fixed inset-0 z-50">
                    <div className="absolute inset-0 bg-ink/25" onClick={() => setOpen(false)} aria-hidden="true" />
                    <nav
                        id="topics-menu"
                        aria-label="Topics"
                        className="absolute inset-y-0 left-0 flex w-[min(22rem,88vw)] flex-col gap-6 overflow-y-auto bg-card px-6 py-6 shadow-[8px_0_40px_-16px_rgba(43,33,24,0.45)]"
                    >
                        <div className="flex items-center justify-between">
                            <Link href="/" className="text-lg font-bold tracking-tight text-ink hover:underline">
                                All topics
                            </Link>
                            <button
                                ref={close}
                                type="button"
                                onClick={() => setOpen(false)}
                                aria-label="Close the topics menu"
                                className="grid size-8 place-items-center rounded-full text-ink-2 hover:bg-paper-2 hover:text-ink"
                            >
                                <svg
                                    width="12"
                                    height="12"
                                    viewBox="0 0 12 12"
                                    aria-hidden="true"
                                    className="stroke-current"
                                >
                                    <path d="M1 1l10 10M11 1L1 11" strokeWidth="1.8" strokeLinecap="round" />
                                </svg>
                            </button>
                        </div>
                        <ol className="flex flex-col gap-1">
                            {topics.map((topic) => {
                                const inTopic =
                                    path === `/concepts/${topic.slug}` || path.startsWith(`/concepts/${topic.slug}/`);
                                // A topic with one simulation is one link straight to it.
                                if (topic.simulations.length <= 1) {
                                    const only = topic.simulations[0];
                                    const href = `/concepts/${topic.slug}${only ? `/${only.slug}` : ''}`;
                                    return (
                                        <li key={topic.slug}>
                                            <Link
                                                href={href}
                                                aria-current={inTopic ? 'page' : undefined}
                                                className={`${ITEM} ${inTopic ? 'bg-paper-2 text-ink' : 'text-ink-2 hover:bg-paper-2 hover:text-ink'}`}
                                            >
                                                {topic.title}
                                            </Link>
                                        </li>
                                    );
                                }

                                return (
                                    <li key={topic.slug} className="flex flex-col gap-0.5">
                                        <span className={`${ITEM} ${inTopic ? 'text-ink' : 'text-ink-2'}`}>
                                            {topic.title}
                                        </span>
                                        <ul className="ml-3 flex flex-col gap-0.5 border-l border-rule pl-2">
                                            {topic.simulations.map((simulation) => {
                                                const href = `/concepts/${topic.slug}/${simulation.slug}`;
                                                const current = path === href;
                                                return (
                                                    <li key={simulation.slug}>
                                                        <Link
                                                            href={href}
                                                            aria-current={current ? 'page' : undefined}
                                                            className={`block rounded-lg px-2 py-1 text-sm ${current ? 'bg-paper-2 font-semibold text-ink' : 'text-ink-2 hover:bg-paper-2 hover:text-ink'}`}
                                                        >
                                                            {simulation.label}
                                                        </Link>
                                                    </li>
                                                );
                                            })}
                                        </ul>
                                    </li>
                                );
                            })}
                        </ol>
                    </nav>
                </div>
            )}
        </>
    );
}
