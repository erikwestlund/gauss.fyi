import { Link } from '@inertiajs/react';
import { type ReactNode, useCallback, useEffect, useRef, useState } from 'react';

import { SiteFooter } from '@/components/site/SiteFooter';
import { ThemeSwitch } from '@/components/site/ThemeSwitch';
import { TopicsDrawer, TopicsTrigger } from '@/components/site/TopicsMenu';
import { Sketch, sketch } from '@/components/viz/rough';

// A tiny hand-drawn bell for the wordmark.
const BELL = Array.from({ length: 21 }, (_, i) => {
    const x = i * 1.5;
    return [x, 16 - 13 * Math.exp(-((x - 15) ** 2) / 30)] as [number, number];
});

// The server sets each page's title and other head tags (`laravel::head`).
export function SiteLayout({ children }: { children: ReactNode }) {
    const [menuOpen, setMenuOpen] = useState(false);
    const [headerScrolled, setHeaderScrolled] = useState(false);
    const headerRef = useRef<HTMLElement>(null);
    const returnFocusTo = useRef<HTMLButtonElement | null>(null);

    const openMenu = useCallback((trigger: HTMLButtonElement) => {
        returnFocusTo.current = trigger;
        setMenuOpen(true);
    }, []);
    const closeMenu = useCallback(() => setMenuOpen(false), []);

    useEffect(() => {
        const node = headerRef.current;
        if (!node || typeof IntersectionObserver === 'undefined') return;
        const observer = new IntersectionObserver(
            ([entry]) => {
                setHeaderScrolled(!entry.isIntersecting && entry.boundingClientRect.bottom <= 0);
            },
            { threshold: 0 },
        );
        observer.observe(node);
        return () => observer.disconnect();
    }, []);

    return (
        <>
            <div className="paper flex min-h-screen flex-col">
                <div className="mx-auto grid w-full flex-1 grid-cols-1 min-[1380px]:grid-cols-[1fr_minmax(0,72rem)_1fr]">
                    {/* On wide screens, the menu sits at the left edge of the margin, aligned with gauss.fyi and sticky on scroll. */}
                    <div className="hidden py-6 pl-2 lg:py-10 min-[1380px]:block">
                        <div className="sticky top-4 flex min-h-9 items-center justify-start">
                            <TopicsTrigger
                                open={menuOpen}
                                onOpen={openMenu}
                                showLabel={headerScrolled}
                                className="rounded-lg px-2 py-1.5"
                            />
                        </div>
                    </div>

                    <div className="mx-auto flex w-full max-w-6xl flex-col gap-8 px-4 py-6 sm:px-6 lg:py-10 min-[1380px]:mx-0 min-[1380px]:max-w-none">
                        <header ref={headerRef} className="flex min-h-9 items-center gap-3">
                            <span className="flex items-center gap-3 min-[1380px]:hidden">
                                <TopicsTrigger
                                    open={menuOpen}
                                    onOpen={openMenu}
                                    showLabel={false}
                                    hiddenFromTab={headerScrolled}
                                    className="-ml-2 rounded-lg px-2 py-1.5"
                                />
                                <span className="h-4 w-px bg-rule" aria-hidden="true" />
                            </span>
                            <Link
                                href="/"
                                className="flex items-center gap-1.5 text-xl font-bold tracking-tight text-ink"
                            >
                                <svg width="30" height="18" aria-hidden="true">
                                    <Sketch
                                        drawable={sketch.curve(BELL, { strokeWidth: 2, roughness: 0.6 })}
                                        stroke="series-1"
                                    />
                                </svg>
                                gauss.fyi
                            </Link>
                            <div className="ml-auto">
                                <ThemeSwitch />
                            </div>
                        </header>
                        {children}
                    </div>

                    <div className="hidden min-[1380px]:block" aria-hidden="true" />
                </div>

                {/* Below the margin breakpoint, pin a compact Topics button to the top-left once the header scrolls away. */}
                {headerScrolled && (
                    <TopicsTrigger
                        open={menuOpen}
                        onOpen={openMenu}
                        className="fixed top-3 left-3 z-40 rounded-full border border-rule bg-card/95 px-3 py-1.5 shadow-sm backdrop-blur-sm min-[1380px]:hidden"
                    />
                )}

                <TopicsDrawer open={menuOpen} onClose={closeMenu} returnFocusTo={returnFocusTo} />
                <SiteFooter />
            </div>
        </>
    );
}
